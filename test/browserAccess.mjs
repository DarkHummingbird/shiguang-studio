import { exercise } from "./ui-helper.mjs";
import { team } from "./helpers.mjs";
import { prepare } from "./channel-helper.mjs";
import { pool } from "../api/db.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
try {
  await exercise(async ({ a, p, click, wait, field }) => {
    let keys = JSON.parse(readFileSync(".local/" + team + ".json"))[team];
    await prepare(a);
    for (let name of ["韩宁", "周然", "陈珂", "许晴"]) {
      await click("切换身份");
      await field("key").fill(keys[name]);
      await click("进入拾光");
      await wait("你好，" + name);
      let count = 0;
      for (let i = 0; i < 10; i++) {
        await p.locator(".nav").nth(i).click();
        let tabs = p.locator(i ? ".tabs button" : "article>.bar .seg button");
        await tabs.first().waitFor();
        for (let j = 0; j < (await tabs.count()); j++) {
          await tabs.nth(j).click();
          await p.waitForFunction(
            ([i, j]) =>
              location.hash ===
                "#" + i + "/" + (i === 9 && j >= 1 ? j + 1 : j) + "/" &&
              document.querySelector(".tabs .active,.seg .on")?.innerText ===
                document.querySelectorAll(
                  i ? ".tabs button" : "article>.bar .seg button",
                )[j]?.innerText,
            [i, j],
          );
          assert(
            !(await p
              .getByRole("button", { name: "添加成员", exact: true })
              .count()),
          );
          assert(
            !(await p
              .getByRole("button", { name: "审计日志", exact: true })
              .count()),
          );
          if (name !== "韩宁")
            assert(!(await p.getByRole("link", { name: "导出报表" }).count()));
          count++;
        }
      }
      assert.equal(count, 55);
      console.log("Chrome 角色", name, count);
    }
  });
} finally {
  await pool.end();
}
