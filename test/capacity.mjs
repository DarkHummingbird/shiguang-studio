import { chromium } from "playwright";
import { team, base, client, seed, start, brief } from "./helpers.mjs";
import { pool, update, uid, hash } from "../api/db.mjs";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
let k = seed(),
  keys = Array.from({ length: 10 }, () => uid());
await update(team, async (d, c) => {
  for (let [i, key] of keys.entries())
    await c.query(
      "insert into members(team,id,name,role,secret) values($1,$2,$3,$4,$5)",
      [team, "V" + i, "压测" + i, "运营", hash(key)],
    );
  while (d.watch.length < 100)
    d.watch.push({
      ...d.watch[0],
      name: "账号" + d.watch.length,
      id: "C" + d.watch.length,
    });
  for (let a of d.watch) a.on = true;
  while (d.works.length < 10000) {
    let i = d.works.length,
      w = d.works[i % 300],
      id = "W" + (i + 1);
    d.works.push({
      ...w,
      id,
      title: "样例" + i + w.title,
      author: d.watch[i % 100].name,
    });
    d.sources.push({ id: uid(), work: id, kind: "榜单", time: w.time });
  }
  while (d.assets.length < 2000) {
    let i = d.assets.length;
    d.assets.push({ ...d.assets[i % 12], id: uid(), name: "素材 " + i });
  }
});
let stop = await start(),
  browser = await chromium.launch({ channel: "chrome" });
try {
  let admin = await client(k.林晓),
    ids = [];
  for (let i = 0; i < 5; i++)
    ids.push(
      ...(
        await admin.cmd("adopt", {
          ...brief,
          variant: "压测" + i,
          accounts: ["A0", "A1", "A2", "A3"],
        })
      ).ids,
    );
  let pages = await Promise.all(
    keys.map(async (key) => {
      let p = await browser.newPage({ viewport: { width: 1280, height: 850 } });
      p.on("pageerror", (e) =>
        console.error("页面异常", e.message.slice(0, 200)),
      );
      p.on("response", (r) => {
        if (r.status() >= 400 && r.status() !== 401)
          console.error("请求异常", new URL(r.url()).pathname, r.status());
      });
      await p.goto(base);
      await p.evaluate(async (key) => {
        let r = await fetch("/api/login", {
          method: "POST",
          headers: { "X-Studio": "1", "content-type": "application/json" },
          body: JSON.stringify({ key }),
        });
        if (!r.ok) throw Error("登录失败");
      }, key);
      return p;
    }),
  );
  let results = {};
  for (let [tab, label] of [
    ["1/0", "热门视频"],
    ["2/0", "发现账号"],
    ["4/0", "创作项目"],
    ["8/0", "素材库"],
  ]) {
    let samples = [];
    for (let i = 0; i < 3; i++) {
      await Promise.all(
        pages.map(async (p) => {
          await p.goto("about:blank");
          let t = performance.now();
          await p.goto(base + "/#" + tab + "/");
          await p
            .locator("article .tabs .active")
            .getByText(label, { exact: true })
            .or(p.locator("article .tabs .active", { hasText: label }))
            .first()
            .waitFor()
            .catch(async (e) => {
              console.error(
                "未加载视图",
                tab,
                await p
                  .locator("body")
                  .innerText()
                  .then((s) => s.slice(0, 140)),
              );
              throw e;
            });
          await p.evaluate(
            () =>
              new Promise((r) =>
                requestAnimationFrame(() => requestAnimationFrame(() => r(0))),
              ),
          );
          samples.push(Math.round(performance.now() - t));
        }),
      );
    }
    results[label] = samples.sort((a, b) => a - b);
    console.log(label, "P95", samples[28]);
  }
  let clients = await Promise.all(keys.map((k) => client(k))),
    times = [];
  for (let batch of [0, 1])
    await Promise.all(
      clients.map(async (c, i) => {
        let t = performance.now(),
          r = await c.cmd("render", { id: ids[batch * 10 + i], rev: 1 });
        assert(r.id);
        times.push(Math.round(performance.now() - t));
      }),
    );
  results["任务提交"] = times.sort((a, b) => a - b);
  console.log("提交 P95", times[18]);
  writeFileSync(
    "docs/容量实测.json",
    JSON.stringify(
      {
        environment:
          "本机模拟数据，10 个独立运营身份，100 关注、10000 作品、2000 素材引用，冷导航至首屏绘制两帧，毫秒",
        results,
      },
      null,
      2,
    ) + "\n",
  );
  assert(
    Object.entries(results).every(
      ([k, x]) =>
        x[Math.ceil(x.length * 0.95) - 1] <= (k === "任务提交" ? 3000 : 2000),
    ),
  );
} finally {
  await browser.close();
  await stop();
  await pool.end();
}
