import { exercise } from "./ui-helper.mjs";
import { work } from "../workers/queue.mjs";
import { team, brief } from "./helpers.mjs";
import { pool } from "../api/db.mjs";
import assert from "node:assert/strict";
import fs from "node:fs";
try {
  await exercise(async ({ a, p, click, field, wait, shot }) => {
    p.setDefaultTimeout(9000);
    let drawer = p.getByRole("dialog"),
      done = () => drawer.waitFor({ state: "hidden" }),
      fill = async (fields) => {
        for (let [key, val] of Object.entries(fields))
          await field(key).fill(val);
      },
      brand = "品牌管理";
    let root = await p.locator(".org").textContent();
    assert.equal(await p.locator("button.org").count(), 0);
    await click("系统设置");
    await click("添加品牌");
    await fill({ name: "初夏日用" });
    await click("确认添加品牌");
    await wait("管理成员");
    await drawer.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await shot("高级-多品牌");
    await click("切换品牌");
    await p.locator(".org").filter({ hasText: "初夏日用" }).waitFor();
    await click(brand);
    await click("切换品牌");
    await p.locator(".org").filter({ hasText: root }).waitFor();
    await click("系统设置");
    await click("品牌成员管理");
    await p.getByLabel("偏好层级").selectOption("商品");
    await p.getByLabel("偏好对象").selectOption("G1");
    await fill({ opening: "从细节开始", tone: "简明亲切", y: "65" });
    await click("保存层级偏好");
    await wait("已保存");
    let {
      ids: [id],
    } = await a.cmd("adopt", brief);
    let project = async () =>
      (await a.state()).projects.find((x) => x.id === id);
    assert.equal((await project()).tone, "简明亲切");
    await p.reload();
    await click("创作中心");
    await click("打开");
    await p.locator("summary").filter({ hasText: "创作偏好" }).click();
    await click("调整本次偏好");
    await drawer.locator('[name="ending"]').fill("按需挑选");
    await click("预览继承结果");
    await wait("开场文案 · 商品");
    await drawer.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await shot("高级-偏好");
    await click("确认应用偏好");
    await done();
    assert.equal((await project()).profile.values.ending, "按需挑选");
    await p.locator("summary").filter({ hasText: "创作助手" }).click();
    await click("获取两种建议");
    await wait(/创作助手 · 1 次建议/);
    await click("获取两种建议");
    await wait(/创作助手 · 2 次建议/);
    await p.locator(".toast").first().waitFor({ state: "hidden" });
    await p.getByText("选用方案 2", { exact: true }).scrollIntoViewIfNeeded();
    await shot("1.0-助手");
    await click("选用方案 2");
    await click("应用到当前片段");
    await done();
    assert((await a.state()).dialogues.some((x) => x.applied));
    await click("创作中心");
    await click("多轨剪辑");
    await click("生成逐词字幕");
    await click("按配音波形校时");
    await p.locator(".wave1").waitFor();
    await click("音画预演");
    await wait("暂停预演");
    await p.waitForTimeout(410);
    await click("暂停预演");
    await p.getByLabel("播放头", { exact: true }).fill("0");
    await p.getByLabel("字幕词", { exact: true }).fill("浅色衣物");
    await click("＋图片层");
    await click("＋文字层");
    await p.getByLabel("图层文字").fill("使用示例");
    await click("撤销");
    await click("重做");
    await p.getByLabel("播放头", { exact: true }).fill("1000");
    await click("在播放头切开");
    assert.equal(await p.locator(".lane .文字").count(), 2);
    await click("撤销");
    await p.reload();
    await click("恢复时间线副本");
    assert.equal(await p.locator(".lane .文字").count(), 1);
    await p.locator(".sgframe").scrollIntoViewIfNeeded();
    await shot("高级-自由时间线");
    let render = p.waitForResponse(
      (r) =>
        r.url().includes("/api/command") &&
        r.request().postDataJSON()?.action === "render",
    );
    await click("保存并渲染");
    assert.equal((await render).status(), 200);
    assert.equal((await a.state()).id, team);
    assert((await a.state()).jobs.some((j) => j.status === "排队"));
    await work(team);
    let draft = await project();
    assert.equal(draft.tracks.words[0].text, "浅色衣物");
    assert.equal(draft.tracks.layers.length, 2);
    assert(
      draft.output,
      JSON.stringify((await a.state()).jobs.map((j) => [j.status, j.error])),
    );
    await click("刷新成品");
    let player = p.locator('video[src*="/api/output/"]').first();
    await player.waitFor();
    await player.evaluate(async (v) => {
      v.muted = true;
      await v.play();
    });
    await p.waitForFunction(
      () =>
        document.querySelector('video[src*="/api/output/"]').currentTime > 0.3,
    );
    await player.evaluate((v) => v.pause());
    fs.mkdirSync(".local/交付样例", { recursive: true });
    fs.writeFileSync(
      ".local/交付样例/逐词多层样片.mp4",
      Buffer.from(await a("output/" + draft.output + "/video.mp4")),
    );
    await a.cmd("submit", { id, rev: draft.rev });
    await a.cmd("approve", { id, rev: draft.rev + 1 });
    let approved = await project();
    await a.cmd("publish", {
      id,
      rev: approved.rev,
      release: approved.release,
      time: new Date(Date.now() - 3600000).toISOString(),
      external: "ADV-QA",
    });
    await p.reload();
    await click("运营分析");
    await click("定义指标");
    await fill({ name: "分摊净成交" });
    await click("保存指标版本");
    await done();
    await click("登记订单");
    await click("增加拆分行");
    await fill({
      number: "QA-101",
      total: "10",
      refund: "1.5",
      amount0: "6",
      back0: "1",
      amount1: "4",
      back1: "0.5",
    });
    await field("sku0").selectOption("G1-S1");
    await field("sku1").selectOption("G1-S2");
    await click("核对并登记");
    await wait(/合计结果 850 分（¥8.50）/);
    await p.getByLabel("指标分组").selectOption("publication");
    await click("查看归因");
    await drawer.getByText(/QA-101 · A 500/).waitFor();
    await drawer.getByText(/QA-101 · A 350/).waitFor();
    assert.equal(await drawer.getByText(/QA-101/).count(), 2);
    await drawer.evaluate((el) =>
      Promise.all(el.getAnimations().map((a) => a.finished)),
    );
    await shot("高级-经营归因");
    await click("定位项目");
    await wait("送审版本");
    assert.equal(new URL(p.url()).hash, "#4/0/" + id);
    console.log("Chrome 高级功能 PASS");
  });
} finally {
  await pool.end();
}
