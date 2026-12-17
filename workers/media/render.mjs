import { sequence, subtitleText } from "./sequence.mjs";
import sharp from "sharp";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  copyFileSync,
  readdirSync,
} from "node:fs";
import { zipSync } from "fflate";
import { resolve } from "node:path";
import { probe } from "../../api/files.mjs";
import { hash } from "../../api/db.mjs";
const ff = (...a) =>
  execFileSync("ffmpeg", ["-v", "error", "-nostdin", "-y", ...a], {
    timeout: 120000,
  });
const clock = (ms) =>
  new Date(ms).toISOString().slice(11, 23).replace(".", ",");
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
export async function label(s, w, h) {
  let size = Math.round((w * (s.size || 20)) / 320),
    letters = Math.floor((w * 0.82) / size);
  letters =
    Math.ceil(
      Array.from(s.text).length /
        Math.max(1, Math.ceil(Array.from(s.text).length / letters)),
    ) || 1;
  let lines = Array.from(s.text.replace(/\s+/g, " ")).reduce((a, c, i) => {
    if (i % letters === 0) a.push("");
    a[a.length - 1] += c;
    return a;
  }, []);
  let height = lines.length * size * 1.32 + 30;
  if (height > h * 0.8) throw Error("文字过长，请缩小或拆分");
  let y = Math.max(
    10,
    Math.min(h - height - 10, (h * (s.y || 76)) / 100 - height / 2),
  );
  return Buffer.from(
    '<svg xmlns="http://www.w3.org/2000/svg" width="' +
      w +
      '" height="' +
      h +
      '"><rect x="' +
      w * 0.05 +
      '" width="' +
      w * 0.9 +
      '" y="' +
      y +
      '" height="' +
      height +
      '" rx="12" fill="#151c36" opacity=".78"/>' +
      lines
        .map(
          (l, i) =>
            '<text font-family="PingFang SC,Songti SC,sans-serif" font-weight="bold" font-size="' +
            size +
            '" fill="white" x="50%" text-anchor="middle" y="' +
            (y + 13 + size * (1 + i * 1.32)) +
            '">' +
            esc(l) +
            "</text>",
        )
        .join("") +
      "</svg>",
  );
}
export async function render(dir, p, assets, root) {
  mkdirSync(dir, { recursive: true });
  let out = dir + "/out/";
  mkdirSync(out, { recursive: true });
  let list = [],
    ms = 0,
    srt = "",
    video = p.format === "视频",
    files = {},
    w = video ? 540 : 900,
    h = video ? 960 : 1200;
  let asset = (id) => assets.find((a) => a.id === id),
    path = (id) => resolve(root, asset(id).file);
  let tracks = p.tracks;
  const cache = resolve(root, "clips");
  if (video && !p.file) mkdirSync(cache, { recursive: true });
  let reused = [];
  if (p.file) copyFileSync(path(p.file), out + "video.mp4");
  else
    for (let [i, s] of p.parts.entries()) {
      let layer =
          video && tracks?.words?.length
            ? Buffer.from(
                '<svg width="540" height="960" xmlns="http://www.w3.org/2000/svg"/>',
              )
            : await label(s, w, h),
        name = String(i + 1).padStart(2, "0"),
        src = path(s.asset);
      if (!video) {
        await sharp(src)
          .resize(w, h)
          .composite([{ input: layer }])
          .png()
          .toFile(out + name + ".png");
        continue;
      }
      let clip = dir + "/" + name + ".mp4",
        overlay = dir + "/" + name + ".png";
      let k = tracks?.keys.find((x) => x.id === s.id);
      const content = hash(readFileSync(src));
      if (asset(s.asset).sha && content !== asset(s.asset).sha)
        throw Error("源素材已变化");
      const key = hash([
        "clip2",
        content,
        hash(layer),
        s.ms,
        k?.start,
        k?.end,
        k?.trim,
        k?.fade,
      ]);
      let cached = resolve(cache, key + ".mp4");
      if (
        existsSync(cached) &&
        existsSync(cached + ".sha") &&
        hash(readFileSync(cached)) === readFileSync(cached + ".sha", "utf8")
      ) {
        copyFileSync(cached, clip);
        reused.push(s.id);
      } else {
        await sharp(layer).png().toFile(overlay);
        const move =
          k && (k.start !== 100 || k.end !== 100)
            ? ",zoompan=z='" +
              k.start / 100 +
              "+(" +
              (k.end - k.start) / 100 +
              ")*on/" +
              (s.ms / 40 - 1) +
              "':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=540x960:fps=25"
            : "";
        let fade = k?.fade ? ",fade=t=in:d=0.32" : "";
        ff(
          ...(asset(s.asset).type === "image"
            ? ["-loop", "1"]
            : ["-stream_loop", "-1", "-ss", String((k?.trim || 0) / 1000)]),
          "-protocol_whitelist",
          "file",
          "-i",
          src,
          "-i",
          overlay,
          "-filter_complex",
          "[0:v]scale=540:960:force_original_aspect_ratio=increase,crop=540:960,setsar=1,fps=25" +
            move +
            fade +
            "[v];[v][1:v]overlay=0:0",
          "-t",
          String(s.ms / 1000),
          "-an",
          "-c:v",
          "libx264",
          "-pix_fmt",
          "yuv420p",
          "-preset",
          "veryfast",
          clip,
        );
        copyFileSync(clip, cached);
        writeFileSync(cached + ".sha", hash(readFileSync(clip)));
      }
      list.push(resolve(clip));
      srt +=
        i +
        1 +
        "\n" +
        clock(ms) +
        " --> " +
        clock(ms + s.ms) +
        "\n" +
        s.text +
        "\n\n";
      ms += s.ms;
    }
  if (video && !p.file) {
    let temp = dir + "/combined.mp4";
    execFileSync(
      "python3",
      [
        "-B",
        "-c",
        "from concat_media import concat_scenes;from pathlib import Path;import sys;concat_scenes([Path(x) for x in sys.argv[2:]],Path(sys.argv[1]))",
        resolve(temp),
        ...list,
      ],
      { cwd: "workers/media", timeout: 180000 },
    );
    writeFileSync(
      out + "captions.srt",
      tracks?.words?.length ? subtitleText(tracks.words) : srt,
    );
    if (tracks?.words?.length || tracks?.layers?.length)
      await sequence({ dir, temp, out, p, asset, path, ff, label, ms });
    else
      ff(
        "-i",
        temp,
        "-i",
        p.voice ? path(p.voice) : "fixtures/voice.m4a",
        "-i",
        out + "captions.srt",
        ...(tracks
          ? [
              ...(tracks.music
                ? ["-stream_loop", "-1", "-i", path(tracks.music)]
                : []),
              "-filter_complex",
              "[1:a]volume=" +
                tracks.gain / 100 +
                "," +
                (tracks.offset < 0
                  ? "atrim=start=" +
                    -tracks.offset / 1000 +
                    ",asetpts=PTS-STARTPTS"
                  : "adelay=" + tracks.offset + ":all=1") +
                ",apad" +
                (tracks.music
                  ? "[voice];[3:a]volume=" +
                    tracks.mix / 100 +
                    "[bg];[voice][bg]amix=inputs=2:normalize=0"
                  : "") +
                "[mix]",
            ]
          : []),
        "-map",
        "0:v",
        "-map",
        tracks ? "[mix]" : "1:a",
        "-map",
        "2:s",
        ...(tracks ? [] : ["-af", "apad"]),
        "-t",
        String(ms / 1000),
        "-c:v",
        "copy",
        "-c:a",
        "aac",
        "-c:s",
        "mov_text",
        "-movflags",
        "+faststart",
        out + "video.mp4",
      );
    let meta = probe(out + "video.mp4");
    if (
      !["video", "audio", "subtitle"].every((k) =>
        meta.streams.some((s) => s.codec_type === k),
      ) ||
      Math.abs(+meta.format.duration - ms / 1000) > 0.15 ||
      +meta.streams[0].nb_frames !== Math.round(ms / 40)
    )
      throw Error("轨道或时长校验失败");
    ff("-xerror", "-i", out + "video.mp4", "-f", "null", "-");
    delete meta.format.filename;
    writeFileSync(out + "probe.json", JSON.stringify(meta, null, 2));
  }
  if (video)
    ff(
      "-i",
      out + "video.mp4",
      "-ss",
      String((tracks?.cover || 0) / 1000),
      "-frames:v",
      "1",
      out + "cover.png",
    );
  writeFileSync(out + "copy.txt", p.title + "\n" + p.body);
  writeFileSync(
    out + "manifest.json",
    JSON.stringify(
      {
        draft: p,
        renderer:
          tracks?.words?.length || tracks?.layers?.length ? "SG-3" : "SG-2",
        reused,
        font: "PingFang SC / Songti SC",
        w,
        h,
        inputs: assets.map((a) => [a.id, a.sha]),
      },
      null,
      2,
    ),
  );
  for (let n of readdirSync(out).sort()) files[n] = readFileSync(out + n);
  writeFileSync(out + "delivery.zip", zipSync(files, { level: 1 }));
  return Object.fromEntries(
    readdirSync(out).map((n) => [n, hash(readFileSync(out + n))]),
  );
}
