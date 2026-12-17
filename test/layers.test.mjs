import test from "node:test";
import assert from "node:assert/strict";
import { client, seed, start, team, brief } from "./helpers.mjs";
import { work } from "../workers/queue.mjs";
import { pool } from "../api/db.mjs";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
test("多层图文音视频、逐词字幕、复核与撤权", async (t) => {
  let keys = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(keys.林晓);
  let {
    ids: [id],
  } = await c.cmd("adopt", brief);
  let state = async () => (await c.state()).projects.find((p) => p.id === id);
  let p = await state();
  let audio = await c(
      "upload?name=旁白",
      fs.readFileSync("fixtures/voice.m4a"),
    ),
    video = await c(
      "upload?name=视频",
      fs.readFileSync(".local/sample/1/out/video.mp4"),
    );
  let layers = ["图片", "文字", "音频", "视频"].map((type, i) => ({
    id: "x" + i,
    type,
    asset: [p.parts[0].asset, "", audio.id, video.id][i],
    start: i * 200,
    end: i * 200 + 1000,
    text: type === "文字" ? "图层" : "",
    trim: 0,
    x: 10,
    y: i * 20,
    toX: 40,
    toY: i * 20,
    width: 30,
    opacity: 90,
    gain: 70,
    mute: false,
  }));
  let words = ["本地", "实测", "逐词"].map((text, i) => ({
    id: "s" + i,
    start: i * 800,
    end: i * 800 + 640,
    text,
  }));
  let tracks = {
    gain: 70,
    mix: 30,
    music: audio.id,
    cover: 400,
    offset: 0,
    keys: p.parts.map((s) => ({
      id: s.id,
      start: 100,
      end: 110,
      trim: 0,
      fade: false,
    })),
    layers,
    words,
  };
  let send = (tracks, code = 200) =>
    c.cmd("timeline", { id, rev: p.rev, tracks }, code);
  await send({ ...tracks, words: [...words].reverse() }, 422);
  await send({ ...tracks, layers: [{ ...layers[0], end: 20000 }] }, 422);
  let invalid = await send({
    ...tracks,
    words: words.map((w, i) => ({ ...w, text: ["包", "治", "示例"][i] })),
  });
  await c.cmd("render", { id, rev: invalid.rev }, 422);
  p = await state();
  let r = await send(tracks);
  await c.cmd("render", { id, rev: r.rev });
  await work(team);
  p = await state();
  assert(p.output, JSON.stringify((await c.state()).jobs.map((j) => j.error)));
  let j = (await c.state()).jobs.find((x) => x.id === p.output);
  let out = ".local/files/" + team + "/jobs/" + j.run + "/out/";
  assert.equal(
    JSON.parse(fs.readFileSync(out + "probe.json")).streams[0].nb_frames,
    "225",
  );
  assert.deepEqual(JSON.parse(fs.readFileSync(out + "words.json")), words);
  let srt = execFileSync("ffmpeg", [
    "-v",
    "error",
    "-i",
    out + "video.mp4",
    "-map",
    "0:s",
    "-f",
    "srt",
    "-",
  ]).toString();
  assert.match(srt, /00:00:00,800 --> 00:00:01,440\n实测/);
  await c.cmd("save", {
    ...p,
    parts: p.parts.map((s, i) => (i ? s : { ...s, text: "上游改动" })),
  });
  p = await state();
  assert(p.tracks.stale);
  await c.cmd("render", { id, rev: p.rev }, 422);
  await send(tracks);
  await c.cmd("rights", { id: video.id });
  assert((await state()).recheck);
});
