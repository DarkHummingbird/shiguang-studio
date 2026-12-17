import { chromium } from "playwright";
import { start, base, team, seed, client } from "./helpers.mjs";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const keys = seed(),
  stop = await start(),
  b = await chromium.launch({ channel: "chrome" }),
  p = await b.newPage({ viewport: { width: 1440, height: 960 } }),
  errors = [];
let worker = spawn("node", ["workers/queue.mjs"], {
  env: { ...process.env, TEST_SPACE: team },
  stdio: "inherit",
});
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (!r.url().startsWith(base + "/")) errors.push("非本机请求");
});
p.setDefaultTimeout(13000);
let btn = (n) => p.getByRole("button", { name: n, exact: true }).first(),
  click = (n) => btn(n).click(),
  field = (n) => p.locator('[name="' + n + '"]').first(),
  wait = (n) => p.getByText(n).first().waitFor(),
  shot = async (n) => {
    await p.locator(".toast").first().waitFor({ state: "hidden" });
    await p.screenshot({ path: "docs/助手-" + n + ".png" });
  };
try {
  const c = await client(keys.林晓);
  await p.goto(base);
  await field("key").fill(keys.林晓);
  await click("进入拾光");
  await click("进入总控");
  await click("查询竞品表现");
  await click("解析需求");
  await btn("查看来源").waitFor();
  await click("查看来源");
  await p.getByRole("dialog").waitFor();
  await p.keyboard.press("Escape");
  await click("双端推广示例");
  await click("解析需求");
  await field("sku").selectOption("G1-S1");
  assert.equal(await field("limit").inputValue(), "300");
  assert.equal(await p.getByLabel("抖音数量").inputValue(), "5");
  assert.equal(await p.getByLabel("小红书数量").inputValue(), "3");
  await p.getByLabel("抖音数量").fill("1");
  await p.getByLabel("小红书数量").fill("1");
  await shot("运营总控");
  await click("生成方案预览");
  await wait(/策划助手 · 勾选/);
  assert.equal((await c.state()).projects.length, 0);
  await p.reload();
  await wait(/策划助手 · 勾选/);
  await p.locator(".sgPick").nth(1).click();
  await shot("策划");
  await click("确认分派并合成");
  await wait(/创作助手 · 2 份/);
  await p
    .locator(".sgDesk .line")
    .filter({ hasText: "待送审" })
    .nth(1)
    .waitFor({ timeout: 35000 });
  let d = await c.state();
  assert.equal(d.jobs.filter((x) => x.status === "完成").length, 2);
  assert.equal(d.publications.length, 0);
  await click("进入项目");
  await p.getByRole("button", { name: /第 3 镜/ }).click();
  await p.getByLabel("镜头字幕").fill("净含量500毫升，百分之百有效");
  await click("保存修改");
  await wait(/2 项待修正/);
  await p.locator(".sgReview").scrollIntoViewIfNeeded();
  await shot("审片");
  await p.getByLabel("镜头字幕").fill("净含量300毫升，请查看背标");
  await click("保存修改");
  await wait(/文案与资料预检/);
  await click("合成视频");
  await click("送审");
  await click("锁定并送审");
  await click("审核通过");
  await click("登记发布");
  await field("external").fill("sg-ops-qa-1");
  await field("time").fill(
    new Date(Date.now() - 8 * 86400000).toISOString().slice(0, 16),
  );
  await click("保存记录");
  await click("回填");
  await field("window").selectOption("7d");
  for (const [k, v] of Object.entries({
    views: 1000,
    exposure: 500,
    clicks: 12,
    orders: 1,
  }))
    await field(k).fill(String(v));
  await click("保存快照");
  await wait(/7d · 自然/);
  await click("运营工作台");
  await click("进入总控");
  await click("查看任务");
  await wait(/7 天点击率 2.40%/);
  await p.getByText(/7 天点击率 2.40%/).scrollIntoViewIfNeeded();
  await shot("复盘");
  await click("核对实验建议");
  await btn("确认并建稿").waitFor();
  await p.keyboard.press("Escape");
  assert.equal((await c.state()).projects.length, 2);
  await p.setViewportSize({ width: 390, height: 844 });
  assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
  assert.deepEqual(errors, []);
  console.log(
    "Chrome 运营总控 · 问数、双端规划、选择、独立合成、审片修正、人审、回填、对照与移动视口 PASS",
  );
} catch (e) {
  console.error(
    errors,
    (
      await p
        .locator("article")
        .innerText({ timeout: 800 })
        .catch(() => "")
    ).slice(0, 610),
    await p.locator(".toast").allTextContents(),
  );
  await p.screenshot({ path: ".local/mError.png" });
  throw e;
} finally {
  worker.kill();
  await b.close();
  await stop();
}
