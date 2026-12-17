import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.PAGES_URL || "http://127.0.0.1:49328/";
const b = await chromium.launch({ channel: "chrome" });
const p = await b.newPage({ viewport: { width: 1440, height: 960 } });
const c = {
  state: () => p.evaluate(() => globalThis.__sgPreview.request("state")),
};
const errors = [];
p.on("pageerror", (e) => {
  errors.push(e.message);
  console.error(e.stack);
});
p.on("console", (m) => {
  if (m.type() === "error") {
    errors.push(m.text());
    console.log(m.text());
  }
});
p.on("request", (r) => {
  if (r.url().startsWith("http") && !r.url().startsWith(base))
    errors.push("unexpected request " + r.url().split("?")[0]);
});
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + " " + r.url());
});
p.setDefaultTimeout(10000);
let btn = (n) => p.getByRole("button", { name: n, exact: true }).first(),
  click = (n) => btn(n).click(),
  field = (n) => p.locator('[name="' + n + '"]').first(),
  wait = (n) => p.getByText(n).first().waitFor(),
  shot = async (n) => console.log("Pages", n);
try {
  await p.goto(base, { timeout: 45000 });
  await wait("你好，林晓");
  const initial = await c.state();
  assert(initial.projects.length > 0 && initial.publications.length > 0);
  assert(
    initial.assets.some((a) => a.type === "video") &&
      initial.assets.some((a) => a.type === "audio"),
  );
  if (!process.env.NAV_ONLY) {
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
    assert.equal((await c.state()).projects.length, initial.projects.length);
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
    assert.equal(
      d.jobs.filter((x) => x.status === "完成").length,
      initial.jobs.length + 2,
    );
    assert.equal(d.publications.length, initial.publications.length);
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
    await wait("查看全部记录");
    await wait("sg-ops-qa-1");
    assert.equal(await p.getByText(/example-[12]/).count(), 0);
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
    assert.equal(
      (await c.state()).projects.length,
      initial.projects.length + 2,
    );

    console.log("Pages 业务流程 PASS");
  }
  if (!process.env.FLOW_ONLY) {
    for (let width of [1440, 728, 390]) {
      await p.setViewportSize({ width, height: width === 728 ? 732 : 910 });
      const views = [];
      for (let i = 0; i < 10; i++) {
        if (width < 941) await click("菜单");
        let nav = p.locator(".nav").nth(i),
          name = await nav.getAttribute("aria-label");
        await nav.click();
        await p.waitForFunction((i) => location.hash === "#" + i + "/0/", i);
        await p.waitForFunction(
          (name) => document.querySelector("header b")?.innerText === name,
          name,
        );
        let tabs = p.locator(
          i === 0 ? "article>.bar .seg button" : ".tabs button",
        );
        let names = await tabs.allTextContents();
        for (let [j, n] of names.entries()) {
          await tabs.nth(j).click();
          await p.waitForFunction(
            ([i, j]) =>
              location.hash === "#" + i + "/" + j + "/" &&
              document.querySelector(".tabs .active,.seg .on")?.innerText ===
                document.querySelectorAll(
                  i ? ".tabs button" : "article>.bar .seg button",
                )[j]?.innerText,
            [i, j],
          );
          await p.waitForTimeout(60);
          let result = await p.evaluate(() => ({
            width: document.body.scrollWidth,
            content:
              document.querySelector("article")?.lastElementChild?.innerText
                .length || 0,
          }));
          assert(
            result.content > 0 && result.width <= width,
            name + n + JSON.stringify(result),
          );
          views.push(name + " / " + n);
        }
      }
      console.log("Pages 全站", width, views.length);
      assert.equal(views.length, 56);
    }
    await click("菜单");
    await click("切换身份");
    await click("空白团队 · 林晓 / 负责人");
    await wait("你好，林晓");
    assert.equal((await c.state()).products.length, 0);
    await click("菜单");
    await click("切换身份");
    await click("日常研究所 · 韩宁 / 运营");
    await wait("你好，韩宁");
    console.log("Pages 角色与团队 PASS");
  }
  assert.deepEqual(errors, []);
} catch (e) {
  console.log(
    errors,
    p.url(),
    (await p.locator("body").innerText()).slice(-520),
  );
  await p.screenshot({ path: "pages-error.jpg" });
  throw e;
} finally {
  await b.close();
}
