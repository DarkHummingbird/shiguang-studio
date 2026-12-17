import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { team, client, seed, start, brief } from "./helpers.mjs";
import { pool, uid, update } from "../api/db.mjs";
import { origin, contract, ports } from "../api/runtime.mjs";
import { generate, pack, unpack } from "../scripts/vault.mjs";
import { dashboard, aggregate } from "../api/journey.mjs";
import { followMetrics } from "../api/flow.mjs";
test("1.0 · 仅模拟接口与代理来源", () => {
  let d = { id: "qa", settings: { mode: "fixture" } };
  assert.equal(ports(d).length, 6);
  for (let p of ports(d))
    assert.throws(
      () => contract({ ...d, settings: { mode: "execute" } }, p.port, {}),
      /禁止执行/,
    );
  assert.throws(() => contract(d, "publication", { request: "req" }));
  assert.throws(() => origin("http://example.invalid", "demo"));
  assert.throws(() => origin("https://example.invalid", "demo"));
  assert.equal(
    origin("https://example.invalid", "org" + "a".repeat(32)).host,
    "example.invalid",
  );
});
test("1.0 · 计入零发布活跃周，六周成熟度、分组和撤回", () => {
  let d = {
    settings: {
      trials: [{ start: "2026-01-05" }],
      routine: { on: true, review: true },
    },
    journeys: [],
    topics: [],
    versions: [],
    projects: [],
    publications: [],
    snapshots: [],
    releases: [],
    skus: [],
    products: [],
  };
  for (let i = 0; i < 6; i++) {
    let t = Date.parse("2026-01-05T04:00:00Z") + i * 7 * 86400000,
      at = new Date(t).toISOString(),
      id = String(i);
    d.journeys.push(
      { type: "送审", at },
      { type: "选题计时", ms: i < 2 ? 60000 : 30000, at },
    );
    if (i === 0) continue;
    d.versions.push({
      id,
      draft: {
        goal: "商品点击率",
        threshold: 200,
        platform: "抖音",
        format: "视频",
        sku: "A",
        topic: "T",
        parts: [{ ms: 1000 }],
        title: "演示",
      },
    });
    d.releases.push({ id, version: id });
    d.publications.push({
      id,
      release: id,
      external: id,
      account: "A0",
      time: at,
      promotion: i === 3,
    });
    for (let [window, h] of [
      ["2h", 2],
      ["24h", 24],
      ["7d", 168],
    ])
      d.snapshots.push({
        at: new Date(t + h * 3600000).toISOString(),
        id: id + window,
        publication: id,
        flow: "自然",
        window,
        source: "人工",
        revision: 1,
        values: { exposure: 100, clicks: 3 },
      });
  }
  let x = dashboard(d, Date.parse("2026-03-01"));
  assert.equal(x.weeks.at(-1).total, 0);
  assert.equal(x.trial.ready, true);
  assert.equal(x.trial.before.weekly, 0.5);
  assert.equal(x.trial.minutes, -50);
  assert.equal(x.trial.segments.length, 2);
  assert.equal(x.trial.after.recovery, 100);
  assert.equal(aggregate([x, x]).at(-1).count, 2);
  assert.equal(dashboard(d, Date.parse("2026-02-07")).trial.ready, false);
  d.topics.push({ id: "T", works: [] });
  d.skus.push({
    id: "A",
    product: "G",
    fact: "卖点",
    proof: "说明",
    until: "2099-01-01",
  });
  d.products.push({ id: "G" });
  followMetrics(d);
  followMetrics(d);
  assert.equal(d.topics.length, 6);
  d.snapshots.at(-1).withdrawn = true;
  followMetrics(d);
  assert(d.topics.find((t) => t.parent === "5").withdrawn);
  assert.equal(d.publications.at(-1).diagnosis, undefined);
  d.snapshots.at(-1).withdrawn = false;
  followMetrics(d);
  assert.equal(d.topics.find((t) => t.parent === "5").status, "候选");
});
test("1.0 · 端到端专项", async (t) => {
  let keys = seed(),
    stop = await start(),
    c = await client(keys.林晓);
  t.after(async () => {
    await stop();
    await pool.end();
  });
  await t.test("轮换码撤销已有会话，跨品牌双向汇总与撤权", async () => {
    let login = uid(),
      member = await c.cmd("addMember", {
        name: "新运营",
        role: "运营",
        login,
      }),
      o = await client(login);
    let child = await c.cmd("brandCreate", {
      name: "分店",
      members: [member.id],
    });
    let path = "state?brand=" + child.id;
    assert.equal((await o(path)).products.length, 0);
    await o.cmd("rotateLogin", { id: member.id, login: uid() }, 403);
    let replacement = uid();
    await c.cmd("rotateLogin", { id: member.id, login: replacement });
    await o(path, undefined, 401);
    let n = await client(replacement);
    await n("workspaceReport", undefined, 403);
    let common = { type: "汇总", until: "2029-12-31" };
    let x = await c.cmd("shareScope", { ...common, target: child.id });
    assert((await c(path)).incoming.some((g) => g.id === x.id));
    await c.cmd("revokeScope", x);
    assert.equal((await c(path)).incoming.length, 0);
    let y = await c("command?brand=" + child.id, {
      action: "shareScope",
      target: team,
      ...common,
    });
    assert((await c.state()).incoming.some((g) => g.id === y.id));
    await c.cmd("brandAccess", { id: child.id, members: [] });
    await n(path, undefined, 403);
    await c("workspaceReport");
  });
  await t.test("周计划预演、重放防重、缺图停住及越权拦截", async () => {
    let config = {
      name: "每周安排",
      keyword: "",
      platform: "全部",
      trigger: "周复盘",
      task: "生成待确认周计划",
      cap: 0,
      quiet: 0,
      resume: 0,
      stop: 10,
      to: "U0",
      minimum: 0,
      until: "2029-01-01",
    };
    let { digest } = await c.cmd("rulePreview", { config });
    let r = await c.cmd("ruleSave", { config, digest });
    await c.cmd("ruleToggle", r);
    await c.cmd("ruleNow", r);
    await c.cmd("ruleNow", r);
    assert.equal((await c.state()).weeks.length, 1);
    await update(team, (d) => {
      delete d.skus.find((x) => x.id === "G1-S1").image;
    });
    let q = await c.cmd("runFlow", brief, 200, "one-flow");
    assert.deepEqual(await c.cmd("runFlow", brief, 200, "one-flow"), q);
    assert(q.steps[0].reason);
    await c.cmd("runFlow", brief, 422);
    let op = await client(keys.韩宁);
    await c.cmd("grant", { id: "A0", members: [] });
    await op.cmd("resumeFlow", { id: q.ids[0], rev: 1 }, 403);
  });
  await t.test("加密打包、逐对象校验、拒绝篡改及隔离恢复", async () => {
    let key = ".local/" + team + ".key",
      file = key + ".sg";
    generate(key);
    let x = await pack(team, file, key);
    assert(x.objects > 0);
    assert.deepEqual(await unpack(file, key), x);
    let bad = fs.readFileSync(file);
    bad[bad.length - 1] ^= 1;
    fs.writeFileSync(file + ".invalid", bad);
    await assert.rejects(unpack(file + ".invalid", key));
    let target = "restore" + team,
      r = await unpack(file, key, target);
    assert(r.files >= x.objects);
    let restored = await client(
      JSON.parse(fs.readFileSync(".local/" + target + ".json"))[target].林晓,
    );
    assert((await restored.state()).settings.paused);
    await assert.rejects(unpack(file, key, target), /恢复空间必须为空/);
  });
});
