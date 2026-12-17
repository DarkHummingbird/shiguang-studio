import { pool, load } from "../api/db.mjs";
import { health, ports } from "../api/runtime.mjs";
import { businessTeams } from "../api/workspace.mjs";
import { readiness } from "../api/launch.mjs";
import { readFileSync } from "node:fs";
process.env.SG_RUN = readFileSync(".local/current-run", "utf8");
let processes = health(),
  ok = processes.every((x) => x.ok);
try {
  let server = await fetch(
    "http://127.0.0.1:" + (process.env.PORT || 4317) + "/healthz",
    { signal: AbortSignal.timeout(5000) },
  );
  ok = ok && server.ok;
  console.log("HTTP", server.status, processes);
  for (let team of await businessTeams(process.env.SG_WORKSPACE)) {
    let d = await load(pool, team),
      r = readiness(d),
      b = (
        await pool.query(
          "select action,now()-at<interval '45 minutes' as fresh from events where team=$1 and action in ('快照完成','快照失败') order by seq desc limit 1",
          [team],
        )
      ).rows[0];
    let pass =
      r.ok &&
      b?.fresh &&
      b.action === "快照完成" &&
      ports(d).every((x) => x.mode === "fixture");
    console.log(
      team,
      pass ? "正常" : "需要检查",
      b?.action ?? "未备份",
      r.jobs,
      r.open,
      r.receipts,
    );
    if (!pass) ok = false;
  }
  if (!ok) process.exitCode = 1;
} finally {
  await pool.end();
}
