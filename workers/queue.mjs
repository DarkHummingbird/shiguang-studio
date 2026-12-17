import { pulse } from "../api/runtime.mjs";
import { businessTeams } from "../api/workspace.mjs";
import { pool, update, uid, find, event, hash } from "../api/db.mjs";
import { allowed, verify, refs } from "../api/core.mjs";
import { receipt } from "../api/production.mjs";
import { render } from "./media/render.mjs";
import { rmSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
async function take(team) {
  return update(team, (d) => {
    if (d.settings.paused) return;
    let job = d.jobs.find(
      (j) =>
        j.status === "排队" || (j.status === "执行中" && j.lease < Date.now()),
    );
    if (!job) return;
    let p = find(d.projects, job.project);
    job.status = "执行中";
    job.lease = Date.now() + 600000;
    job.run = uid();
    return { job, p, assets: d.assets.filter((a) => refs(p).includes(a.id)) };
  });
}
export async function work(team) {
  let data = await take(team);
  if (!data) return;
  let { p, job, assets } = data,
    dir = ".local/files/" + team + "/jobs/" + job.run,
    files,
    error;
  try {
    if (job.inputRev !== p.rev) throw Error("草稿已更新");
    if (job.mode === "失败") throw Error("模拟未计费失败");
    if (job.kind === "合成")
      files = await render(dir, p, assets, ".local/files/" + team);
  } catch (e) {
    error = e.message.split("\n")[0].slice(0, 100);
    if (error.startsWith("Command failed"))
      error = "媒体解码或合成失败，请检查源文件";
  }
  let keep = await update(team, async (d, c) => {
    let j = find(d.jobs, job.id),
      current = find(d.projects, j.project);
    if (j.run !== job.run || j.status !== "执行中") return false;
    try {
      verify(d, current);
    } catch {
      error = "授权或证据已变更";
    }
    if (j.inputRev !== current.rev) error = "草稿已更新，请重新提交";
    if (error) {
      j.error = error;
      receipt(d, j, 0, "失败");
    } else if (j.kind === "候选") {
      j.options = d.assets
        .filter(
          (a) =>
            allowed(a, p) && a.type === "image" && (!a.sku || a.sku === p.sku),
        )
        .map((a) => a.id);
      if (j.mode === "超时") j.status = "待核对";
      else receipt(d, j, j.held, "完成");
    } else {
      j.files = files;
      current.output = j.id;
      current.rev++;
      receipt(d, j, 0, "完成");
    }
    await event(
      { team, name: "本地媒体进程" },
      j.kind + " · " + j.status,
      j.id,
      { version: j.version, cost: j.cost },
      c,
    );
    return !!j.files;
  });
  if (!keep) rmSync(dir, { recursive: true, force: true });
}
if (process.argv[1].endsWith("queue.mjs")) {
  for (;;) {
    try {
      let rows = (
        await pool.query(
          "select distinct team from jobs where data->>'status'='排队' or (data->>'status'='执行中' and (data->>'lease')::bigint<$1)",
          [Date.now()],
        )
      ).rows;
      let spaces = await businessTeams(process.env.TEST_SPACE);
      for (let { team } of rows) if (spaces.has(team)) await work(team);
      pulse("queue");
    } catch (e) {
      console.error(e.message);
    }
    await wait(500);
  }
}
