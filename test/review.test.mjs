import test from "node:test";
import assert from "node:assert/strict";
import { client, seed, start, team, brief } from "./helpers.mjs";
import {
  prepare,
  authorize,
  plan,
  confirm,
  cnTime,
} from "./channel-helper.mjs";
import { pool, update } from "../api/db.mjs";
import { sync } from "../api/providers.mjs";
test("审查 · 长缺口、角色隔离、分支、审批、排期、成本与经营指标", async (t) => {
  const keys = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  const c = await client(keys.林晓),
    op = await client(keys.韩宁);
  await t.test("100 个周期分批恢复、重叠游标去重", async () => {
    await update(team, (d) => {
      let f = d.feeds[0],
        now = Date.now();
      f.last = new Date(now - 100 * 36e5).toISOString();
      sync(d, f, "恢复补采", now);
      assert.equal(f.cursor, 72);
      sync(d, f, "恢复补采", now);
      assert.equal(f.cursor, 100);
      assert.equal(d.works.filter((x) => x.id.startsWith("sync-")).length, 100);
    });
  });
  await t.test(
    "新成员无默认账号权限、登录码不回显、私人集合不共享",
    async () => {
      let login = crypto.randomUUID(),
        body = { login, role: "只读", name: "验收分析" };
      await op.cmd("addMember", body, 403);
      await c.cmd("addMember", body);
      let other = await client(login);
      assert.equal((await other.state()).accounts.length, 0);
      assert(!JSON.stringify(await c.state()).includes(login));
      await other.cmd("adopt", brief, 403);
      await c.cmd("favourite", { id: "W1" });
      await c.cmd("shareFolder", { ids: ["W1"], name: "内部备选" });
      let folders = async () =>
        (await op.state()).works.find((x) => x.id === "W1").folders;
      assert.equal((await folders()).length, 0);
      await c.cmd("shareFolder", {
        ids: ["W1"],
        name: "内部备选",
        shared: true,
      });
      assert.equal((await folders()).length, 1);
    },
  );
  await t.test("拆解取舍、并发版本、预算和归档", async () => {
    let items = ["问题", "略去", "结尾"].map((kind, i) => ({
      kind,
      skip: i === 1,
      at: null,
      note: "",
    }));
    await c.cmd("segments", { id: "W1", items, rev: 0 });
    await c.cmd("segments", { id: "W1", items, rev: 0 }, 409);
    let { id: topic } = await c.cmd("topic", {
      title: "参考合并验收",
      reason: "取舍",
      sku: "G1-S1",
      works: ["W1", "W2", "W1"],
    });
    let {
      ids: [id],
    } = await c.cmd("adopt", { ...brief, topic });
    let p = (await c.state()).projects.find((p) => p.id === id);
    assert.deepEqual(
      p.parts.slice(0, 2).map((s) => s.kind),
      ["问题", "结尾"],
    );
    await c.cmd("topicGroup", { id: topic, state: "归档" }, 422);
    await c.cmd("projectSetup", {
      id,
      owner: p.owner,
      goal: "商品点击率",
      due: "2027-01-01",
      budget: 10,
      target: 10,
      rev: 1,
    });
    await c.cmd("model", { id, rev: 2, kind: "文本策划", quote: 50 }, 422);
    await c.cmd("closeDraft", { id, rev: 2, reason: "结束" });
    await c.cmd("topicGroup", { id: topic, state: "归档" });
    await c.cmd("adopt", { ...brief, topic }, 422);
    let split = await c.cmd("splitTopic", { id: topic });
    assert.equal(split.ids.length, 2);
  });
  await t.test("锁定内容不可覆盖，实拍片段不能用图片合成", async () => {
    let {
      ids: [id],
    } = await c.cmd("adopt", { ...brief, variant: "实拍验证" });
    let { title, body, parts } = (await c.state()).projects.find(
      (p) => p.id === id,
    );
    parts[0].locked = true;
    let base = { id, title, body, parts };
    await c.cmd("save", { ...base, rev: 1 });
    await c.cmd("candidate", { id, slot: parts[0].id, rev: 2 }, 422);
    parts[0].locked = false;
    await c.cmd("save", { ...base, rev: 2, parts: parts.slice(1) }, 422);
    await c.cmd("save", { ...base, rev: 2 });
    parts[0].method = "实拍";
    await c.cmd("save", { ...base, rev: 3 });
    await c.cmd("render", { id, rev: 4 }, 422);
  });
  await t.test("单项与批量变体均保留百分比单位", async () => {
    let {
      ids: [id],
    } = await c.cmd("adopt", { ...brief, variant: "阈值校验", threshold: 4.5 });
    let one = await c.cmd("variant", { id, variant: "校验A", angle: "校验A" });
    let many = await c.cmd("series", {
      id,
      angles: "校验B,校验C",
      accounts: ["A0"],
      owner: brief.owner,
    });
    let ids = [...one.ids, ...many.ids];
    assert.equal(ids.length, 3);
    for (let p of (await c.state()).projects.filter((p) => ids.includes(p.id)))
      assert.equal(p.threshold, 450);
  });
  await t.test("商品批量导入 · 隔离、冲突选择与过期预览", async () => {
    let brand = (await c.state()).name;
    let csv =
      "brand,code,sku,name,price,priceUntil,category,audience,limit,spec,fact,proof,until,color,pack,barcode\n" +
      brand +
      ",BTEST,BTEST1,测试,99,2028-12-31,个护,成人,注意,大,规格,标签,2028-12-31,红,盒,0001";
    let cmd = (csv, extra = {}, status = 200) =>
      c.cmd("catalog", { csv, ...extra }, status);
    let r = await cmd(csv);
    assert.equal(r.newSkus, 1);
    assert.equal((await cmd(csv.replace(brand, "其他品牌"))).errors.length, 1);
    await cmd(csv, { save: true, overwrite: [], digest: r.digest });
    csv = csv.replace("99", "88").replace("红", "绿");
    let preview = await cmd(csv);
    assert.equal(preview.changes.length, 2);
    let args = {
      save: true,
      digest: preview.digest,
      overwrite: [preview.changes.findIndex((x) => x.key === "color")],
    };
    await cmd(csv, args);
    await cmd(csv, args, 409);
    let d = await c.state(),
      sku = d.skus.find((x) => x.id === "BTEST1");
    assert.equal(sku.color, "绿");
    assert.equal(sku.barcode, "0001");
    assert.equal(d.products.find((x) => x.id === sku.product).price, 99);
  });
  let [{ id }] = await prepare(c, false);
  let project = async () => (await c.state()).projects.find((x) => x.id === id);
  await t.test("同一成品退回再送审，按最新通过版本导出", async () => {
    let p = await project();
    await c.cmd("reject", { id, rev: p.rev, note: "请说明" });
    await c.cmd("submit", { id, rev: p.rev + 1, response: "已说明" });
    await c.cmd("approve", { id, rev: p.rev + 2 });
    assert((await c("output/" + p.output + "/delivery.zip")).byteLength > 100);
  });
  await t.test("结算后冲销保留原金额、拒绝重用回执", async () => {
    let j = (await c.state()).jobs.find(
      (x) => x.project === id && x.cost === 50,
    );
    let body = { id: j.id, amount: 10, receipt: "CREDIT-1", reason: "核减" };
    await op.cmd("receiptCredit", body, 403);
    await c.cmd("receiptCredit", body);
    await c.cmd("receiptCredit", body, 422);
    let d = await c.state();
    assert.equal(d.jobs.find((x) => x.id === j.id).cost, 40);
    assert.equal(d.readiness.duplicate, 0);
  });
  await t.test("平台、账号、作品匹配，数值零与缺失分开", async () => {
    let p = await project();
    let { id: pub } = await c.cmd("publish", {
      id,
      release: p.release,
      rev: p.rev,
      external: "QA90",
      time: new Date().toISOString(),
    });
    let csv =
      "platform,account,external,window,flow,views,orders,revenue,adCost\n抖音,A0,QA90,24h,自然,55,0,899,\n";
    let r = await c.cmd("csv", { csv });
    assert.equal(r.count, 1);
    await c.cmd("csv", { csv, digest: r.digest, save: true });
    let row = (await c.state()).snapshots.find((s) => s.publication === pub);
    assert.equal(row.values.revenue, 899);
    assert.equal(row.values.orders, 0);
    assert.equal(row.values.adCost, undefined);
  });
  await t.test("非法改期事务回滚、合法改期重新确认、商品下架暂停", async () => {
    await authorize(c, "A0");
    let s = await plan(c, id, { when: cnTime(Date.now() + 3600000) });
    await confirm(c, s);
    let ref = { id: s.id, due: s.due };
    await c.cmd("moveSlot", { ...ref, when: "2027-02-30T21:00" }, 422);
    let slot = async (id) =>
      (await c.state()).schedules.find((x) => x.id === id);
    assert.equal((await slot(s.id)).status, "已排期");
    let next = await c.cmd("moveSlot", {
      ...ref,
      when: cnTime(Date.now() + 7200000),
    });
    assert.equal((await slot(s.id)).status, "已取消");
    assert.equal((await slot(next.id)).status, "待确认");
    let g = (await c.state()).products.find((g) => g.id === "G1");
    await c.cmd("manageProduct", {
      id: g.id,
      price: 99,
      category: "清洁",
      priceUntil: "2027-12-31",
      limit: "禁止夸大",
      audience: "日常",
      rev: 0,
      off: true,
    });
    assert.equal((await slot(next.id)).status, "已暂停");
    await c.cmd("adopt", brief, 422);
  });
});
