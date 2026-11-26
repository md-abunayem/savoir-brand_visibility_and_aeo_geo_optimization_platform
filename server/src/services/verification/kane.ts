import {
  citationFixture,
  citationDimensions,
  validateCitationObservation,
} from "./citation-contract.js";
import {
  chmod,
  copyFile,
  lstat,
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  realpath,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, dirname, isAbsolute, join, resolve } from "node:path";
import { emptyResult, type VerificationProvider } from "./contract.js";
import { fixtureEnabled, type VerificationConfig } from "./config.js";
import { inspectPack, maxPackBytes } from "./evidence.js";
import { registeredObjective } from "./registry.js";
import { startFixture } from "./fixture.js";
import { runProcess } from "./process.js";
import { KaneStream } from "./stream.js";

async function regular(path: string, max: number) {
  const info = await lstat(path);
  if (!info.isFile() || info.size > max || (await realpath(path)) !== resolve(path))
    throw new Error("unsafe_file");
  return path;
}
async function entryPoint(c: VerificationConfig) {
  const entry = c.VERIFICATION_KANE_ENTRY;
  if (!entry || !isAbsolute(entry) || basename(entry) !== "kane-cli.cjs")
    throw new Error("missing_executable");
  const path = await regular(resolve(entry), 256 * 1024);
  const pkg = JSON.parse(await readFile(join(dirname(path), "..", "package.json"), "utf8"));
  if (pkg.name !== "@testmuai/kane-cli" || pkg.version !== "0.10.9")
    throw new Error("unsupported_version");
  return path;
}
async function seedAuth(c: VerificationConfig, home: string) {
  const source = c.VERIFICATION_KANE_AUTH_DIR;
  if (!source || !isAbsolute(source)) throw new Error("authentication_unavailable");
  const config = JSON.parse(
    await readFile(await regular(join(source, "config.json"), 65536), "utf8"),
  );
  if (
    typeof config.active_profile !== "string" ||
    !/^[\w-]{1,80}$/.test(config.active_profile) ||
    config.default_env !== "prod"
  )
    throw new Error("authentication_unavailable");
  const sub = join("profiles", config.active_profile, "prod");
  const root = join(home, ".testmuai", "kaneai");
  await mkdir(join(root, sub), { recursive: true, mode: 0o700 });
  const safeConfig = Object.fromEntries(
    ["active_profile", "default_env", "project_id", "folder_id", "project_name", "folder_name"]
      .filter((k) => ["string", "number"].includes(typeof config[k]))
      .map((k) => [k, config[k]]),
  );
  await writeFile(join(root, "config.json"), JSON.stringify(safeConfig), { mode: 0o600 });
  for (const name of ["credentials", "client.json", "profile-config.json"]) {
    const src = join(source, sub, name),
      dst = join(root, sub, name);
    try {
      await copyFile(await regular(src, 65536), dst);
      await chmod(dst, 0o600);
    } catch (err) {
      if (name === "credentials" || (err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    }
  }
}
function childEnv(home: string): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = {
    HOME: home,
    USERPROFILE: home,
    APPDATA: join(home, "roaming"),
    LOCALAPPDATA: join(home, "local"),
    XDG_CONFIG_HOME: join(home, "config"),
    XDG_CACHE_HOME: join(home, "cache"),
    TMPDIR: home,
    TEMP: home,
    TMP: home,
    KANE_CLI_USER_AGENT: "savoir",
    CI: "1",
  };
  for (const k of ["SystemRoot", "ProgramFiles", "ProgramFiles(x86)", "PATH", "LANG"])
    if (process.env[k]) env[k] = process.env[k];
  return env;
}

async function authenticatedProfile(
  entry: string,
  home: string,
  env: NodeJS.ProcessEnv,
  signal: AbortSignal,
) {
  let output = "";
  const { code } = await runProcess(process.execPath, [entry, "whoami"], {
    cwd: home,
    env,
    timeoutMs: 10000,
    signal,
    onStdout: (b) => {
      output = (output + b.toString()).slice(-8192);
    },
  });
  return (
    code === 0 &&
    /\b(valid|basic)\b/i.test(output) &&
    !/expired|not authenticated|not logged in|invalid/i.test(output)
  );
}

export class KaneProvider implements VerificationProvider {
  readonly name = "kane";
  constructor(private config: VerificationConfig) {}
  private async session<T>(
    fn: (entry: string, home: string, env: NodeJS.ProcessEnv) => Promise<T>,
  ) {
    const entry = await entryPoint(this.config);
    const home = await mkdtemp(join(tmpdir(), "savoir-kane-"));
    try {
      await seedAuth(this.config, home);
      return await fn(entry, home, childEnv(home));
    } finally {
      await rm(home, { recursive: true, force: true, maxRetries: 3 });
    }
  }
  async readiness() {
    if (!fixtureEnabled(this.config))
      return { available: false, authenticated: false, reason: "disabled" };
    try {
      await entryPoint(this.config);
    } catch {
      return {
        available: false,
        authenticated: false,
        reason: "missing_or_unsupported_executable",
      };
    }
    try {
      return await this.session(async (entry, home, env) => {
        const authenticated = await authenticatedProfile(
          entry,
          home,
          env,
          new AbortController().signal,
        );
        return {
          available: true,
          authenticated,
          reason: authenticated ? "ready" : "authentication_unavailable",
        };
      });
    } catch {
      return { available: true, authenticated: false, reason: "authentication_unavailable" };
    }
  }
  async execute(options: Parameters<VerificationProvider["execute"]>[0]) {
    if (!fixtureEnabled(this.config) || !registeredObjective(options.target))
      return { ...emptyResult("provider_error", "target_disabled"), credits: 0 };
    let attempted = false;
    try {
      return await this.session(async (entry, home, env) => {
        if (options.signal.aborted)
          return { ...emptyResult("cancelled", "cancelled_before_start"), credits: 0 };
        const authenticated = await authenticatedProfile(entry, home, env, options.signal);
        if (options.signal.aborted)
          return { ...emptyResult("cancelled", "cancelled_before_start"), credits: 0 };
        if (!authenticated)
          return { ...emptyResult("provider_error", "authentication_unavailable"), credits: 0 };
        const spec = registeredObjective(options.target)!;
        const fixture = await startFixture(options.target, options.fixtureRevision);
        try {
          const stream = new KaneStream(options.onProgress, spec);
          const timeout = this.config.VERIFICATION_TIMEOUT_SECONDS;
          attempted = true;
          const proc = await runProcess(
            process.execPath,
            [
              entry,
              "run",
              spec.text,
              "--agent",
              "--headless",
              "--url",
              fixture.url,
              "--max-steps",
              String("maxSteps" in spec ? spec.maxSteps : 4),
              "--timeout",
              String(timeout),
            ],
            {
              cwd: home,
              env,
              timeoutMs: timeout * 1000,
              signal: options.signal,
              onStdout: (b) => stream.push(b),
            },
          );
          let present = false,
            failedStepScreenshot = false,
            packHash: string | null = null;
          try {
            const sessions = join(home, ".testmuai", "kaneai", "sessions");
            const packs: string[] = [];
            for (const dir of await readdir(sessions, { withFileTypes: true })) {
              if (!dir.isDirectory() || dir.name === "active") continue;
              const folder = join(sessions, dir.name, "evidence");
              const entries = await readdir(folder, { withFileTypes: true }).catch(() => []);
              for (const f of entries)
                if (f.isFile() && f.name.endsWith(".evidence")) packs.push(join(folder, f.name));
            }
            if (packs.length === 1) {
              const pack = await readFile(await regular(packs[0], maxPackBytes));
              const manifest = await inspectPack(pack);
              await options.saveEvidence(manifest, pack);
              packHash = manifest.packHash;
              present = manifest.screenshots > 0;
              failedStepScreenshot = manifest.failedStepScreenshot;
            }
          } catch {
            /* A missing, invalid or unwritable pack cannot support a finding. */
          }
          const result = stream.finish(proc.code, { present, failedStepScreenshot }, proc.stopped);
          result.targetUrl = fixture.url;
          if (options.fixtureRevision)
            result.testedRevision = {
              id: options.fixtureRevision.id,
              hash: options.fixtureRevision.hash,
            };
          if (citationFixture(options.target)) {
            const safe =
              present &&
              result.observed === "matches" &&
              packHash &&
              [100, 710, 720].includes(result.resultCode ?? 0) &&
              result.progress > 0 &&
              stream.citationCompletionValid(proc.code) &&
              !proc.stopped &&
              !["provider_error", "timed_out", "cancelled", "budget_exceeded"].includes(
                result.status,
              );
            const observation = safe
              ? validateCitationObservation(
                  options.target,
                  stream.takeCitationCandidate(),
                  fixture.citationReceipt(),
                  packHash!,
                )
              : null;
            result.citation = citationDimensions(result.status, observation);
            if (observation) {
              const dimensions = result.citation;
              result.status =
                dimensions.accessibility === "broken_destination" ||
                dimensions.integrity === "unexpected_destination"
                  ? "issue_detected"
                  : dimensions.integrity === "verified"
                    ? "verified"
                    : "inconclusive";
              result.confidence = result.status === "inconclusive" ? "uncertain" : "supported";
            } else if (result.status === "verified" || result.status === "issue_detected") {
              result.status = "inconclusive";
              result.confidence = "uncertain";
              result.reason = "citation_observation_unavailable";
            }
          }

          if (proc.authFailure && proc.code === 2) result.reason = "authentication_failed";
          if (!present && result.status === "inconclusive" && result.reason === "success.complete")
            result.reason = "missing_valid_evidence";
          return result;
        } finally {
          await fixture.close();
        }
      });
    } catch (error) {
      const code =
        error instanceof Error &&
        ["missing_executable", "unsupported_version", "authentication_unavailable"].includes(
          error.message,
        )
          ? error.message
          : "provider_unavailable";
      const result = emptyResult("provider_error", code);
      if (!attempted) result.credits = 0;
      return result;
    }
  }
}
