import { chromium } from "playwright";
import { start, base, client } from "./helpers.mjs";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import fs from "node:fs";
import { provision } from "../scripts/provision.mjs";
import { pool } from "../api/db.mjs";
let { team, path } = await provision("清禾团队", "林晓", true);
let keys = JSON.parse(fs.readFileSync(path))[team],
  stop = await start(),
  browser = await chromium.launch({ channel: "chrome" }),
  worker = spawn("node", ["workers/queue.mjs"], {
    env: { ...process.env, TEST_SPACE: team },
    stdio: "inherit",
  });
let a = await client(keys.林晓),
  p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
  errors = [];
p.setDefaultTimeout(8000);
p.on("pageerror", (e) => errors.push(e.message));
p.on("request", (r) => {
  if (!r.url().startsWith(base)) errors.push("external request");
});
let btn = (n) => p.getByRole("button", { name: n, exact: true }).first(),
  click = (n) => btn(n).click(),
  field = (n) => p.locator('[name="' + n + '"]').first(),
  fill = (k, v) => field(k).fill(v),
  wait = (n) =>
    p
      .getByText(n, { exact: typeof n === "string" })
      .first()
      .waitFor(),
  shot = (name) => p.screenshot({ path: "docs/1.0-" + name + ".png" }),
  dialog = p.locator("dialog"),
  submit = async () => {
    await p.locator("dialog .pri").last().click();
    await dialog.waitFor({ state: "hidden" });
  };
