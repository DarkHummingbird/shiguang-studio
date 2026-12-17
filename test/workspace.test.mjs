import { test } from "node:test";
import assert from "node:assert/strict";
import { client, seed, start, team, brief } from "./helpers.mjs";
import { work } from "../workers/queue.mjs";
import { pool } from "../api/db.mjs";
import { businessTeams } from "../api/workspace.mjs";
import { snapshot } from "../scripts/backup.mjs";
import fs from "node:fs";
test("工作空间、任务偏好及经营归因", async (t) => {
  let keys = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let a = await client(keys.林晓),
    op = await client(keys.韩宁),
    reader = await client(keys.许晴);
  await t.test("品牌成员隔离、账号、媒体、调度范围与即时撤权", async () => {
    let body = { name: "独立品牌", members: [(await op.state()).user.id] };
    await op.cmd("brandCreate", body, 403);
    let { id } = await a.cmd("brandCreate", body);
    await a.cmd("brandCreate", body, 422);
    assert((await businessTeams(team)).has(id));
    assert(!(await businessTeams()).has(id));
    let query = "?brand=" + id;
    assert.equal((await op("state" + query)).products.length, 0);
    await reader("state" + query, undefined, 403);
    await a("state?brand=blank", undefined, 403);
    await a("command" + query, {
      action: "account",
      name: "测试",
      platform: "抖音",
    });
    assert.equal((await a("state" + query)).accounts.length, 1);
    let asset = await a(
      "upload" + query + "&name=brand",
      fs.readFileSync(".local/sample/0.png"),
    );
    await a("file/" + asset.id, undefined, 403);
    assert((await op("file/" + asset.id + query)).byteLength);
    await a.cmd("brandAccess", { id, members: [] });
    await op("file/" + asset.id + query, undefined, 403);
    assert.equal((await op.state()).brands.length, 1);
    assert.equal((await a.state()).brands.length, 2);
    assert((await snapshot(id)).files);
  });
  let id;
  await t.test(
    "品牌→账号→商品→任务，空值回退、旧稿隔离和模拟策划",
    async () => {
      for (let [rev, [scope, id, values]] of [
        ["品牌", team, { tone: "自然", opening: "开场", ending: "结束" }],
        ["账号", "A0", { tone: "理性", size: 19 }],
        ["商品", "G1", { tone: "专业", y: 68, mode: "达人体验" }],
      ].entries())
        await a.cmd("setProfile", { scope, id, values, rev });
      await a.cmd(
        "setProfile",
        { scope: "品牌", id: team, values: {}, rev: 0 },
        409,
      );
      let res = await a.cmd("adopt", brief);
      id = res.ids[0];
      let p = (await a.state()).projects.find((x) => x.id === id);
      assert.equal(p.tone, "专业");
      assert.equal(p.mode, "达人体验");
      assert.equal(p.parts[0].size, 19);
      assert.equal(p.parts[0].y, 68);
      let values = { opening: "本稿专用", tone: "" };
      let preview = await a.cmd("previewProfile", { id, values });
      assert.equal(preview.origins.tone, "商品");
      assert.equal(preview.origins.ending, "品牌");
      await a.cmd("taskProfile", {
        id,
        values,
        rev: p.rev,
        prefRev: preview.rev,
      });
      await a.cmd("setProfile", {
        scope: "商品",
        id: "G1",
        values: { tone: "新一版" },
        rev: 3,
      });
      let d = await a.state();
      p = d.projects.find((x) => x.id === id);
      assert.equal(p.tone, "专业");
      let { id: job } = await a.cmd("model", {
        id,
        rev: p.rev,
        kind: "文本策划",
        quote: 50,
      });
      assert.match(
        (await a.state()).jobs.find((x) => x.id === job).proposal.text,
        /本稿专用.*\n.*结束/,
      );
    },
  );
  await t.test(
    "跨款拆单守恒、退款修订、主指标快照、漏斗分母与去重",
    async () => {
      let define = {
        op: "合计",
        left: "net",
        name: "净额",
        window: "7d",
        flow: "自然",
        source: "人工",
        direction: "至少",
      };
      let { id: kpiId } = await a.cmd("defineKpi", define);
      await a.cmd("defineKpi", { ...define, left: "attributed" });
      let { id: field } = await a.cmd("addField", { name: "询单", unit: "人" });
      let ratio = await a.cmd("defineKpi", {
        ...define,
        name: "咨询效率",
        left: field,
        right: "views",
        op: "比率 %",
      });
      let deals = await a.cmd("defineKpi", {
        ...define,
        name: "笔数",
        left: "deals",
      });
      let state = async () =>
          (await a.state()).projects.find((x) => x.id === id),
        p = await state();
      let r = await a.cmd("projectSetup", {
        id,
        kpiId,
        threshold: 800,
        rev: p.rev,
        target: 9,
        due: p.due,
        budget: p.budget,
        owner: p.owner,
      });
      await a.cmd("render", { id, rev: r.rev });
      await work(team);
      p = await state();
      await a.cmd("submit", { id, rev: p.rev });
      await a.cmd("approve", { id, rev: p.rev + 1 });
      p = await state();
      assert.equal(p.kpi.version, 1);
      let { id: pub } = await a.cmd("publish", {
        id,
        rev: p.rev,
        release: p.release,
        external: "ORDER-QA",
        time: "2026-01-01T10:00",
      });
      let order = {
        number: "QA1",
        time: "2026-01-02T11:00",
        flow: "自然",
        method: "订单明细",
        total: 1000,
        refund: 150,
        lines: [
          { publication: pub, sku: "G1-S1", amount: 600, refund: 100 },
          { publication: pub, sku: "G1-S2", amount: 400, refund: 50 },
        ],
      };
      await a.cmd("bookOrder", { ...order, total: 900 }, 422);
      await a.cmd("bookOrder", { ...order, time: "2026-01-10T11:00" }, 422);
      let first = await a.cmd("bookOrder", order);
      await a.cmd("bookOrder", order, 409);
      let metric = { id: pub, window: "7d", views: 0, [field]: 4 };
      await a.cmd("metric", metric);
      let result = (d, k) => d.attribution.find((x) => x.id === k);
      let d = await a.state();
      assert.equal(result(d, ratio.id).total.reason, "分母为零");
      assert.equal(result(d, kpiId).total.value, 850);
      assert.equal(result(d, deals.id).total.value, 1);
      assert.equal(result(d, kpiId).groups.sku.length, 2);
      assert.equal(d.weeklyResults[0].passed, 1);
      await a.cmd("metric", { ...metric, views: 50 });
      order.refund = 250;
      order.lines[0].refund = 200;
      await a.cmd("bookOrder", {
        ...order,
        previous: first.id,
        reason: "补记退款",
      });
      d = await a.state();
      assert.equal(result(d, kpiId).total.value, 750);
      assert.equal(result(d, ratio.id).total.value, 8);
      assert.equal(d.weeklyResults[0].passed, 0);
      assert(!JSON.stringify(await reader.state()).includes("QA1"));
      await reader.cmd("bookOrder", order, 403);
      let csv = "id,window,views,客服咨询\n" + pub + ",24h,250,15",
        map = { [field]: 3 };
      let auto = await a.cmd("defineKpi", {
        ...define,
        name: "咨询转化",
        op: "比率 %",
        left: field,
        right: "views",
        window: "24h",
        source: "自动择源",
      });
      await a.cmd("metric", { id: pub, window: "24h", views: 400 });
      let preview = await a.cmd("csv", { csv, map });
      assert.equal(preview.count, 1);
      let imported = await a.cmd("csv", {
        csv,
        map,
        save: true,
        digest: preview.digest,
      });
      assert.equal(result(await a.state(), auto.id).total.value, 6);
      await a.cmd("withdraw", { batch: imported.batch });
      let missing = result(await a.state(), auto.id);
      assert.equal(missing.total.value, null);
      assert.equal(missing.groups.publication[0].detail[0].right, 400);
      assert.equal(missing.groups.publication[0].detail[0].left, null);
      let second = await a.cmd("publish", {
        id,
        rev: p.rev,
        release: p.release,
        external: "ORDER-QA2",
        time: "2026-01-01T10:00",
      });
      await a.cmd("metric", {
        id: second.id,
        window: "7d",
        views: 150,
        [field]: 6,
      });
      await a.cmd("bookOrder", {
        ...order,
        number: "QA2",
        lines: [order.lines[0], { ...order.lines[1], publication: second.id }],
      });
      d = await a.state();
      assert.equal(result(d, ratio.id).total.value, 5);
      assert.equal(result(d, deals.id).total.value, 2);
      assert.equal(result(d, kpiId).total.value, 1500);
      assert.deepEqual(
        result(d, kpiId)
          .groups.publication.map((x) => x.value)
          .sort((a, b) => a - b),
        [350, 1150],
      );
    },
  );
});
