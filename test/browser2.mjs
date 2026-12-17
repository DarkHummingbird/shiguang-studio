import fs from "node:fs";
import { seed, start, base, client } from "./helpers.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
let keys = seed(),
  stop = await start(),
  browser = await chromium.launch({ channel: "chrome" });
try {
  let p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
    errors = [];
  p.on("pageerror", (e) => {
    console.log(e.message);
    errors.push(e.message);
  });
  p.setDefaultTimeout(5000);
  let click = (n) =>
    p.getByRole("button", { name: n, exact: true }).first().click();
  let a = await client(keys.林晓);
  await a("upload?name=clip", fs.readFileSync(".local/sample/1/out/video.mp4"));
  await p.goto(base);
  await p.locator("[name=key]").fill(keys.林晓);
  await click("进入拾光");
  await click("导入线索");
  await p
    .locator("textarea")
    .fill(
      "咖啡 https://www.douyin.com/video/W1\n错误行\nhttps://www.douyin.com/user/test",
    );
  await click("预览与去重");
  await p.getByText(/新增 1 · 合并 1 · 错误 1/).waitFor();
  await click("仅导入有效项");
  await click("热点中心");
  await click("收藏");
  await click("我的收藏");
  await click("查看详情");
  await p.getByRole("dialog").getByText("3.6 倍", { exact: true }).waitFor();
  let settled = () =>
    p
      .locator("dialog")
      .evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await settled();
  await p.screenshot({ path: "docs/R2-source.png" });
  await click("提取时间码和画面色彩");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await click("查看详情");
  await click("定位片段");
  await click("标注当前画面");
  await p.locator("dialog [name=text]").fill("首镜白衬衫与咖啡");
  await click("保存时间标记");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await click("查看详情");
  await p
    .getByText(/首镜白衬衫与咖啡/)
    .first()
    .waitFor();
  await settled();
  await p
    .getByText(/首镜白衬衫与咖啡/)
    .first()
    .scrollIntoViewIfNeeded();
  await p.screenshot({ path: "docs/1.0-参考片段.png" });
  await click("采用并分派");
  await p.getByLabel("小红书 · 日常研究所").check();
  await click("确认并建稿");
  await p.getByText(/小红书 · V1/).waitFor();
  await click("系统设置");
  await click("数据接入");
  for (let i = 1; i <= 3; i++) {
    await click("模拟失败");
    await p
      .getByText(new RegExp("失败 " + i + " 次"))
      .first()
      .waitFor();
  }
  await click("恢复补采");
  await p
    .getByText(/新增 1 · 失败/)
    .first()
    .waitFor();
  assert.deepEqual(errors, []);
  console.log("Chrome R2 PASS");
} finally {
  await browser.close();
  await stop();
}
