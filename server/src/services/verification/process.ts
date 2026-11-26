import { spawn } from "node:child_process";
import { join } from "node:path";

type Stop = "cancelled" | "timed_out" | "output_limit";
export function runProcess(
  command: string,
  args: readonly string[],
  options: {
    cwd: string;
    env: NodeJS.ProcessEnv;
    timeoutMs: number;
    signal: AbortSignal;
    onStdout: (chunk: Buffer) => void;
  },
): Promise<{ code: number | null; stopped?: Stop; authFailure: boolean }> {
  return new Promise((resolve, reject) => {
    if (options.signal.aborted) {
      resolve({ code: null, stopped: "cancelled", authFailure: false });
      return;
    }
    const child = spawn(command, args, {
      cwd: options.cwd,
      env: options.env,
      shell: false,
      windowsHide: true,
      detached: process.platform !== "win32",
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stopped: Stop | undefined,
      bytes = 0,
      stderr = "",
      tree: Promise<void> | undefined;
    function stop(why: Stop) {
      if (stopped) return;
      stopped = why;
      if (!child.pid) return;
      if (process.platform === "win32") {
        const killer = spawn(
          join(process.env.SystemRoot ?? "C:\\Windows", "System32", "taskkill.exe"),
          ["/pid", String(child.pid), "/t", "/f"],
          { shell: false, windowsHide: true, stdio: "ignore" },
        );
        tree = new Promise<void>((done) => {
          killer.once("error", () => {
            child.kill();
            done();
          });
          killer.once("close", () => {
            child.kill();
            done();
          });
        });
      } else {
        try {
          process.kill(-child.pid, "SIGKILL");
        } catch {
          child.kill("SIGKILL");
        }
      }
    }
    const cancel = () => stop("cancelled");
    const timer = setTimeout(() => stop("timed_out"), options.timeoutMs);
    options.signal.addEventListener("abort", cancel, { once: true });
    function account(chunk: Buffer) {
      bytes += chunk.length;
      if (bytes > 2 * 1024 * 1024) stop("output_limit");
      return !stopped;
    }
    child.stdout.on("data", (chunk: Buffer) => {
      if (account(chunk)) {
        try {
          options.onStdout(chunk);
        } catch {
          stop("output_limit");
        }
      }
    });
    child.stderr.on("data", (chunk: Buffer) => {
      if (account(chunk)) stderr = (stderr + chunk.toString()).slice(-8192);
    });
    function cleanup() {
      clearTimeout(timer);
      options.signal.removeEventListener("abort", cancel);
    }
    child.once("error", () => {
      cleanup();
      reject(new Error("process_unavailable"));
    });
    child.once("close", async (code) => {
      cleanup();
      await tree;
      resolve({
        code,
        stopped,
        authFailure: /authentication failed|not authenticated|not logged in|unauthorized/i.test(
          stderr,
        ),
      });
    });
  });
}
