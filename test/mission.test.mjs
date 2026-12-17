import { work } from "../workers/queue.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { client, start, seed, team } from "./helpers.mjs";
import { day, pool, uid, update } from "../api/db.mjs";
import { allocate, missionView, askTeam, dispatch } from "../api/mission.mjs";
import { inspectCopy } from "../api/review.mjs";
import { verify } from "../api/core.mjs";
const sku = {
  id: "S",
  product: "G",
  name: "标准装 · 300 ml",
  fact: "局部预处理",
  proof: "包装背标",
  until: "2099-01-01",
  rev: 1,
};
function draft(line) {
  return {
    id: "P",
    sku: "S",
    fact: sku,
    parts: ["开场", "展示", line].map((text, i) => ({
      text,
      id: String(i),
      ms: 3000,
    })),
  };
}
test("审片助手 · 位置、原文、证据、单位、字幕与已知漏检", () => {
  const d = { skus: [sku], products: [{ id: "G" }] };
  for (let text of [
    "净含量500毫升",
    "规格：0.5 L",
    "百分之百有效",
    "100%有效",
    "百分百有效",
    "100％ 有 效",
  ]) {
    let p = draft(text),
      [a] = inspectCopy(p, sku);
    assert.equal(a.where, "第 3 镜 · 6s");
    assert.equal(a.quote, text);
    assert.throws(() => verify(d, p), /第 3 镜/);
  }
  for (let text of [
    "净含量0.3L",
    "净含量300毫升",
    "加入500毫升水",
    "100%棉",
    "不保证百分之百有效",
  ])
    verify(d, draft(text));
  assert.equal(
    inspectCopy(
      {
        ...draft(""),
        tracks: { words: [{ text: "百分之" }, { text: "百有效" }] },
      },
      sku,
    )[0].where,
    "逐词字幕",
  );
  assert.equal(
    inspectCopy(
      { ...draft("净重 500 克"), format: "图文" },
      { ...sku, name: "100g" },
    )[0].where,
    "第 3 页",
  );
});
test("总控 · 尾分守恒、自然流量基线隔离、快照撤回", () => {
  assert.deepEqual(
    allocate(30000, 7),
    [4286, 4286, 4286, 4286, 4286, 4285, 4285],
  );
  let d = {
    jobs: [],
    topics: [],
    missions: [{ outputs: [{ project: "P" }] }],
    projects: [{ id: "P", sku: "S", budget: 0 }],
    publications: [],
    snapshots: [],
  };
  for (let i = 1; i <= 6; i++) {
    d.publications.push({
      project: "P",
      id: String(i),
      time: "2026-01-0" + i + "T00:00",
      account: i === 4 ? "other" : "A",
      paid: i === 5,
      diagnosis: { snapshot: String(i), hypothesis: "只改首镜" },
    });
    d.snapshots.push({
      id: String(i),
      publication: String(i),
      window: "7d",
      flow: "自然",
      values: { clicks: i, exposure: 100 },
    });
  }
  const get = () => {
    missionView(d, { role: "运营" });
    return d.missions[0].outputs[0].records.at(-1);
  };
  assert.equal(get().median, 0.02);
  d.snapshots[5].withdrawn = true;
  assert(!get().hypothesis);
});
test("推广任务 · 意图、预览、预算、账号、并发和撤权", async (t) => {
  let k = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let a = await client(k.林晓),
    o = await client(k.韩宁),
    maker = await client(k.周然);
  const goal = "下周推广去渍喷雾，预算300元，抖音5条，小红书3篇";
  const path = "agents/interpret";
  const { intent } = await o(path, { goal });
  assert.deepEqual(intent.counts, [5, 3]);
  assert.equal(intent.limit, 30000);
  assert.equal(intent.product, "G1");
  const answer = await o(path, {
    goal: "过去七天，哪些关注账号的作品表现突出？",
  });
  assert(answer.report.items.length && answer.report.watched);
  await maker(path, { goal }, 403);
  let spec = {
    goal,
    owner: "U2",
    limit: 30000,
    sku: "G1-S1",
    targets: [
      { account: "A0", count: 5 },
      { account: "A1", count: 3 },
    ],
    due: intent.due,
    days: 7,
    watched: false,
  };
  await maker.cmd("missionPlan", { spec }, 403);
  await o.cmd("missionPlan", { spec: { ...spec, limit: 1000000 } }, 422);
  await o.cmd("missionPlan", { spec: { ...spec, due: "2032-02-31" } }, 422);
  let plan = async () => {
    let { id } = await o.cmd("missionPlan", { spec });
    let m = (await o.state()).missions.find((x) => x.id === id);
    return {
      id,
      rev: m.rev,
      selected: m.items.map((x, i) => ({ key: x.key, choice: i % 2 })),
    };
  };
  let x = await plan();
  assert.equal((await o.state()).projects.length, 0);
  await o.cmd("missionCancel", x);
  await o.cmd("missionStart", x, 409);
  let y = await plan();
  await update(team, (d) => {
    d.skus[0].rev++;
  });
  await o.cmd("missionStart", y, 409);
  let z = await plan(),
    key = uid();
  await o.cmd(
    "missionStart",
    { ...z, selected: [z.selected[0], z.selected[0]] },
    422,
  );
  let [one, two] = await Promise.all([
    o.cmd("missionStart", z, 200, key),
    o.cmd("missionStart", z, 200, key),
  ]);
  assert.deepEqual(one, two);
  assert.equal(one.ids.length, 8);
  await o.cmd("missionStart", z, 409);
  let d = await o.state();
  assert.equal(d.projects.length, 8);
  assert.equal(new Set(d.projects.map((p) => p.title)).size, 8);
  assert.equal(d.jobs.length, 8);
  assert.equal(d.projects.filter((p) => p.format === "图文").length, 3);
  assert(d.projects.every((p) => p.budget === 3750));
  assert.equal(d.publications.length + d.releases.length, 0);
  assert.deepEqual((await maker.state()).missions, []);
  for (let i = 0; i < 8; i++) await work(team);
  d = await o.state();
  assert.equal(d.jobs.filter((x) => x.status === "完成").length, 8);
  assert(
    d.projects.every(
      (x) => x.output && x.status === "制作中" && !x.body.includes("中位数"),
    ),
  );
  assert.equal(d.publications.length + d.releases.length, 0);
  const p = d.projects[0];
  await o.cmd(
    "projectSetup",
    {
      id: p.id,
      rev: p.rev,
      owner: p.owner,
      due: p.due,
      budget: 3800,
      target: 30,
      goal: "商品点击率",
    },
    422,
  );
  await a.cmd("grant", { id: "A1", members: ["U2"] });
  assert.deepEqual((await o.state()).missions, []);
  await o.cmd("missionPlan", { spec }, 403);
});

