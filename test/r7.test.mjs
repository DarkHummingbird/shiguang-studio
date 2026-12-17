import test from "node:test";
import assert from "node:assert/strict";
import { client, start, team, seed, brief } from "./helpers.mjs";
import { authorize, cnTime } from "./channel-helper.mjs";
import { work } from "../workers/queue.mjs";
import { pool, update } from "../api/db.mjs";
import { tickPublishing } from "../api/publishing.mjs";
import fs from "node:fs";
test("P2-01 关键帧、镜头复用、三账号独立执行和单项补发", async (t) => {
  let k = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(k.林晓),
    accounts = ["A0", "A1", "A2"];
  let { ids } = await c.cmd("adopt", { ...brief, accounts });
  let id = ids[0],
    project = async () => (await c.state()).projects.find((p) => p.id === id),
    p = await project();
  const tracks = {
    gain: 90,
    mix: 10,
    music: "",
    offset: 200,
    cover: 1000,
    keys: p.parts.map((s) => ({
      id: s.id,
      start: 100,
      end: 104,
      trim: 0,
      fade: true,
    })),
  };
  await c.cmd("timeline", { id, rev: 1, tracks });
  let batch = await c.cmd("continueSeries", { ids });
  assert(batch.rows.every((x) => x.job));
  for (let x of ids) await work(team);
  p = await project();
  assert(p.output);
  tracks.keys[0].end = 120;
  let r = await c.cmd("timeline", { id, rev: p.rev, tracks });
  let job = await c.cmd("render", { id, rev: r.rev });
  await work(team);
  let j = (await c.state()).jobs.find((x) => x.id === job.id);
  let manifest = JSON.parse(
    fs.readFileSync(
      ".local/files/" + team + "/jobs/" + j.run + "/out/manifest.json",
    ),
  );
  assert.equal(manifest.reused.length, 2);
  for (let x of ids) {
    let current = (await c.state()).projects.find((p) => p.id === x);
    let a = await c.cmd("submit", { id: x, rev: current.rev });
    await c.cmd("approve", { id: x, rev: a.rev });
    await authorize(c, current.account);
  }
  let when = cnTime(Date.now() + 3600000);
  let rows = (await c.state()).projects.map((p) => ({
    id: p.id,
    release: p.release,
    when,
  }));
  let m = await c.cmd("matrix", { rows, owner: "U0" });
  await c.cmd("approveMatrix", m);
  await authorize(c, "A1", "2020-01-01");
  await update(team, (d) => tickPublishing(d, Date.now() + 3700000));
  let before = (await c.state()).publications;
  assert.equal(before.length, 2);
  let row = rows.find((x) => x.id === ids[1]);
  let repair = {
    id: m.id,
    release: row.release,
    project: row.id,
    when: "立即",
  };
  await authorize(c, "A1");
  await c.cmd("repairSlot", repair);
  await c.cmd("repairSlot", repair, 422);
  let after = (await c.state()).publications;
  assert.equal(after.length, 3);
  assert.deepEqual(after.slice(0, 2), before);
});
