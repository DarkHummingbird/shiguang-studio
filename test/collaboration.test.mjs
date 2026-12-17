import { client, start, seed, team, brief } from "./helpers.mjs";
import {
  prepare,
  authorize,
  plan,
  cnTime,
  confirm,
} from "./channel-helper.mjs";
import { pool, update } from "../api/db.mjs";
import { snapshot, restore } from "../scripts/backup.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { setTimeout as wait } from "node:timers/promises";
test("定位协作、撤回批准、回收站、双品牌灰度及队列进程重启", async (t) => {
  let k = seed(),
    k2 = seed(team + "second"),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(k.林晓),
    other = await client(k2.林晓),
    maker = await client(k.周然);
  let [{ id }] = await prepare(c, false);
  let project = async () => (await c.state()).projects.find((p) => p.id === id);
  let p = await project();
  let issue = await c.cmd("issue", {
    id,
    rev: p.rev,
    to: "U2",
    where: "第 2 镜 04s",
    note: "请核对证据",
  });
  await c.cmd("approve", { id, rev: p.rev }, 422);
  await maker.cmd("resolveIssue", {
    id,
    rev: p.rev,
    issue: issue.id,
    text: "核对完成",
  });
  await c.cmd("approve", { id, rev: p.rev });
  p = await project();
  await authorize(c, p.account);
  let one = await plan(c, id);
  await confirm(c, one);
  let two = await plan(c, id, { when: cnTime(Date.now() + 7200000) });
  await confirm(c, two);
  await c.cmd("withdrawApproval", {
    id,
    rev: p.rev,
    release: p.release,
    reason: "商品信息有误",
  });
  let d = await c.state();
  assert.equal(d.schedules.find((s) => s.id === two.id).status, "已暂停");
  assert.equal(d.publications[0].follow.reason, "商品信息有误");
  await c("output/" + p.output + "/delivery.zip", undefined, 403);
  await c.cmd("handlePost", {
    id,
    rev: (await project()).rev,
    post: "1",
    text: "演练下架完成",
  });
  let asset = d.assets.find((a) => a.scene === 15);
  await c.cmd("rights", { id: asset.id });
  await c.cmd("cleanup", { id: asset.id });
  await c("file/" + asset.id, undefined, 403);
  await c.cmd("restoreAsset", { id: asset.id });
  for (let actor of [c, other])
    await actor.cmd("rollout", {
      stage: "内部演练",
      reason: "检查本地授权与数据",
    });
  await c.cmd("rollout", { stage: "单品牌模拟", reason: "仅品牌一" });
  let g = await c.cmd("shareScope", {
    target: team + "second",
    type: "汇总",
    until: "2028-12-31",
  });
  for (let actor of [other, c]) {
    if (actor === other)
      await actor.cmd("rollout", {
        stage: "单品牌模拟",
        reason: "品牌二独立复核",
      });
    await actor.cmd("rollout", { stage: "双品牌模拟", reason: "品牌汇总演练" });
  }
  assert(
    (await other.state()).incoming.some(
      (i) => i.id === g.id && i.title.includes("发布 1"),
    ),
  );
  await other.cmd("rollout", { stage: "暂停", reason: "暂停第二品牌" });
  assert.equal((await c.state()).settings.paused, false);
  let {
    ids: [draft],
  } = await c.cmd("adopt", { ...brief, variant: "重启测试" });
  let job = await c.cmd("render", { id: draft, rev: 1 });
  function worker() {
    return spawn("node", ["workers/queue.mjs"], {
      env: { ...process.env, TEST_SPACE: team },
      stdio: "ignore",
    });
  }
  async function until(status) {
    for (let i = 0; i < 150; i++) {
      let r = await pool.query(
        "select data->>'status' status from jobs where team=$1 and id=$2",
        [team, job.id],
      );
      if (r.rows[0].status === status) return;
      await wait(30);
    }
    throw Error("队列状态超时 " + status);
  }
  let proc = worker();
  try {
    await until("执行中");
    proc.kill();
    await once(proc, "exit");
    await update(team, (d) => {
      d.jobs.find((j) => j.id === job.id).lease = 1;
    });
    proc = worker();
    await until("完成");
  } finally {
    if (proc.exitCode === null) proc.kill();
  }
  assert.equal(
    (await c.state()).ledger.filter(
      (l) => l.job === job.id && l.type === "结算",
    ).length,
    1,
  );
});
