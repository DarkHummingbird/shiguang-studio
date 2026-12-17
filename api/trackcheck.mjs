import { z } from "zod";
import { valid, find } from "./db.mjs";
import { allowed } from "./core.mjs";
const time = z.number().int().min(0).max(600000).multipleOf(40);
const range = z.number().min(0).max(100);
const span = z.object({
  id: z.string().min(1).max(80),
  start: time,
  end: time,
});
export const words = z
  .array(span.extend({ text: z.string().trim().min(1).max(32) }))
  .max(600);
export const layers = z
  .array(
    span.extend({
      type: z.enum(["图片", "视频", "文字", "音频"]),
      asset: z.string().max(90),
      text: z.string().max(64),
      trim: time,
      x: range,
      y: range,
      toX: range,
      toY: range,
      width: z.number().min(5).max(100),
      opacity: range,
      gain: z.number().min(0).max(200),
      mute: z.boolean(),
    }),
  )
  .max(24);
export function validateTracks(d, p, t) {
  if (!t) return;
  let duration = p.parts.reduce((n, s) => n + s.ms, 0),
    previous = 0,
    ids = new Set();
  for (let x of [...(t.words || []), ...(t.layers || [])]) {
    valid(
      x.start < x.end && x.end <= duration && !ids.has(x.id),
      "轨道片段越界、时长为零或编号重复",
    );
    ids.add(x.id);
    if (!x.type) {
      valid(x.start >= previous, "逐词字幕不能重叠或逆序");
      previous = x.end;
      continue;
    }
    if (x.type === "文字") {
      valid(x.text.trim() && !x.asset, "请填写图层文字");
      continue;
    }
    let a = find(d.assets, x.asset);
    valid(
      a.type === { 图片: "image", 视频: "video", 音频: "audio" }[x.type] &&
        allowed(a, p) &&
        (!a.project || a.project === p.id),
      "叠加素材类型、权限或规格不匹配",
    );
    if (a.type !== "image")
      valid(
        x.trim + x.end - x.start <= a.seconds * 1000 + 1,
        "叠加片段超出原始媒体时长",
      );
  }
}
