import test from "node:test";
import assert from "node:assert/strict";
import { team, client, seed, start, brief } from "./helpers.mjs";
import { pool, update, uid, date } from "../api/db.mjs";
import { prepare } from "./channel-helper.mjs";
test("P2-02 策略复核与回滚，跨品牌授权、移交、配额、预演防重", async (t) => {
  let target = team + "b",
    k = seed(),
    k2 = seed(target),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(k.林晓),
    other = await client(k2.林晓),
    op = await client(k.韩宁);
  let [{ id }] = await prepare(c);
  let initial = await c.state(),
    p = initial.projects.find((p) => p.id === id),
    sku = p.sku;
  await update(team, (d) => {
    for (let i = 0; i < 20; i++) {
      let n = String(i + 1);
      d.publications.push({
        id: n,
        project: id,
        release: p.release,
        account: p.account,
        external: "ORD" + i,
        time: "2026-11-" + String(1 + i).padStart(2, "0") + "T08:00",
      });
      d.snapshots.push({
        id: uid(),
        at: date(),
        publication: n,
        flow: "自然",
        source: "人工",
        window: "7d",
        revision: 1,
        values: { clicks: i % 10 < 5 ? 2 : 5, exposure: 100 },
      });
    }
  });
  let seq = (i) => Array.from({ length: 5 }, (_, j) => String(i + j));
  let rounds = [];
  let policy = {
    sku,
    rounds,
    reason: "复核两轮相同口径",
    factor: "商品匹配",
    shift: 5,
    until: "2028-12-31",
  };
  for (let i of [1, 11]) {
    let e = await c.cmd("experiment", {
      a: seq(i),
      b: seq(i + 5),
      hypothesis: "商品开场",
      source: "人工",
      window: "7d",
      flow: "自然",
    });
    rounds.push(e.id);
    if (i === 1) await c.cmd("strategy", policy, 422);
  }
  await op.cmd("strategy", policy, 403);
  let change = await c.cmd("strategy", policy);
  let plan = await c.cmd("weekly", {
    owner: "U0",
    capacity: 4,
    start: "2026-12-21",
  });
  let created = await c.cmd("adopt", { ...brief, variant: "回退前" });
  let mid = await c.state();
  assert.equal(mid.topics.find((t) => t.sku === sku).weights[0], 35);
  await c.cmd("metric", {
    id: "20",
    flow: "自然",
    window: "7d",
    clicks: 0,
    exposure: 10000,
  });
  await c.cmd("strategy", policy, 422);
  await c.cmd("rollback", { sku, id: change.id, reason: "点击表现下滑" });
  let after = await c.state();
  assert.deepEqual(
    after.topics.find((t) => t.sku === sku).weights,
    [30, 25, 20, 15, 10],
  );
  assert.equal(
    after.projects.find((p) => p.id === created.ids[0]).policy.weights[0],
    35,
  );
  assert.deepEqual(after.weeks, mid.weeks);
  assert.deepEqual(after.experiments, mid.experiments);
  let config = {
    name: "快照通知",
    keyword: "",
    platform: "全部",
    trigger: "发布后回收",
    task: "模拟文本分析",
    cap: 5,
    quiet: 0,
    resume: 0,
    stop: 30,
    to: "U0",
    minimum: 0,
    until: "2028-12-31",
  };
  let save = async (id = undefined) => {
    let r = await c.cmd("rulePreview", { config });
    assert(r.count > 10);
    let a = await c.cmd("ruleSave", { config, digest: r.digest, id });
    await c.cmd("ruleToggle", a);
    await c.cmd("ruleNow", a);
    return a;
  };
  let rule = await save();
  assert.equal((await c.state()).runs.length, 1);
  config.cap = 10;
  await save(rule.id);
  let state = await c.state();
  assert.equal(state.runs.length, 2);
  assert.equal(new Set(state.runs.map((x) => x.target)).size, 2);
  await c.cmd("industry", { items: ["数码"] });
  assert.equal((await other.cmd("ask", { query: "出行充电" })).count, 0);
  assert(!(await other.state()).works.some((w) => w.industry === "数码"));
  await other("state?project=" + id, undefined, 403);
  await other("file/" + p.parts[0].asset, undefined, 403);
  assert.equal((await other("report")).length, 0);
  let g = await c.cmd("shareScope", {
    target,
    type: "素材",
    item: p.parts[0].asset,
    until: "2028-01-01",
  });
  assert((await other("shared/" + g.id)).byteLength > 100);
  await c.cmd("revokeScope", g);
  await other("shared/" + g.id, undefined, 403);
  let script = await c.cmd("shareScript", { id });
  let scope = await c.cmd("shareScope", {
    target,
    type: "模板",
    item: script.id,
    until: "2028-01-01",
  });
  await other.cmd("importScope", { ...scope, account: "A0", sku });
  assert.equal((await other.state()).scripts.length, 1);
  await op("audit", undefined, 403);
  await c.cmd("quotas", {
    projects: after.projects.length,
    assets: 500,
    days: 30,
  });
  await c.cmd("adopt", { ...brief, variant: "超限" }, 422);
  await c.cmd("handover", { from: "U1", to: "U0" });
  await op("state", undefined, 401);
});
