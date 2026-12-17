import { work } from "../workers/queue.mjs";
import { team } from "./helpers.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { exercise } from "./ui-helper.mjs";
import {
  prepare,
  authorize,
  plan,
  confirm,
  cnTime,
} from "./channel-helper.mjs";
import { pool } from "../api/db.mjs";
try {
  await exercise(async ({ p, a, click, field, wait, shot }) => {
    p.setDefaultTimeout(8500);
    let drawer = p.getByRole("dialog");
    let done = () => drawer.waitFor({ state: "hidden" });
    await click("热点中心");
    for (let i = 0; i < 2; i++) {
      await p.getByRole("button", { name: "收藏", exact: true }).nth(i).click();
      await p.locator('button.sel[aria-label="收藏"]').nth(i).waitFor();
    }
    await click("我的收藏");
    await p.getByLabel("选择参考").first().check();
    await p.getByLabel("选择参考").nth(1).check();
    await click("合并为选题");
    await field("title").fill("双来源验收");
    await click("保存合并选题");
    await wait("双来源验收");
    await click("看板");
    let card = p.locator(".board section").filter({ hasText: "双来源验收" });
    await card.getByText("详情").click();
    await wait("原始依据 · 2 份");
    await p.waitForTimeout(450);
    await shot("审查-选题依据");
    await click("采用并分派");
    await field("threshold").fill("4.5");
    await click("确认并建稿");
    await click("打开");
    await click("调整分派与预算");
    await field("budget").fill("1");
    await click("保存项目设置");
    await wait(/预算 ¥1.00/);
    await click("生成候选");
    await click("确认模拟生成");
    await drawer
      .getByRole("alert")
      .filter({ hasText: "预算不足，已拦截任务" })
      .waitFor();
    assert.equal((await a.state()).jobs.length, 0);
    await click("关闭");
    await click("调整分派与预算");
    await field("budget").fill("35.5");
    await click("保存项目设置");
    await wait(/预算 ¥35.50/);
    await click("平分镜头");
    await wait(/4 镜/);
    await click("合并下一镜");
    await click("全篇应用排版");
    await click("保存修改");
    await p
      .getByRole("button", { name: "保存修改" })
      .waitFor({ state: "hidden" });
    let project = (await a.state()).projects.find(
      (x) => x.title === "双来源验收",
    );
    assert.equal(project.budget, 3550);
    assert.equal(project.threshold, 450);
    assert.equal(project.parts.length, 3);
    await click("锁定片段");
    await click("保存修改");
    await p
      .getByRole("button", { name: "保存修改" })
      .waitFor({ state: "hidden" });
    assert(
      await p
        .getByRole("button", { name: "生成候选", exact: true })
        .isDisabled(),
    );
    await p.getByRole("button", { name: /第 2 镜/ }).click();
    await click("生成候选");
    await field("mode").selectOption("超时");
    await click("确认模拟生成");
    await done();
    await work(team);
    await click("创作中心");
    await click("生成队列");
    await click("查询回执");
    await wait(/结算 ¥22.00/);
    assert.equal(
      (await a.state()).ledger.filter((x) => x.type === "结算").length,
      1,
    );
    await click("商品中心");
    await click("批量导入商品");
    let [template] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("下载商品模板").click(),
    ]);
    await drawer
      .locator("input[type=file]")
      .setInputFiles(await template.path());
    await click("预览商品");
    await wait(/新增商品 1/);
    await click("核实证据并导入");
    await wait("商品导入完成");
    await click("关闭");
    await wait(/单条装 · 米白 · 纸盒 · 00123/);
    await click("制作商品图");
    await click("生成待审图片");
    await click("核对通过");
    let [png] = await Promise.all([
      p.waitForEvent("download"),
      p.getByText("下载 PNG", { exact: true }).click(),
    ]);
    let buffer = readFileSync(await png.path());
    assert.equal(buffer.readUInt32BE(16), 900);
    assert.equal(buffer.readUInt32BE(20), 1200);
    console.log("Chrome 预算拦截、超时核对、商品图 PNG PASS");
    await click("素材中心");
    await click("上传素材");
    await field("media").setInputFiles([
      ".local/sample/0.png",
      ".local/sample/1/out/video.mp4",
    ]);
    await field("prefix").fill("参考验收");
    await field("tags").fill("基础,样品");
    await drawer.getByRole("button", { name: "上传素材" }).click();
    await done();
    await p.getByPlaceholder("文件名、分组、标签、SKU").fill("样品");
    await wait("参考验收-1-0.png");
    await wait(/相同文件 2 份/);
    await wait("参考验收-2-video.mp4");
    await click("系统设置");
    await click("添加成员");
    await field("name").fill("本地验收员");
    await click("创建成员");
    await drawer.locator("code").waitFor();
    await click("关闭");
    await wait("本地验收员");
    let [{ id }] = await prepare(a);
    await authorize(a, "A0");
    let r = await plan(a, id);
    await confirm(a, r);
    let pub = (await a.state()).publications.find((x) => x.project === id);
    for (let views of [120, 240])
      await a.cmd("metric", {
        id: pub.id,
        window: "24h",
        views,
        clicks: 12,
        exposure: 120,
        orders: 0,
      });
    let s = await plan(a, id, { when: cnTime(Date.now() + 3600000) });
    await p.reload();
    await click("审核与发布");
    await click("发布日历");
    let src = p.locator(".slotgrid button[draggable=true]");
    if (!(await src.count())) await click("下一周");
    let target = cnTime(s.due + 86400000).slice(0, 10);
    if (!(await p.locator('[data-date="' + target + '"]').count()))
      await click("月视图");
    await src.dragTo(p.locator('[data-date="' + target + '"]'));
    assert((await field("when").inputValue()).startsWith(target));
    await click("保存改期");
    await done();
    await p
      .locator('[data-date="' + target + '"] button[draggable=true]')
      .waitFor();
    assert.equal(
      (await a.state()).schedules.find((x) => x.id === s.id).status,
      "已取消",
    );
    await shot("审查-发布日历");
    await click("运营分析");
    await p.getByLabel("分组依据").selectOption("SKU");
    let row = p.locator(".resulttable tbody tr");
    assert.equal(await row.count(), 1);
    assert.match(await row.innerText(), /240/);
    assert.match(await row.innerText(), /10.00%/);
    await shot("审查-效果分组");
    await row.locator("button").click();
    await drawer.getByText(/人工 r2/).waitFor();
    await drawer.getByText("追溯项目").click();
    await wait(/V1 · 已通过/);
    console.log(
      "Chrome 审查 PASS · 选题合并、双来源、项目设置、分镜、成员、日历拖动、回填修订与追溯",
    );
  });
} finally {
  await pool.end();
}
