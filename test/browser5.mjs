import { exercise } from "./ui-helper.mjs";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import fs from "node:fs";
await exercise(async ({ click, wait, p, field, shot }) => {
  await click("热点中心");
  await click("行业趋势");
  await wait(/次提及/);
  await click("竞品中心");
  await click("多账号对比");
  await wait("小红书 · 1 个账号");
  await wait("抖音 · 1 个账号");
  await shot("R5-分组比较");
  await click("情报问数");
  await click("查询样本");
  await click("开启监控");
  await click("查询与监控");
  await wait(/监控中/);
  await click("运营工作台");
  await click("采用建稿");
  await field("mode").selectOption("剧情带货");
  await click("确认并建稿");
  await click("打开");
  await wait("剧情带货 · 首稿");
  await click("另建变体");
  await click("生成独立草稿");
  await wait("剧情带货 · 角度 B");
  await click("内容策划");
  await click("内容日历");
  await wait("团队交付日历");
  await click("创作中心");
  await click("批量套版");
  await click("新建套版");
  await field("G1-S1").check();
  await field("G1-S2").check();
  await click("生成待审图片");
  await p.waitForFunction(
    () =>
      document.querySelectorAll('img[src*="/api/sheet/"]').length === 2 &&
      Array.from(document.querySelectorAll("img")).every(
        (i) => i.naturalWidth > 0,
      ),
  );
  await click("核对通过");
  await wait("导出通过项");
  await shot("R5-逐款审核");
  let [download] = await Promise.all([
    p.waitForEvent("download"),
    p.getByText("导出通过项").click(),
  ]);
  let buf = fs.readFileSync(await download.path());
  assert.equal(Object.keys(unzipSync(buf)).length, 2);
  fs.mkdirSync(".local/交付样例", { recursive: true });
  fs.writeFileSync(".local/交付样例/R5-通过的商品图.zip", buf);
  await click("调整图层");
  await p.getByLabel("商品宽度").fill("65");
  await p.waitForFunction(
    () =>
      document.querySelector("dialog img")?.src.includes("65") &&
      document.querySelector("dialog img").naturalWidth === 900,
  );
  await shot("1.0-商品图层");
  await click("另存待审版本");
  await p.locator("dialog").waitFor({ state: "hidden" });
  await p.waitForFunction(
    () =>
      document.querySelectorAll('img[src*="/api/sheet/"]').length === 3 &&
      Array.from(document.querySelectorAll('img[src*="/api/sheet/"]')).every(
        (i) => i.naturalWidth === 900,
      ),
  );
  await click("素材中心");
  await click("相似检索");
  await click("检索相似素材");
  await wait(/分$/);
});
console.log("Chrome R5 PASS");
