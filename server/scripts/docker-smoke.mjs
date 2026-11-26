// Uses only a uniquely named disposable Compose project and committed fake credentials.
// Run from any directory: node server/scripts/docker-smoke.mjs
import { spawnSync } from "node:child_process";
import { fileURLToPath, URL } from "node:url";
import process from "node:process";
import console from "node:console";

const cwd = fileURLToPath(new URL("../", import.meta.url));
const project = `savoir-smoke-${Date.now()}-${process.pid}`;
const args = [
  "compose",
  "--project-name",
  project,
  "--env-file",
  "docker/smoke.env",
  "-f",
  "compose.yaml",
  "-f",
  "compose.backend.yaml",
  "-f",
  "docker/compose.smoke.yaml",
];
// Shell environment must not redirect the fixture files or select live profiles.
const env = { ...process.env };
for (const key of Object.keys(env)) {
  if (/^(COMPOSE_|BACKEND_|POSTGRES_)/.test(key)) delete env[key];
}
env.BACKEND_IMAGE_TAG = "smoke";
const services = [
  "api",
  "frontend",
  "technical-audit-worker",
  "general-worker",
  "monitoring-worker",
  "email-worker",
  "publishing-worker",
];
function compose(command, capture = false) {
  const result = spawnSync("docker", [...args, ...command], {
    cwd,
    env,
    encoding: "utf8",
    stdio: capture ? "pipe" : "inherit",
    timeout: 1_200_000,
  });
  if (result.error || result.status !== 0)
    throw new Error(
      `Docker ${command.join(" ")} failed: ${result.error?.message ?? result.stderr ?? result.status}`,
    );
  return result.stdout?.trim();
}
try {
  compose(["config", "--quiet"]);
  compose(["build", "api", "frontend", "tools"]);
  compose(["up", "-d", "--wait", "--wait-timeout", "90", "postgres", "redis"]);
  compose(["run", "--rm", "tools", "npm", "run", "db:migrate"]);
  compose(["run", "--rm", "tools", "npm", "run", "db:provision-runtime"]);
  compose(["up", "-d", "--wait", "--wait-timeout", "120", ...services]);
  compose([
    "exec",
    "-T",
    "api",
    "node",
    "--input-type=module",
    "-e",
    `
    import assert from 'node:assert/strict';
    assert.notEqual(process.getuid(), 0);
    assert.equal(process.env.DATABASE_URL, undefined);
    assert.equal(process.env.AUTH_ENABLED, 'true');
    for (const path of ['live', 'ready']) {
      const response = await fetch('http://127.0.0.1:8000/v1/health/' + path);
      assert.equal(response.status, 200);
    }
    const { Queue, QueueEvents } = await import('bullmq');
    const connection = {host: 'redis', port: 6379};
    const queue = new Queue('foundation', {connection, prefix: 'savoir'});
    const events = new QueueEvents('foundation', {connection, prefix: 'savoir'});
    try {
      await events.waitUntilReady();
      const job = await queue.add('ping', {}, {removeOnComplete: true});
      assert.deepEqual(await job.waitUntilFinished(events, 15000), {ok: true});
    } finally { await events.close(); await queue.close(); }
    for (const name of ['technical-audit-crawls', 'monitoring-requests', 'notification', 'publishing-queue']) {
      const q = new Queue(name, {connection});
      try {
        const deadline = Date.now() + 15000;
        while (!(await q.getWorkers()).length) {
          assert.ok(Date.now() < deadline, name + ' has no worker');
          await new Promise(resolve => setTimeout(resolve, 250));
        }
      } finally { await q.close(); }
    }
    console.log('API readiness, non-root execution, credential separation and queue execution passed.');
  `,
  ]);
  compose([
    "exec",
    "-T",
    "frontend",
    "node",
    "--input-type=module",
    "-e",
    `
    import assert from 'node:assert/strict';
    const page = await fetch('http://127.0.0.1:3000/login');
    assert.equal(page.status, 200);
    const health = await fetch('http://127.0.0.1:3000/v1/health/live');
    assert.equal(health.status, 200);
    console.log('Frontend page and backend proxy passed.');
  `,
  ]);
  compose(["stop", ...services]);
  const stopped = compose(["ps", "--all", "--format", "json"], true)
    .split(/\r?\n/)
    .filter(Boolean)
    .flatMap((line) => JSON.parse(line));
  for (const service of services) {
    const state = stopped.find((row) => row.Service === service);
    if (!state || ![0, 143].includes(state.ExitCode))
      throw new Error(`${service} did not stop cleanly`);
  }
  // Verify the source-mounted development target can also boot with the same data.
  args.push("-f", "compose.dev.yaml");
  compose(["build", "api", "frontend"]);
  compose([
    "up",
    "-d",
    "--wait",
    "--wait-timeout",
    "120",
    "api",
    "frontend",
    "technical-audit-worker",
  ]);
  compose([
    "exec",
    "-T",
    "api",
    "node",
    "-e",
    "if (process.env.NODE_ENV !== 'development') process.exit(1); require('node:fs').accessSync('/app/src/index.ts');",
  ]);
  compose([
    "exec",
    "-T",
    "frontend",
    "node",
    "-e",
    "if (process.env.NODE_ENV !== 'development') process.exit(1); require('node:fs').accessSync('/app/app');",
  ]);
  compose(["stop", "api", "frontend", "technical-audit-worker"]);
  console.log("Docker smoke test passed; no external provider requests were made.");
} catch (error) {
  try {
    compose(["logs", "--tail", "80"]);
  } catch {
    /* Preserve original error. */
  }
  console.error(error.message);
  process.exitCode = 1;
} finally {
  // Only this script's generated project is removed, including its disposable volumes.
  try {
    compose(["--profile", "*", "down", "--volumes", "--remove-orphans"]);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
