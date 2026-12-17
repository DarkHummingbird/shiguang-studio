import { canvas, asBlob, put, urlOf } from "./platform.mjs";
import { state, valid } from "./store.mjs";
import { zipSync } from "fflate";

export function label(s, w, h) {
  const c = canvas(w, h),
    g = c.getContext("2d"),
    size = Math.round((w * s.size) / 340);
  g.font = "bold " + size + "px sans-serif";
  g.textAlign = "center";
  g.textBaseline = "middle";
  let lines = [""];
  for (const ch of s.text) {
    if (g.measureText(lines.at(-1) + ch).width > w * 0.84) lines.push("");
    lines[lines.length - 1] += ch;
  }
  const height = (lines.length * 1.4 + 0.8) * size,
    y = Math.min(h - height, Math.max(0, (h * s.y) / 100 - height / 2));
  g.fillStyle = "rgba(12,16,40,.76)";
  g.fillRect(w * 0.04, y, w * 0.92, height);
  g.fillStyle = "white";
  lines.forEach((text, i) =>
    g.fillText(text, w * 0.5, y + size * (1.1 + 1.4 * i)),
  );
  return c;
}
async function draw(input, w, h, fit) {
  const data =
    input instanceof Uint8Array
      ? new Blob([input], { type: "image/png" })
      : state.files[input]?.blob ||
        Object.values(state.files).find((f) => f.fingerprint === input)?.blob;
  const image = await createImageBitmap(data);
  const k = (fit === "inside" ? Math.min : Math.max)(
      w / image.width,
      h / image.height,
    ),
    x = Math.round(image.width * k),
    y = Math.round(image.height * k);
  if (fit === "inside") {
    w = x;
    h = y;
  }
  let c = canvas(w, h);
  c.getContext("2d").drawImage(image, (w - x) / 2, (h - y) / 2, x, y);
  image.close();
  return c;
}
// Implement the small image pipeline used by /sheet and /similar on canvas.
export default function imagePipeline(source) {
  let w,
    h,
    fit,
    layers = [],
    raw = false;
  return {
    rotate() {
      return this;
    },
    resize(x, y, opts) {
      w = x;
      h = y;
      fit = opts?.fit;
      return this;
    },
    removeAlpha() {
      return this;
    },
    toColourspace() {
      return this;
    },
    raw() {
      raw = true;
      return this;
    },
    composite(v) {
      layers = v;
      return this;
    },
    png() {
      return this;
    },
    async toBuffer(opts) {
      let c;
      if (source.create) {
        const { width, height, background } = source.create;
        c = canvas(width, height);
        let g = c.getContext("2d");
        g.fillStyle = background;
        g.fillRect(0, 0, width, height);
      } else c = await draw(source, w, h, fit);
      let g = c.getContext("2d");
      if (raw)
        return g.getImageData(0, 0, w, h).data.filter((v, i) => i % 4 !== 3);
      for (let l of layers) {
        const img =
          l.input instanceof Uint8Array
            ? await createImageBitmap(new Blob([l.input]))
            : l.input;
        g.drawImage(img, l.left || 0, l.top || 0);
        img.close?.();
      }
      let data = new Uint8Array(await (await asBlob(c)).arrayBuffer());
      return opts?.resolveWithObject
        ? { data, info: { width: c.width, height: c.height } }
        : data;
    },
  };
}
async function movie(frames) {
  const c = canvas(360, 640),
    g = c.getContext("2d");
  if (!window.MediaRecorder || !c.captureStream)
    throw Error("当前浏览器无法生成视频预览，请使用 Chrome");
  let stream = c.captureStream(12),
    rec = new MediaRecorder(stream, { videoBitsPerSecond: 700000 }),
    chunks = [];
  let result = new Promise((ok, fail) => {
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data);
    };
    rec.onerror = () => fail(Error("无法生成视频预览"));
    rec.onstop = () => ok(new Blob(chunks, { type: rec.mimeType }));
  });
  try {
    rec.start();
    for (let frame of frames) {
      g.drawImage(frame, 0, 0);
      await new Promise((r) => setTimeout(r, 450));
    }
    rec.stop();
    let blob = await result;
    valid(blob.size > 0, "请保持页面可见并重新合成");
    return blob;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}
export async function render(dir, p, assets, root) {
  const files = {},
    pack = {},
    frames = [],
    w = 360,
    h = p.format === "视频" ? 640 : 480;
  async function add(name, blob, key = name) {
    files[key] = put(dir + "/out/" + key, blob);
    pack[name] = new Uint8Array(await blob.arrayBuffer());
  }
  for (const s of p.parts) {
    const a = assets.find((x) => x.id === s.asset),
      key = root + "/" + a.file;
    let c;
    if (a.type === "video") {
      const v = document.createElement("video");
      v.muted = true;
      v.playsInline = true;
      await new Promise((ok, fail) => {
        v.onloadeddata = ok;
        v.onerror = () => fail(Error("视频无法解码"));
        v.src = urlOf(state.files[key]);
      });
      c = canvas(w, h);
      c.getContext("2d").drawImage(v, 0, 0, w, h);
    } else c = await draw(key, w, h);
    c.getContext("2d").drawImage(label(s, w, h), 0, 0);
    frames.push(c);
    if (p.format !== "视频" || frames.length === 1)
      await add(
        p.format === "视频"
          ? "cover.png"
          : "card-" + String(frames.length).padStart(2, "0") + ".png",
        await asBlob(c),
      );
  }
  if (p.format === "视频") {
    const clip = await movie(frames);
    await add(
      clip.type.includes("webm") ? "preview.webm" : "preview.mp4",
      clip,
      "video.mp4",
    );
  }
  await add(
    "manifest.json",
    new Blob([JSON.stringify({ preview: true, draft: p }, null, 2)], {
      type: "application/json",
    }),
  );
  files["delivery.zip"] = put(
    dir + "/out/delivery.zip",
    new Blob([zipSync(pack, { level: 1 })], { type: "application/zip" }),
  );
  return files;
}
