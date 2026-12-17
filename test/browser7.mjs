import { exercise } from "./ui-helper.mjs";
import { prepare, authorize } from "./channel-helper.mjs";
import { pool } from "../api/db.mjs";
import assert from "node:assert/strict";
try {
  await exercise(async ({ a, p, click, wait, shot, field }) => {
    await prepare(a);
    await authorize(a, "A0");
    await p.reload();
    await click("创作中心");
    await click("批量变体");
    await click("生成独立变体");
    await wait("确认选版并合成 2 项");
    await click("多轨剪辑");
    let draft = (await a.state()).projects.find(
      (p) => p.variant === "细节对比",
    );
    assert.equal(draft.status, "制作中");
    let current = p.getByRole("combobox", { name: "当前工程" });
    await current.selectOption(draft.id);
    assert.equal(await current.inputValue(), draft.id);
    await field("end").fill("125");
    await shot("R7-多轨剪辑");
    await click("保存并渲染");
    await p.waitForFunction(async () =>
      (await (await fetch("/api/state")).json()).jobs.some(
        (j) => j.status === "排队",
      ),
    );
    await click("审核与发布");
    await click("账号矩阵");
    await wait("锁定批次");
    await p.locator("article input[type=checkbox]").nth(1).waitFor();
    for (let x of await p.locator("article input[type=checkbox]").all())
      await x.check();
    await click("锁定批次");
    await click("批准本批模拟发布");
    await wait("单独补发");
    await shot("R7-部分成功");
    await authorize(a, "A1");
    await click("单独补发");
    await click("确认模拟补发");
    await p.waitForFunction(
      () => document.body.innerText.split("· 已发布").length >= 3,
    );
    assert.equal((await a.state()).publications.length, 2);
  });
  console.log("Chrome R7 PASS");
} finally {
  await pool.end();
}