let expect = async (fn) => {
  for (let i = 0; i < 60; i++) {
    let d = await a.state();
    if (fn(d)) return d;
    await p.waitForTimeout(150);
  }
  throw Error("状态未到达 " + String(fn));
};
try {
  let d = await a.state();
  for (let k of [
    "accounts",
    "products",
    "assets",
    "works",
    "topics",
    "projects",
    "publications",
  ])
    assert.equal(d[k].length, 0);
  assert.equal(d.feeds.length, 3);
  assert.equal(d.members.length, 1);
  await p.goto(base + "/#login/" + keys.林晓);
  await click("系统设置");
  for (const platform of ["抖音", "小红书"]) {
    await click("添加账号");
    await field("platform").selectOption(platform);
    await fill("name", "清禾");
    await submit();
    await wait(platform + " · 清禾");
  }
  await click("商品中心");
  await click("添加商品");
  for (const [k, v] of Object.entries({
    name: "织物去渍喷雾",
    code: "QH-01",
    fact: "适合局部预处理",
    proof: "演练用包装说明",
  }))
    await fill(k, v);
  await submit();
  await btn("直接创作").waitFor();
  await click("素材中心");
  await click("上传素材");
  await field("media").setInputFiles(".local/sample/4.png");
  await field("sku").selectOption({ index: 1 });
  await submit();
  await wait("4.png");
  await click("商品中心");
  await click("编辑证据");
  await click("更新证据");
  await dialog.waitFor({ state: "hidden" });
  await click("热点中心");
  await click("导入线索");
  await dialog
    .locator("textarea")
    .fill(
      "https://douyin.com/user/shiguangqa\nhttps://xiaohongshu.com/user/profile/sghome",
    );
  await click("预览与去重");
  await click("仅导入有效项");
  await dialog.waitFor({ state: "hidden" });
  await click("运营工作台");
  await click("启动模拟采集");
  await btn("连续制作").waitFor();
  d = await expect((d) => d.topics.length >= 2);
  assert(
    d.watch.length === 2 && d.topics.every((t) => t.auto && t.works.length),
  );
  await p.getByText(/已更新简报 · 可制作/).waitFor({ state: "hidden" });
  await shot("首份简报");
  await click("查看依据");
  await p.keyboard.press("Escape");
  await click("连续制作");
  await click("确认建稿并合成");
  await expect(
    (d) => d.projects.length === 2 && d.projects.every((p) => p.output),
  );
  await p.reload();
  console.log("空白启动、双端采集和合成 PASS");
  async function project(platform) {
    await click("创作中心");
    await p
      .locator("article .line")
      .filter({ hasText: platform })
      .getByRole("button", { name: "打开" })
      .click();
    await wait("查看来源");
  }
  for (const platform of ["抖音", "小红书"]) {
    await project(platform);
    await click("送审");
    await click("锁定并送审");
    if (platform === "抖音") {
      await click("批注退回");
      await fill("note", "第三镜补说明");
      await click("确认退回");
      await wait("V2 · 已退回");
      await p.getByRole("button", { name: /第 3 镜/ }).click();
      await p.getByLabel("镜头字幕").fill("使用前请阅读清洗说明");
      await click("保存修改");
      await click("继续合成");
      await click("送审");
      await fill("response", "已更新");
      await click("锁定并送审");
    }
    await click("审核通过");
    await wait(platform === "抖音" ? "V2 · 已通过" : "V1 · 已通过");
    let [download] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("下载交付包 ZIP").first().click(),
    ]);
    let bytes = fs.readFileSync(await download.path());
    let bundle = unzipSync(bytes);
    fs.mkdirSync(".local/交付样例", { recursive: true, mode: 0o700 });
    fs.writeFileSync(
      ".local/交付样例/1.0-空白团队-" + platform + ".zip",
      bytes,
      { mode: 0o600 },
    );
    assert(bundle[platform === "抖音" ? "video.mp4" : "03.png"]);
  }
  console.log("局部退回、双端审核与导出 PASS");
  await click("系统设置");
  await click("平台授权");
  for (let n = 1; n <= 2; n++) {
    await click("模拟授权");
    await click("确认模拟授权");
    await p.waitForFunction(
      (n) =>
        [...document.querySelectorAll("button")].filter(
          (x) => x.innerText === "重新授权",
        ).length === n,
      n,
    );
  }
  await click("审核与发布");
  await click("发布日历");
  for (let [i, platform] of ["抖音", "小红书"].entries()) {
    await p
      .locator("article section")
      .last()
      .locator(".line")
      .filter({ hasText: platform })
      .getByRole("button", { name: "安排模拟发布" })
      .click();
    await click("创建待确认排期");
    await click("核对排期");
    await click("确认模拟发布");
    await expect((d) => d.publications.length === i + 1);
    await dialog.waitFor({ state: "hidden" });
  }
  await click("运营分析");
  await click("自动回收");
  for (let n = 1; n <= 2; n++) {
    await click("快进 7d");
    await p.waitForFunction(
      (n) => document.body.innerText.split("全部窗口已回收").length === n + 1,
      n,
    );
  }
  d = await expect((d) => d.topics.filter((t) => t.loop).length === 2);
  assert(
    d.publications.every((r) => r.environment === "fixture" && r.diagnosis),
  );
  assert.equal(d.snapshots.length, 6);
  await click("效果总览");
  await btn("查看实验建议").scrollIntoViewIfNeeded();
  await p.locator(".toast").first().waitFor({ state: "hidden" });
  await shot("七日复盘");
  await click("设置观察周期");
  await fill("start", "2026-10-05");
  await click("保存起点");
  await p.locator("summary").filter({ hasText: "六周观察" }).click();
  await wait(/等待完整活跃周/);
  await click("跨品牌周报");
  await wait(/每个活跃品牌平均达标/);
  await p.keyboard.press("Escape");
  await click("查看实验建议");
  await click("连续制作");
  await click("确认建稿并合成");
  d = await expect((d) => d.projects.length > 2);
  assert(
    d.projects.some((p) => d.topics.find((t) => t.id === p.topic)?.parent),
  );
  let variant = d.projects.find((x) => x.control?.variable);
  assert(variant);
  assert.equal(variant.account, variant.control.account);
  let reference = d.versions.find(
    (x) => x.id === variant.control.version,
  ).draft;
  assert.equal(variant.sku, reference.sku);
  assert.deepEqual(
    variant.parts.map((s) => s.ms),
    reference.parts.map((s) => s.ms),
  );
  assert.equal(
    variant.parts.filter(
      (x, i) => JSON.stringify(x) !== JSON.stringify(reference.parts[i]),
    ).length,
    1,
  );
  let root = await p.locator(".org").textContent();
  await click("切换工作空间品牌");
  await click("新建品牌");
  await fill("name", "清禾二店");
  await click("确认创建品牌");
  await dialog.waitFor({ state: "hidden" });
  await click("切换工作空间品牌");
  await click("切换品牌");
  await p.locator(".org").filter({ hasText: "清禾二店" }).waitFor();
  let child = await p.evaluate(
    async () =>
      await (
        await fetch("/api/state?brand=" + sessionStorage.getItem("sg-brand"))
      ).json(),
  );
  assert.equal(
    child.skus.length + child.projects.length + child.accounts.length,
    0,
  );
  assert.equal(child.feeds.length, 3);
  await click("切换工作空间品牌");
  await click("切换品牌");
  await p.locator(".org").filter({ hasText: root }).waitFor();
  assert.deepEqual(errors, []);
  console.log("双端模拟排期、六份快照、复盘再制作 PASS");
} catch (e) {
  console.error(
    errors,
    (await p.locator("body").innerText())
      .replace(/[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}/gi, "[编号]")
      .slice(-700),
  );
  throw e;
} finally {
  await browser.close();
  worker.kill();
  await stop();
  await pool.end();
}
