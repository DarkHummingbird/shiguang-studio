import assert from "node:assert/strict";
import { exercise } from "./ui-helper.mjs";
import { pool } from "../api/db.mjs";
import { brief, team } from "./helpers.mjs";
import { snapshot } from "../scripts/backup.mjs";
import { writeFileSync } from "node:fs";
try {
  await exercise(async ({ p, a, shot, click, wait, field }) => {
    let views = [],
      seen = new Set();
    p.on("request", (r) => {
      if (!r.url().startsWith("http://127.0.0.1:"))
        seen.add(r.url().split(":")[0]);
    });
    for (let i = 0; i < 10; i++) {
      let nav = p.locator(".nav").nth(i),
        name = await nav.innerText();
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
        await p.waitForTimeout(55);
        let result = await p.evaluate(() => ({
          width: document.body.scrollWidth,
          content:
            document.querySelector("article")?.lastElementChild?.innerText
              .length || 0,
        }));
        assert(
          result.content > 0 && result.width <= 1440,
          name + n + JSON.stringify(result),
        );
        views.push(name + " / " + n);
      }
    }
    console.log("Chrome 全站", views.length);
    assert.equal(views.length, 56);
    await click("热点中心");
    await click("查看详情");
    await click("按结构改编");
    await field("title").fill("仅借鉴提问结构");
    await click("保存选题");
    await wait("仅借鉴提问结构");
    let topic = (await a.state()).topics.find(
      (t) => t.title === "仅借鉴提问结构",
    );
    assert(topic.works.length === 1);
    let {
      ids: [id],
    } = await a.cmd("adopt", { ...brief, topic: topic.id });
    await p.reload();
    await click("创作中心");
    await click("打开");
    let title = p.getByLabel("标题", { exact: true }).first();
    await title.waitFor();
    await p.context().setOffline(true);
    await title.fill("断网编辑中的文案");
    await wait("下载草稿副本");
    let project = (await a.state()).projects[0];
    await a.cmd("save", { ...project, title: "其他成员保存的新版本" });
    await p.context().setOffline(false);
    await click("保存修改");
    await wait(/草稿已更新/);
    assert.equal((await a.state()).projects[0].title, "其他成员保存的新版本");
    await p.reload();
    await wait("恢复未保存副本");
    await shot("R9-断网冲突");
    let search = p.locator(".quick");
    await search.focus();
    await p.keyboard.press("Enter");
    await p.getByRole("dialog").waitFor();
    await p.keyboard.press("Escape");
    await p.getByRole("dialog").waitFor({ state: "hidden" });
    assert(await search.evaluate((el) => document.activeElement === el));
    await snapshot(team);
    await p.reload();
    await click("系统设置");
    await click("运行检查");
    for (let stage of ["内部演练", "单品牌模拟", "双品牌模拟", "暂停"]) {
      await click(stage === "暂停" ? "暂停自动执行" : "进入" + stage);
      await field("reason").fill("回归检查");
      await click("确认" + stage);
      await wait(stage + " · 回归检查");
    }
    await shot("R9-运行检查");
    await p.setViewportSize({ width: 390, height: 844 });
    await click("菜单");
    await click("运营工作台");
    await click("消息中心");
    await p.waitForSelector("article section h3");
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390));
    await shot("R9-移动消息");
    assert.equal(seen.size, 0);
    writeFileSync(
      "docs/视图验收.md",
      "# Chrome 视图清单\n\n本次增加团队场景，原导航层级保持不变。点击今日简报四项数字后依次核对全部平台、竞品动态、完整待判断列表与未结制作任务。检查[指定审核](团队-指定审核.png)、[协作消息](团队-协作消息.png)、[移动核准](团队-移动核准.png)及[验收过程](公开说明.md)。\n\n本地样例负责人，1440 × 960，逐个点击并校验路由、激活标签、内容和页面宽度。业务操作覆盖另见测试报告。\n\n" +
        views.map((v) => "- " + v).join("\n") +
        "\n",
    );
  });
  console.log("Chrome R9 PASS");
} finally {
  await pool.end();
}
