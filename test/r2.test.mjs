import { seed, start, client, brief } from "./helpers.mjs";
import { baseline } from "../api/providers.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
test("R2 P0-01..06,13 · links, evidence, concurrency, recovery", async (t) => {
  let keys = seed(),
    stop = await start();
  t.after(stop);
  let a = await client(keys.林晓),
    b = await client(keys.韩宁),
    c = await client(keys.许文);
  let d = await a.state(),
    w = d.works.find((w) => w.id === "W1");
  assert.equal(d.works.length, 300);
  assert.equal(d.watch.length, 30);
  assert.equal(w.ratio, 3.6);
  assert.equal(baseline({ ...w, history: [0, 0, 0, 0, 0] }).ratio, null);
  let text =
    "https://douyin.com/user/abc\nhttps://douyin.com/video/W1?x=1\n错误\nhttps://douyin.com/video/W1\n参考标题 https://xhslink.com/test";
  let lines = await b.cmd("links", { text, save: true });
  assert.deepEqual(
    lines.items.map((x) => x.state),
    ["新增", "合并", "错误", "合并", "新增"],
  );
  d = await a.state();
  assert.equal(d.sources.filter((x) => x.work === "W1").length, 3);
  assert.equal(d.watch.length, 31);
  let id = lines.items.at(-1).id;
  assert(!d.works.find((x) => x.id === id).analysis);
  let asset = await b(
    "upload?name=clip",
    fs.readFileSync(".local/sample/1/out/video.mp4"),
  );
  await b.cmd("analyse", { id, asset: asset.id });
  assert.equal(
    (await a.state()).works.find((x) => x.id === id).analysis.frames.length,
    3,
  );
  let analysis = (await a.state()).works.find((x) => x.id === id).analysis;
  assert(analysis.duration > 1 && analysis.scenes.length >= 1);
  let note = {
    id,
    asset: asset.id,
    rev: 0,
    at: 0.4,
    text: "展示商品正面",
    kind: "商品露出",
  };
  await b.cmd("annotation", note);
  await b.cmd("annotation", note, 409);
  assert.equal(
    (await a.state()).works.find((x) => x.id === id).analysis.notes[0].at,
    0.4,
  );
  let [x, y] = await Promise.all([
    b.cmd("adopt", brief),
    c.cmd("adopt", { ...brief, title: "改名" }),
  ]);
  assert.deepEqual(x, y);
  let pair = await b.cmd("adopt", { ...brief, accounts: ["A0", "A1"] });
  assert.equal(pair.ids.length, 2);
  await b.cmd("respec", { id: x.ids[0], rev: 1, sku: "G1-S2" });
  await b.cmd("submit", { id: x.ids[0], rev: 2 }, 422);
  d = await a.state();
  assert.equal(d.projects.length, 2);
  assert.equal(d.projects.find((p) => p.account === "A1").rev, 1);
  let feed = d.feeds[0],
    last = feed.last;
  for (let i = 0; i < 3; i++)
    await a.cmd("feed", { id: feed.id, op: "模拟失败" });
  d = await a.state();
  assert(d.feeds.find((f) => f.id === feed.id).paused);
  assert.equal(d.feeds.find((f) => f.id === feed.id).last, last);
  await a.cmd("feed", { id: feed.id, op: "恢复补采" }, 200, "resume");
  await a.cmd("feed", { id: feed.id, op: "恢复补采" }, 200, "resume");
  d = await a.state();
  assert.equal(d.works.length, 302);
  assert.equal(new Set(d.alerts.map((x) => x.work)).size, d.alerts.length);
});
