import { state, uid, valid, hash } from "./store.mjs";
export const resolve = (...parts) => parts.join("/"),
  mkdirSync = () => {},
  writeFileSync = () => {},
  statSync = () => ({ mtimeMs: Date.now() });
export const unlinkSync = (k) => delete state.files[k];
export function rmSync(dir) {
  for (let k in state.files) if (k.startsWith(dir + "/")) unlinkSync(k);
}
export function readFileSync(k) {
  if (k.startsWith(".local/pulse-")) return "preview";
  let item = state.files[k];
  valid(item, "体验素材已失效，请重新选择");
  return item.fingerprint;
}
export default {
  readFileSync,
  existsSync: (k) => Object.hasOwn(state.files, k),
};
export const setTimeout = (ms) =>
  new Promise((ok) => window.setTimeout(ok, ms));
export function put(key, blob, meta = {}) {
  const fingerprint = uid();
  state.files[key] = { blob, fingerprint, ...meta };
  return hash(fingerprint);
}
export const urls = new Map();
export function urlOf(file) {
  if (!file) return undefined;
  if (!urls.has(file.fingerprint))
    urls.set(file.fingerprint, URL.createObjectURL(file.blob));
  return urls.get(file.fingerprint);
}
export const pathOf = (team, file) => ".local/files/" + team + "/" + file;
export function upload(u, body, q) {
  const { blob, seconds, samples } = body;
  const ext = {
    "image/png": "png",
    "image/webp": "webp",
    "image/jpeg": "jpg",
    "video/mp4": "mp4",
    "audio/mpeg": "mp3",
    "audio/mp4": "m4a",
    "audio/x-m4a": "m4a",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
  }[blob.type];
  valid(ext, "请使用 PNG、JPG、WebP、MP4、MP3、WAV 或 M4A");
  const id = uid(),
    file = id + "." + ext;
  return {
    id,
    file,
    sha: put(pathOf(u.team, file), blob, { samples }),
    type: blob.type.split("/")[0],
    name: String(q.name || blob.name || file).slice(0, 130),
    seconds,
    sku: q.sku || null,
    platform: q.platform || "全部",
    right: q.right || "自有",
    until: q.until || "2028-12-31",
    by: u.name,
  };
}
// Labels and scene changes use locally sampled frames. Audio transcription is not attempted.
export function execFileSync(_, args) {
  const frames = state.files[args[args.indexOf("-i") + 1]]?.samples || [];
  if (args.includes("rgb24")) {
    const rgb =
      frames[Math.floor(Number(args[args.indexOf("-ss") + 1]) * 2)] ||
      frames[0];
    valid(rgb, "没有可用的视频帧");
    const a = rgb.slice(0, 3);
    a.toString = () => a.map((n) => n.toString(16).padStart(2, "0")).join("");
    return a;
  }
  if (args.includes("gray"))
    return Uint8Array.from(frames.flatMap((x) => x.slice(3)));
  return [];
}
export function canvas(width, height) {
  let c = document.createElement("canvas");
  c.width = width;
  c.height = height;
  return c;
}
export const asBlob = (c) =>
  new Promise((ok, fail) =>
    c.toBlob((b) => (b ? ok(b) : fail(Error("无法绘制预览"))), "image/png"),
  );
export async function prepare(blob) {
  valid(
    blob.size > 0 && blob.size <= 80 * 1024 * 1024,
    "请选择不超过 80MB 的有效文件",
  );
  if (blob.type.startsWith("image/")) {
    const im = await createImageBitmap(blob);
    im.close();
    return { blob, seconds: 0 };
  }
  const video = blob.type.startsWith("video/"),
    el = document.createElement(video ? "video" : "audio"),
    url = URL.createObjectURL(blob);
  const wait = (name) =>
    new Promise((ok, fail) => {
      const timer = window.setTimeout(() => fail(Error("读取媒体超时")), 8000);
      el["on" + name] = () => {
        clearTimeout(timer);
        ok();
      };
      el.onerror = () => {
        clearTimeout(timer);
        fail(Error("浏览器无法解码该文件"));
      };
    });
  try {
    const ready = wait("loadeddata");
    el.preload = "auto";
    el.muted = true;
    el.playsInline = true;
    el.src = url;
    await ready;
    const seconds = el.duration,
      samples = [];
    valid(isFinite(seconds) && seconds > 0, "媒体时长无效");
    if (video) {
      const ctx = canvas(16, 16).getContext("2d", { willReadFrequently: true });
      for (let t = 0; t < Math.min(seconds, 180); t += 0.5) {
        if (t) {
          let done = wait("seeked");
          el.currentTime = t;
          await done;
        }
        ctx.drawImage(el, 0, 0, 16, 16);
        let p = ctx.getImageData(0, 0, 16, 16).data,
          v = [0, 0, 0];
        for (let i = 0; i < p.length; i += 4) {
          for (let j = 0; j < 3; j++) v[j] += p[i + j] / 256;
          v.push((p[i] + p[i + 1] + p[i + 2]) / 3);
        }
        samples.push(v.map(Math.round));
      }
    }
    return { blob, seconds, samples };
  } finally {
    URL.revokeObjectURL(url);
  }
}
