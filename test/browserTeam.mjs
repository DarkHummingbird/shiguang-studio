import { chromium } from "playwright";
import { seed, team, start, base, client } from "./helpers.mjs";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const keys = seed(),
  stop = await start(),
  b = await chromium.launch({ channel: "chrome" }),
  errors = [];
let worker = spawn("node", ["workers/queue.mjs"], {
  env: { ...process.env, TEST_SPACE: team },
  stdio: "inherit",
});
let button = (p, n) => p.getByRole("button", { name: n, exact: true }).first(),
  click = (p, n) => button(p, n).click(),
  field = (p, n) => p.locator('[name="' + n + '"]').first(),
  wait = (p, n) =>
    p
      .getByText(n, { exact: typeof n === "string" })
      .first()
      .waitFor(),
  done = (p) => p.locator("dialog").waitFor({ state: "hidden" }),
  shot = async (p, n) => {
    await p.locator(".toast").waitFor({ state: "hidden" });
    await p.screenshot({ path: "docs/团队-" + n + ".png" });
  };
let current = "建立团队";
try {
  async function enter(n) {
    let p = await b.newPage({ viewport: { width: 1280, height: 850 } });
    p.setDefaultTimeout(12000);
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (!r.url().startsWith(base)) errors.push("外部请求");
    });
    await p.goto(base);
    await field(p, "key").fill(keys[n]);
    await click(p, "进入拾光");
    await wait(p, "你好，" + n);
    return p;
  }
  let [leader, op, maker, review] = await Promise.all(
    ["林晓", "韩宁", "周然", "陈珂"].map(enter),
  );
  let api = await client(keys.林晓);
  await click(maker, "我的待办");
  await click(review, "审核与发布");
  await click(leader, "消息");
  current = "运营分派";
  await click(op, "采用建稿");
  await click(op, "确认并建稿");
  await button(maker, "打开").waitFor();
  await click(op, "打开");
  await click(op, "调整分派与预算");
  await op
    .locator("dialog .collaborators label")
    .filter({ hasText: "林晓" })
    .locator("input")
    .check();
  await click(op, "保存项目设置");
  await done(op);
  await wait(leader, /制作分派/);
  await click(leader, "项目协作");
  await click(maker, "消息");
  await wait(maker, /制作分派/);
  await click(maker, "处理项目");
  await wait(maker, /协作者 · 林晓/);
  await click(op, "消息");
  await click(op, "项目协作");
  current = "制作与指定审核";
  await click(maker, "合成视频");
  await click(maker, "送审");
  await field(maker, "reviewer").selectOption({ label: "陈珂" });
  await field(maker, "reviewMemo").fill("请核对第三镜面料说明");
  await click(maker, "锁定并送审");
  await done(maker);
  await button(review, "打开").waitFor();
  await review.getByLabel("待审时长").selectOption("0");
  await click(review, "打开");
  await wait(review, /指定审核 · 陈珂/);
  let pending = (await api.state()).projects[0];
  await api.cmd("approve", { id: pending.id, rev: pending.rev }, 403);
  await shot(review, "指定审核");
  await click(maker, "消息");
  await click(maker, "项目协作");
  current = "定位批注和退回";
  await click(review, "添加批注");
  await field(review, "where").fill("第 3 镜 6s");
  await field(review, "note").fill("请补充面料说明");
  await click(review, "保存并提醒");
  await done(review);
  await click(review, "批注退回");
  await field(review, "note").fill("需复核面料");
  await click(review, "确认退回");
  await done(review);
  await wait(maker, /审核退回/);
  await shot(maker, "协作消息");
  await maker
    .locator(".line")
    .filter({ hasText: "审核退回" })
    .getByText("处理项目")
    .click();
  await wait(maker, /V2 · 已退回/);
  await click(review, "运营工作台");
  await click(review, "我的待办");
  await click(maker, "回应");
  await field(maker, "text").fill("已核对面料说明");
  await click(maker, "标记解决");
  await done(maker);
  await maker.getByRole("button", { name: /第 3 镜/ }).click();
  await maker.getByLabel("镜头字幕").fill("先查看适用面料和洗护说明");
  await click(maker, "保存修改");
  await click(maker, "合成视频");
  await click(maker, "送审");
  assert.equal(await field(maker, "reviewer").inputValue(), pending.reviewer);
  await field(maker, "response").fill("已修改第三镜");
  await click(maker, "锁定并送审");
  await done(maker);
  current = "移动审片与核准";
  await button(review, "打开").waitFor();
  await review.setViewportSize({ width: 390, height: 844 });
  await review.goto(base + "/#5/3/");
  await wait(review, /已修改第三镜/);
  await click(review, "通过此版");
  await click(review, "确认核准本版");
  assert.equal(await review.locator("dialog[open]").count(), 1);
  for (let c of await review.locator("dialog input[type=checkbox]").all())
    await c.check();
  assert.equal(await review.locator("dialog input:checked").count(), 6);
  await shot(review, "移动核准");
  await click(review, "确认核准本版");
  await done(review);
  await wait(op, /审核通过/);
  await op
    .locator(".line")
    .filter({ hasText: "审核通过" })
    .getByText("处理项目")
    .click();
  await click(op, "登记发布");
  await field(op, "external").fill("ops-test-1");
  await field(op, "time").fill(
    new Date(Date.now() + 8 * 3600000 - 60 * 1000).toISOString().slice(0, 16),
  );
  await click(op, "保存记录");
  await done(op);
  let d = await api.state();
  assert.equal(d.versions.find((v) => v.number === 2).checks.items.length, 6);
  assert.equal(d.publications.length, 1);
  current = "回收与首页口径";
  await click(op, "运营工作台");
  await click(op, "我的待办");
  await wait(op, /分派与审核/);
  assert(!(await op.getByText(/待回填/).count()));
  for (let [k, label] of [
    "全部平台",
    "竞品动态",
    "待判断选题",
    "进行中的制作任务",
  ].entries()) {
    await click(op, "运营工作台");
    let card = op.locator(".metric").nth(k);
    let count = Number(await card.locator("strong").innerText());
    await card.click();
    if (k === 1) {
      await op
        .locator(".inboxModes [aria-pressed=true]")
        .filter({ hasText: label })
        .waitFor();
    } else await wait(op, new RegExp(label + "\\s*·\\s*" + count + "(?!\\d)"));
    if (k === 2 && count) {
      await click(op, "稍后判断");
      let tomorrow = new Date(Date.parse(d.today) + 86400000)
        .toISOString()
        .slice(0, 10);
      assert.equal(await field(op, "resume").inputValue(), tomorrow);
      await click(op, "保存提醒");
      await done(op);
      await wait(op, new RegExp(label + "\\s*·\\s*" + (count - 1) + "(?!\\d)"));
    }
  }
  await click(op, "创作中心");
  await wait(op, /创作项目\s*·\s*1/);
  await op.getByPlaceholder("搜索项目、负责人或日期").fill("没有此项目");
  await wait(op, /没有匹配的任务/);
  await click(op, "重置筛选");
  await button(op, "打开").waitFor();
  current = "重复登记和到期定位";
  await click(op, "打开");
  async function register(external) {
    await click(op, "登记发布");
    await field(op, "external").fill(external);
    await field(op, "time").fill(
      new Date(Date.now() + 5 * 3600000).toISOString().slice(0, 16),
    );
    await click(op, "保存记录");
    await done(op);
  }
  await register("ops-test-1");
  await wait(op, "查看全部记录");
  assert.equal((await api.state()).publications.length, 1);
  await click(op, "追溯项目");
  await register("ops-test-2");
  await wait(op, /ops-test-2/);
  await click(op, "运营工作台");
  await click(op, "我的待办");
  await wait(op, "待回填 2h");
  await click(op, "查看记录");
  await wait(op, "查看全部记录");
  await wait(op, /ops-test-2/);
  assert.equal(await op.getByText(/ops-test-1/).count(), 0);
  await click(op, "回填");
  assert.equal(await field(op, "window").inputValue(), "2h");
  await field(op, "views").fill("200");
  await click(op, "保存快照");
  await done(op);
  await wait(op, /2h · 自然/);
  await click(op, "运营工作台");
  await click(op, "我的待办");
  await wait(op, /分派与审核/);
  assert(!(await op.getByText(/待回填/).count()));
  assert.deepEqual(errors, []);
  console.log(
    "Chrome · 四人同步分派、指定审核、权限、退回、回应、移动核准、登记与筛选 PASS",
  );
} catch (e) {
  console.error(current, errors);
  for (let p of b.contexts().flatMap((x) => x.pages()))
    console.error(
      (
        await p
          .locator("article")
          .innerText({ timeout: 600 })
          .catch(() => "")
      ).slice(0, 165),
      (
        await p
          .locator("dialog")
          .innerText({ timeout: 200 })
          .catch(() => "")
      ).slice(-155),
    );
  throw e;
} finally {
  worker.kill();
  await b.close();
  await stop();
}
