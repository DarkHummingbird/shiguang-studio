import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.PAGES_URL || "http://127.0.0.1:49328/";
const browser = await chromium.launch({ channel: "chrome" });
const errors = [];
try {
  for (const width of [1440, 728, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 728 ? 732 : 920 },
    });
    page.setDefaultTimeout(12000);
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text());
    });
    const button = (name, scope = page) =>
      scope.getByRole("button", { name, exact: true }).first();
    const click = (name, scope = page) => button(name, scope).click();
    const drawer = page.getByRole("dialog");
    const side = page.locator("aside");
    const menu = async () => {
      if (!(await side.isVisible())) await click("菜单");
    };
    const nav = async (name) => {
      await menu();
      await click(name, side);
    };
    const title = async (name) =>
      page.locator("article h1").filter({ hasText: name }).waitFor();
    const ready = async (brand) => {
      await title("你好，");
      await page
        .locator("article > .bar p")
        .filter({ hasText: brand })
        .waitFor();
    };
    async function checkLayout(name) {
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => null)),
        ),
      );
      assert(
        await page.evaluate(
          () =>
            document.documentElement.scrollWidth <= innerWidth &&
            [...document.querySelectorAll("dialog[open]")].every(
              (x) => x.scrollWidth <= x.clientWidth + 1,
            ),
        ),
      );
      if (process.env.SG_SHOTS)
        await page.screenshot({
          path: process.env.SG_SHOTS + "/" + name + width + ".png",
        });
    }
    async function switchUser(label) {
      await nav("切换身份");
      await click("日常研究所 · " + label);
      await title("你好，" + label.split(" ")[0]);
    }
    await page.goto(base, { timeout: 48000 });
    await ready("日常研究所");
    assert.equal(await side.locator("button.org").count(), 0);
    await nav("系统设置");
    await button("添加品牌").waitFor();
    assert.equal(await page.locator(".brandSettings .line").count(), 4);
    await checkLayout("team");
    await click("添加品牌");
    await drawer.getByLabel("品牌名称").fill("清禾家居");
    await drawer.getByLabel(/韩宁/).check();
    await checkLayout("create");
    await click("确认添加品牌", drawer);
    await drawer.getByText("清禾家居", { exact: true }).waitFor();
    await checkLayout("switch");
    await click("切换品牌", drawer);
    await ready("清禾家居");
    await nav("系统设置");
    await button("添加运营账号").waitFor();
    assert.equal(await page.locator(".brandSettings .line").count(), 0);
    assert.equal(await button("添加品牌").count(), 0);
    for (const platform of ["抖音", "小红书"]) {
      await click("添加运营账号");
      await drawer.locator("[name=platform]").selectOption(platform);
      await drawer.locator("[name=name]").fill("清禾旗舰店");
      await click("添加运营账号", drawer);
      await page
        .getByText(platform + " · 清禾旗舰店", { exact: true })
        .waitFor();
    }
    await click("品牌成员管理");
    await click(
      "调整权限",
      page.locator(".line").filter({ hasText: "抖音 · 清禾旗舰店" }),
    );
    await drawer.getByLabel(/韩宁/).uncheck();
    await click("保存访问范围", drawer);
    await drawer.waitFor({ state: "hidden" });
    await switchUser("韩宁 / 运营");
    await nav("品牌管理");
    await drawer.getByText("清禾家居", { exact: true }).waitFor();
    assert.equal(await button("管理成员", drawer).count(), 0);
    await click("切换品牌", drawer);
    await ready("清禾家居");
    await nav("系统设置");
    await page.getByText("小红书 · 清禾旗舰店", { exact: true }).waitFor();
    assert.equal(await page.locator(".brandSettings .line").count(), 1);
    assert.equal(await button("添加运营账号").count(), 0);
    await checkLayout("member");
    await switchUser("周然 / 制作");
    assert.equal(await side.locator("button.org").count(), 0);
    await nav("系统设置");
    await page
      .getByText(/我能访问的运营账号/)
      .first()
      .waitFor();
    assert.equal(await button("添加品牌").count(), 0);
    await switchUser("林晓 / 负责人");
    await nav("品牌管理");
    await click("管理成员", drawer);
    await drawer.getByLabel(/韩宁/).uncheck();
    await click("保存品牌成员", drawer);
    await drawer.getByText("清禾家居", { exact: true }).waitFor();
    await page.keyboard.press("Escape");
    await switchUser("韩宁 / 运营");
    assert.equal(await side.locator("button.org").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "品牌切换、双平台账号、成员授权、撤回及单品牌入口",
      width,
      "PASS",
    );
    await page.close();
  }
} finally {
  await browser.close();
}
