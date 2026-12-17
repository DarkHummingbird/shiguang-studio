import { pulse } from "../api/runtime.mjs";
import { followMetrics, report } from "../api/flow.mjs";
import { businessTeams } from "../api/workspace.mjs";
import { deadline } from "../api/followup.mjs";
import { automate, ruleTick } from "../api/automation.mjs";
import { tickPublishing } from "../api/publishing.mjs";
import { monitorTick } from "../api/growth.mjs";
import { pool, update, day, event } from "../api/db.mjs";
import { sync } from "../api/providers.mjs";
export async function tick(space) {
  let spaces = await businessTeams(space);
  for (let { team } of (
    await pool.query(
      "select id as team from teams where (settings->'routine'->>'on'='true' and coalesce((settings->>'reportNext')::bigint,0)<=$1) or settings->>'deadlineChecked' is distinct from $2 or (settings->>'industryNext')::bigint <= $1 union select distinct team from rules where data->>'on'='true' and (data->>'next')::bigint<=$1 union select distinct team from schedules where (data->>'next')::bigint<=$1 union select distinct team from publications where (data->>'next')::bigint<=$1 union select distinct team from lookups where data->>'on'='true' and (data->>'next')::bigint<=$1 union select distinct team from feeds where (data->>'next')::bigint<=$1 and coalesce(data->>'paused','false')='false' union select distinct team from topics where data->>'resume'<=$2",
      [Date.now(), day()],
    )
  ).rows) {
    if (!spaces.has(team)) continue;
    await update(team, async (d, c) => {
      if (d.settings.paused) return;
      for (let [action, id] of tickPublishing(d))
        await event({ team, name: "排期进程" }, action, id, {}, c);
      deadline(d);
      monitorTick(d, Date.now());
      ruleTick(d);
      if (d.settings.industryNext && d.settings.industryNext <= Date.now())
        automate(
          d,
          { role: "负责人" },
          { action: "industry", items: d.settings.industries },
        );
      for (let t of d.topics)
        if (t.resume && t.resume <= day()) {
          t.status = "候选";
          t.resume = null;
        }
      for (let f of d.feeds)
        if (!f.paused && f.next <= Date.now()) {
          try {
            sync(d, f, "同步");
          } catch (e) {
            if (e.status !== 422) throw e;
            f.paused = true;
            f.problem = e.message;
            continue;
          }
          await event(
            { team, name: "定时任务" },
            "补采",
            f.id,
            { count: f.count },
            c,
          );
        }
      if (d.settings.routine?.on) {
        followMetrics(d);
        report(d);
        d.settings.reportNext =
          (Math.floor(Date.now() / 3600000) + 1) * 3600000;
      }
    });
  }
}
if (process.argv[1].endsWith("scheduler.mjs"))
  for (;;) {
    try {
      await tick();
      pulse("scheduler");
    } catch (e) {
      console.error(e.message);
    }
    await new Promise((r) => setTimeout(r, 5000));
  }
