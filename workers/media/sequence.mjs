import { writeFileSync, readFileSync } from "node:fs";
import { hash } from "../../api/db.mjs";
import sharp from "sharp";
const sec = (n) => n / 1000;
const clock = (n) => new Date(n).toISOString().slice(11, 23).replace(".", ",");
export async function sequence({
  dir,
  temp,
  out,
  p,
  asset,
  path,
  ff,
  label,
  ms,
}) {
  const t = p.tracks,
    words = t.words || [],
    layers = (t.layers || []).filter((l) => !l.mute);
  const args = [
    "-i",
    temp,
    "-i",
    p.voice ? path(p.voice) : "fixtures/voice.m4a",
    "-i",
    out + "captions.srt",
  ];
  let next = 3,
    v = "0:v",
    round = 0,
    audio = ["voice"],
    filters = [];
  filters.push(
    "[1:a]volume=" +
      t.gain / 100 +
      "," +
      (t.offset < 0
        ? "atrim=start=" + sec(-t.offset) + ",asetpts=PTS-STARTPTS"
        : "adelay=" + t.offset + ":all=1") +
      ",apad[voice]",
  );
  if (t.music) {
    args.push("-stream_loop", "-1", "-i", path(t.music));
    filters.push("[" + next + ":a]volume=" + t.mix / 100 + "[music]");
    next++;
    audio.push("music");
  }
  function overlay(input, options) {
    let dest = "v" + ++round;
    filters.push(
      "[" +
        v +
        "][" +
        input +
        "]overlay=" +
        options +
        ":eof_action=pass[" +
        dest +
        "]",
    );
    v = dest;
  }
  for (let x of layers) {
    let i = next++,
      start = sec(x.start),
      end = sec(x.end),
      len = end - start;
    if (x.type === "文字") {
      let name = dir + "/overlay" + i + ".png";
      await sharp(await label({ text: x.text, y: 50, size: 19 }, 540, 960))
        .trim()
        .png()
        .toFile(name);
      args.push("-loop", "1", "-t", String(len), "-i", name);
    } else {
      let src = path(x.asset);
      if (hash(readFileSync(src)) !== asset(x.asset).sha)
        throw Error("图层源文件校验失败");
      args.push(
        ...(x.type === "图片" ? ["-loop", "1"] : ["-ss", String(sec(x.trim))]),
        "-t",
        String(len),
        "-protocol_whitelist",
        "file",
        "-i",
        src,
      );
    }
    if (x.type === "音频") {
      filters.push(
        "[" +
          i +
          ":a]asetpts=PTS-STARTPTS,volume=" +
          x.gain / 100 +
          ",adelay=" +
          x.start +
          ":all=1[a" +
          i +
          "]",
      );
      audio.push("a" + i);
      continue;
    }
    let width = Math.round((540 * x.width) / 100);
    filters.push(
      "[" +
        i +
        ":v]fps=25,scale=" +
        width +
        ":-2,setsar=1,format=rgba,colorchannelmixer=aa=" +
        x.opacity / 100 +
        ",setpts=PTS-STARTPTS+" +
        start +
        "/TB[layer" +
        i +
        "]",
    );
    let move = (a, b) =>
      "(" + a + "+(" + b + "-" + a + ")*(t-" + start + ")/" + len + ")/100";
    overlay(
      "layer" + i,
      "x='(W-w)*" +
        move(x.x, x.toX) +
        "':y='(H-h)*" +
        move(x.y, x.toY) +
        "':enable='gte(t," +
        start +
        ")*lt(t," +
        end +
        ")'",
    );
  }
  if (words.length) {
    let list = [],
      cursor = 0;
    await sharp({
      create: {
        width: 540,
        height: 960,
        channels: 4,
        background: { r: 0, g: 0, b: 0, alpha: 0 },
      },
    })
      .png()
      .toFile(dir + "/gap.png");
    function push(name, n) {
      if (n > 0) list.push("file '" + name + "'\nduration " + sec(n));
    }
    for (let [j, x] of words.entries()) {
      push("gap.png", x.start - cursor);
      let at = 0,
        part = p.parts.find((s) => (at += s.ms) > x.start);
      let name = "caption" + j + ".png";
      await sharp(await label({ ...part, text: x.text }, 540, 960))
        .png()
        .toFile(dir + "/" + name);
      push(name, x.end - x.start);
      cursor = x.end;
    }
    push("gap.png", ms - cursor);
    list.push("file 'gap.png'");
    writeFileSync(dir + "/captions.ffconcat", list.join("\n") + "\n");
    args.push("-f", "concat", "-safe", "1", "-i", dir + "/captions.ffconcat");
    filters.push("[" + next + ":v]fps=25,format=rgba[caption]");
    overlay("caption", "0:0");
    writeFileSync(out + "words.json", JSON.stringify(words, null, 2));
  }
  filters.push(
    audio.map((a) => "[" + a + "]").join("") +
      "amix=inputs=" +
      audio.length +
      ":normalize=0:duration=first[mix]",
  );
  ff(
    "-filter_complex_threads",
    "2",
    ...args,
    "-filter_complex",
    filters.join(";"),
    "-map",
    v === "0:v" ? v : "[" + v + "]",
    "-map",
    "[mix]",
    "-map",
    "2:s",
    "-t",
    String(sec(ms)),
    "-c:v",
    "libx264",
    "-preset",
    "veryfast",
    "-pix_fmt",
    "yuv420p",
    "-c:a",
    "aac",
    "-c:s",
    "mov_text",
    "-movflags",
    "+faststart",
    out + "video.mp4",
  );
}
export function subtitleText(words) {
  return words
    .map((x, i) =>
      [i + 1, clock(x.start) + " --> " + clock(x.end), x.text, "\n"].join("\n"),
    )
    .join("");
}
