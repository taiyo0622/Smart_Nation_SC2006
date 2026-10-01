import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { setTimeout } from "node:timers/promises";
import { config } from "@dotenvx/dotenvx";

const fileOption = process.argv.indexOf("-f");
const environmentFile =
  fileOption === -1 ? ".env" : process.argv[fileOption + 1];
if (!environmentFile) throw new Error("Provide an env file after -f");
const environment = config({ path: environmentFile, quiet: true });
if (environment.error) throw environment.error;

const project = realpathSync(fileURLToPath(new URL("../..", import.meta.url)));
const frontend = process.argv.includes("--frontend");
const port = frontend ? 5173 : Number(process.env.PORT || "3000");
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid PORT");

function read(command: string, args: string[]): string {
  try {
    return execFileSync(command, args, {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "status" in error &&
      error.status === 1
    )
      return "";
    throw error;
  }
}
function listeners(): number[] {
  return [
    ...new Set(
      read("lsof", ["-t", `-iTCP:${port}`, "-sTCP:LISTEN"])
        .split(/\s+/)
        .filter(Boolean)
        .map(Number),
    ),
  ];
}
function info(pid: number) {
  const output = read("ps", ["-p", String(pid), "-o", "ppid=,command="]);
  const match = output.match(/^\s*(\d+)\s+(.+)$/);
  return match ? { parent: Number(match[1]), command: match[2]! } : undefined;
}
function belongs(pid: number): boolean {
  const cwd = read("lsof", ["-a", "-p", String(pid), "-d", "cwd", "-Fn"])
    .split("\n")
    .find((line) => line.startsWith("n"))
    ?.slice(1);
  return (
    !!cwd && realpathSync(cwd) === (frontend ? `${project}/frontend` : project)
  );
}
function terminate(pid: number) {
  try {
    process.kill(pid, "SIGTERM");
  } catch (error) {
    if (!(
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "ESRCH"
    ))
      throw error;
  }
}

const pids = listeners();
if (!pids.length) {
  console.log(`No Lab 3 server is listening on port ${port}.`);
} else {
  // Validate every listener before sending any signal. Never kill an unrelated port occupant.
  for (const pid of pids) {
    const processInfo = info(pid);
    if (
      !processInfo ||
      !belongs(pid) ||
      !/\bnode\b/.test(processInfo.command) ||
      !(frontend
        ? /(?:\/vite\/bin\/vite\.js|\bvite)\s/.test(processInfo.command)
        : /(?:^|\s)(?:src\/server\.ts|dist\/server\.js)(?:\s|$)/.test(
            processInfo.command,
          ))
    ) {
      throw new Error(
        `Port ${port} belongs to another process (${pid}); refusing to stop it.`,
      );
    }
  }
  for (const pid of pids) {
    // Stop tsx watch too, otherwise the server can come back on the next source edit.
    let ancestor = info(pid)?.parent;
    for (let depth = 0; ancestor && ancestor > 1 && depth < 8; depth++) {
      const parent = info(ancestor);
      if (!parent) break;
      if (
        belongs(ancestor) &&
        /(?:\/tsx|\btsx)\s+watch\s+src\/server\.ts(?:\s|$)/.test(parent.command)
      ) {
        terminate(ancestor);
        break;
      }
      ancestor = parent.parent;
    }
    terminate(pid);
  }
  for (
    let attempt = 0;
    attempt < 50 && listeners().some((pid) => pids.includes(pid));
    attempt++
  )
    await setTimeout(100);
  if (listeners().some((pid) => pids.includes(pid)))
    throw new Error(
      "Server did not stop within five seconds; no force-kill was attempted.",
    );
  console.log(`Stopped Lab 3 server on port ${port}.`);
}
