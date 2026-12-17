import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { writeFileSync } from "node:fs";
process.env.SG_RUN = randomUUID();
writeFileSync(".local/current-run", process.env.SG_RUN, { mode: 0o600 });
const children = [
  "api/server.mjs",
  "workers/scheduler.mjs",
  "workers/queue.mjs",
  ["scripts/backup.mjs", "watch"],
].map((s) =>
  spawn(process.execPath, Array.isArray(s) ? s : [s], { stdio: "inherit" }),
);
function stop() {
  for (let child of children) if (child.exitCode === null) child.kill();
}
for (let child of children)
  child.once("exit", (code) => {
    if (code) process.exitCode = code;
    stop();
  });
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
