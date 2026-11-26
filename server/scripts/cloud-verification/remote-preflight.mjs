import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { startFixture } from "../../dist/services/verification/fixture.js";
import { registeredObjective } from "../../dist/services/verification/registry.js";

// No submit branch. The only suite command in this diagnostic ends in --dry-run.
const entry = resolve(process.argv[2]);
const pkg = JSON.parse(await readFile(join(dirname(entry), "..", "package.json"), "utf8"));
assert.equal(pkg.name, "@testmuai/kane-cli");
assert.equal(pkg.version, "0.10.9");
const dir = await mkdtemp(join(tmpdir(), "savoir-remote-plan-"));
const home = join(dir, "home"),
  cwd = join(dir, "suite");
const env = {
  HOME: home,
  USERPROFILE: home,
  APPDATA: join(home, "roaming"),
  LOCALAPPDATA: join(home, "local"),
  XDG_CONFIG_HOME: join(home, "config"),
  XDG_CACHE_HOME: join(home, "cache"),
  TMP: dir,
  TEMP: dir,
  TMPDIR: dir,
  CI: "1",
  KANE_CLI_USER_AGENT: "codex",
};
for (const key of ["PATH", "SystemRoot", "ComSpec", "ProgramFiles", "ProgramFiles(x86)", "LANG"])
  if (process.env[key]) env[key] = process.env[key];
function cli(args, name) {
  const r = spawnSync(process.execPath, [entry, ...args], {
    env,
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true,
    timeout: 120000,
    maxBuffer: 4 * 1024 * 1024,
  });
  const out = (r.stdout ?? "") + "\n" + (r.stderr ?? "");
  const events = out.split(/\r?\n/).flatMap((line) => {
    try {
      return [JSON.parse(line)];
    } catch {
      return [];
    }
  });
  const safe = {
    name,
    exit: r.status,
    timeout: r.error?.code === "ETIMEDOUT",
    events: events.map((e) => e.type).filter((t) => typeof t === "string" && /^[a-z_]+$/.test(t)),
    codes: events.map((e) => e.code).filter((c) => typeof c === "string" && /^[A-Z_]+$/.test(c)),
  };
  if (name === "balance")
    safe.available = /Available credits[^\d\n]*([\d,.]+)/i.exec(out)?.[1] ?? null;
  if (name === "version") safe.version = /\b0\.10\.9\b/.test(out) ? "0.10.9" : null;
  if (name === "remote-help")
    safe.flags = ["--remote", "--dry-run", "--tags"].filter((x) => out.includes(x));
  if (name === "doctor" || name === "install" || name === "remote-plan") {
    safe.signInRequired =
      /not (logged in|authenticated)|log in first|no credentials|not configured.*credentials/i.test(
        out,
      );
    safe.unsupported = /not supported|unsupported platform|unknown command/i.test(out);
    safe.networkError = /EACCES|ENOTFOUND|ECONN|fetch failed|download failed/i.test(out);
    safe.reasons = [
      ...new Set(
        out.match(
          /UNSUPPORTED_PLATFORM|[A-Z_]{3,}_MISSING|[A-Z_]{3,}_FAILED|[A-Z_]{3,}_UNAVAILABLE/g,
        ) ?? [],
      ),
    ];
  }
  console.log(JSON.stringify(safe));
  return r.status === 0;
}
const fixture = await startFixture();
try {
  await mkdir(home);
  await mkdir(cwd);
  const spec = registeredObjective("savoir:fixture/title-v1");
  await writeFile(
    join(cwd, "title_test.md"),
    [
      "---",
      "tags: [smoke]",
      "mode: testing",
      "max_steps: 4",
      "---",
      "# Savoir controlled title",
      "## Open the fixture",
      "Open " + fixture.url,
      "## " + spec.version,
      spec.text,
      "",
    ].join("\n"),
  );
  assert.ok(cli(["--version"], "version"));
  cli(["testrun", "run", "--help"], "remote-help");
  if (process.env.LT_USERNAME && process.env.LT_ACCESS_KEY) {
    if (
      cli(
        ["login", "--username", process.env.LT_USERNAME, "--access-key", process.env.LT_ACCESS_KEY],
        "basic-login",
      )
    ) {
      cli(["whoami"], "identity");
      cli(["balance"], "balance");
    }
  } else console.log("No cloud basic credentials supplied.");
  const installed = cli(["plugin", "install", "remote-execution"], "install");
  const doctor = cli(["plugin", "doctor", "remote-execution"], "doctor");
  const planned = cli(
    ["testrun", "run", "--tags", "smoke", "--remote", "--dry-run"],
    "remote-plan",
  );
  if (!installed || !doctor || !planned) process.exitCode = 1;
} finally {
  await fixture.close();
  await rm(dir, { recursive: true, force: true, maxRetries: 3 });
}