test("资料缺口保留草稿，暂停和非法指令不越权，纯问数不写入", async () => {
  const d = {
    settings: { limit: 30000, mode: "fixture" },
    members: [{ id: "maker", role: "制作" }],
    projects: [],
    publications: [],
    versions: [],
    releases: [],
    snapshots: [],
    topics: [],
    works: [],
    sources: [],
    watch: [],
    accounts: [{ id: "a", platform: "抖音" }],
    skus: [sku],
    products: [{ id: "G", name: "去渍喷雾" }],
    assets: [],
    alerts: [],
    jobs: [],
    missions: [],
  };
  const user = { role: "运营", id: "op", name: "测试" };
  const before = structuredClone(d);
  assert.equal(askTeam(d, user, { goal: "近7天竞品互动" }).report.total, 0);
  assert.throws(() => askTeam(d, user, { goal: "查近14天的互动" }), /周期/);
  assert.throws(
    () => askTeam(d, user, { goal: "帮我自动发布所有草稿" }),
    /仅支持/,
  );
  assert.deepEqual(d, before);
  const spec = {
    goal: "推广去渍喷雾",
    owner: "maker",
    sku: "S",
    limit: 12000,
    targets: [{ account: "a", count: 2 }],
    due: day(),
    days: 7,
    watched: false,
  };
  let { id } = dispatch(d, user, { action: "missionPlan", spec });
  let request = {
    id,
    action: "missionStart",
    rev: 1,
    selected: [{ key: "a-1", choice: 1 }],
  };
  d.settings.paused = true;
  assert.throws(() => dispatch(d, user, request), /暂停/);
  d.settings.paused = false;
  dispatch(d, user, request);
  assert.equal(d.jobs.length, 0);
  assert.equal(d.projects.length, 1);
  assert.equal(d.projects[0].budget, 12000);
  assert(!d.projects[0].body.includes("商品依据"));
  assert.deepEqual(
    d.projects[0].parts.map((x) => x.text),
    d.missions[0].items[0].choices[1].parts,
  );
  assert.match(d.missions[0].outputs[0].reason, /素材/);
});
