import { exercise } from "./ui-helper.mjs";
import { pathToFileURL } from "node:url";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
if (!process.env.SHIGUANG_PROTOTYPE) throw new Error("请先通过 SHIGUANG_PROTOTYPE 指定本地原型 HTML 路径");
let out = {};
await exercise(async ({ p }) => {
  let proto = await p
    .context()
    .browser()
    .newPage({ viewport: { width: 1440, height: 960 } });
  await proto.route(/^https?:/, (r) => r.abort());
  await proto.goto(
    pathToFileURL(
      process.env.SHIGUANG_PROTOTYPE,
    ).href,
  );
  for (let [key, page] of [
    ["V2", proto],
    ["应用", p],
  ]) {
    page.setDefaultTimeout(5000);
    out[key] = {};
    for (let i = 0; i < (key === "V2" ? 11 : 10); i++) {
      let nav = page.locator("aside .nav").nth(i),
        name = (await nav.innerText()).split("\n")[0];
      await nav.click();
      await page.waitForTimeout(110);
      let selector = i ? ".tabs button" : "article>.bar .seg button",
        tabs = page.locator(selector),
        n = await tabs.count();
      assert(n > 0, name);
      for (let j = 0; j < n; j++) {
        let tab = tabs.nth(j),
          name2 = await tab.innerText();
        await tab.click();
        await page.waitForTimeout(90);
        let labels = await page.locator("article").evaluate((el) =>
          Array.from(
            new Set(
              [...el.querySelectorAll("button,a")]
                .filter((x) => !x.closest(".tabs") && x.offsetWidth > 0)
                .map((x) => x.innerText.trim().replace(/\s+/g, " "))
                .filter(Boolean),
            ),
          ).slice(0, 45),
        );
        out[key][name + "/" + name2] = labels;
        if (!j && [0, 1, 3, 4, 6].includes(i))
          await page.screenshot({ path: ".local/" + key + i + ".png" });
      }
    }
    assert.equal(Object.keys(out[key]).length, key === "V2" ? 50 : 56);
    console.log(key, Object.keys(out[key]).length);
  }
  writeFileSync(".local/视图盘点.json", JSON.stringify(out, null, 2));
});
