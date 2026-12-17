import { client, seed, start, team, brief } from "./helpers.mjs";
import { prepare, authorize, plan, confirm } from "./channel-helper.mjs";
import { pool, update } from "../api/db.mjs";
import { snapshot, restore } from "../scripts/backup.mjs";
import { tick } from "../workers/scheduler.mjs";
import { work } from "../workers/queue.mjs";
import { gunzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
test("P2-03 备份与隔离恢复，暂停、队列租约重领和重复定时任务", async (t) => {
  let k = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(k.林晓),
    op = await client(k.韩宁);
  let [{ id }] = await prepare(c);
  await authorize(c, "A0");
  let s = await plan(c, id);
  await confirm(c, s);
  await c.cmd("fastForward", { id: "1", window: "7d" });
  let config = {
    name: "恢复核验",
    trigger: "发布后回收",
    platform: "全部",
    keyword: "",
    minimum: 0,
    task: "站内通知",
    cap: 0,
    quiet: 0,
    resume: 0,
    stop: 20,
    to: "U0",
    until: "2028-12-31",
  };
  let { digest } = await c.cmd("rulePreview", { config }),
    rule = await c.cmd("ruleSave", { config, digest });
  await c.cmd("ruleToggle", rule);
  await tick(team);
  let {
    ids: [draft],
  } = await c.cmd("adopt", { ...brief, variant: "模拟中断" });
  let task = await c.cmd(
    "candidate",
    {
      id: draft,
      rev: 1,
      slot: (await c.state()).projects.find((p) => p.id === draft).parts[0].id,
    },
    200,
    "retry-original",
  );
  await update(team, (d) => {
    let j = d.jobs.find((x) => x.id === task.id);
    j.status = "执行中";
    j.lease = 1;
    j.run = "expired";
    d.rules[0].next = 1;
    d.publications[0].next = 1;
  });
  let before = await c.state();
  assert.equal(before.runs.length, 3);
  let target = "restore" + team,
    at = Date.now(),
    snap = await snapshot(team);
  let raw = gunzipSync(
    readFileSync(".local/backups/" + snap.digest + ".gz"),
  ).toString();
  assert(
    !raw.includes(k.林晓) &&
      !raw.includes('"secret":') &&
      !raw.includes('"sessions":'),
  );
  let copy = await restore(snap.digest, target);
  assert.equal(copy.files, snap.files);
  await assert.rejects(() => restore(snap.digest, target), /必须为空/);
  let keys = JSON.parse(readFileSync(".local/" + target + ".json"))[target],
    r = await client(keys.林晓);
  assert.notEqual(keys.林晓, k.林晓);
  assert((await r.state()).settings.paused);
  console.log("隔离恢复毫秒", Date.now() - at, "文件", copy.files);
  await r.cmd("render", { id: draft, rev: 1 }, 422);
  await op.cmd("rollout", { stage: "内部演练", reason: "测试" }, 403);
  // While paused, reconcile the expired lease without authorizing a new task.
  await r.cmd("cancel", { id: draft, job: task.id });
  await r.cmd("rollout", { stage: "双品牌模拟", reason: "跳级" }, 422);
  for (let stage of ["内部演练", "单品牌模拟", "双品牌模拟"])
    await r.cmd("rollout", { stage, reason: "隔离验收" });
  await tick(target);
  await tick(target);
  let after = await r.state();
  assert.equal(after.publications[0].next, null);
  before.publications[0].next = null;
  for (let n of ["publications", "receipts", "snapshots", "runs", "alerts"])
    assert.deepEqual(after[n], before[n], n);
  assert.equal(
    after.ledger.filter((x) => x.type === "结算" && x.amount > 0).length,
    2,
  );
  await r.cmd("confirmSlot", { id: s.id, digest: s.digest }, 422);
  let output = after.projects.find((p) => p.id === id).output;
  assert((await r("output/" + output + "/delivery.zip")).byteLength > 1000);
  await r.cmd("rollout", { stage: "暂停", reason: "回退演练" });
  await r.cmd("ruleNow", rule, 422);
  await Promise.all([work(team), work(team)]);
  await work(team);
  let done = await c.state();
  assert.equal(
    done.ledger.filter((x) => x.type === "结算" && x.job === task.id).length,
    1,
  );
  assert.equal(done.jobs.find((j) => j.id === task.id).cost, 1500);
  assert.equal(done.publications.length, 1);
});
