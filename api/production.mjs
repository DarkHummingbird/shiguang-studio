import { contract } from "./runtime.mjs";
import { uid, find, check, valid, hash, date, day } from "./db.mjs";
import {
  make,
  admin,
  ops,
  integer,
  txt,
  allowed,
  verify,
  refs,
} from "./core.mjs";
import { z } from "zod";
const part = z
  .object({
    id: z.string().min(1).max(60),
    text: z.string().trim().min(1).max(160),
    kind: z.string().max(80),
    ms: z.number().int().min(1000).max(30000).multipleOf(40),
    asset: z.string().nullish(),
    y: z.number().min(10).max(90),
    size: z.number().min(12).max(32),
    rev: z.number().optional(),
    locked: z.boolean().optional(),
    method: z.enum(["已有素材", "实拍", "生成"]).optional(),
  })
  .strict();
export function budget(d, p) {
  const jobs = d.jobs.filter((x) => !p || x.project === p.id);
  let held = jobs.reduce((n, j) => n + j.held, 0),
    spent =
      jobs.reduce((n, j) => n + j.cost, 0) +
      (p ? 0 : (d.runs || []).reduce((n, r) => n + r.cost, 0)),
    limit = (p || d.settings)[p ? "budget" : "limit"];
  return { limit, spent, held, free: limit - held - spent };
}
export function receipt(d, j, cost, status) {
  if (!["排队", "执行中", "待核对"].includes(j.status)) return;
  contract(d, "billing", { id: j.id, cost });
  valid(cost <= j.held, "超出本次预占");
  j.held = 0;
  j.cost = cost;
  j.status = status;
  j.finished = date();
  d.ledger.push({
    id: uid(),
    job: j.id,
    type: "结算",
    currency: "CNY",
    amount: cost,
    receipt: j.id,
    at: date(),
  });
}
export const cell = (p, s, a) =>
  hash([
    p.sku,
    p.fact.rev,
    p.fact.fact,
    p.fact.name,
    s.id,
    s.text,
    s.kind,
    s.asset,
    a?.sha,
    s.y,
    s.size,
    s.ms,
    p.format === "视频" ? "540x960" : "900x1200",
    "cover",
    "PingFang SC / Songti SC",
    "SG-1",
  ]);
export function production(d, u, b) {
  if (b.action === "limit") {
    check(admin(u));
    valid(
      integer(b.limit) >= budget(d).spent + budget(d).held,
      "上限不能低于已发生和预占合计",
    );
    d.settings.limit = b.limit;
    d.settings.dual = !!b.dual;
    return {};
  }
  if (
    ![
      "save",
      "render",
      "cancel",
      "query",
      "candidate",
      "again",
      "revise",
    ].includes(b.action)
  )
    return null;
  let p = find(d.projects, b.id);
  check(make(u, p));
  if (["cancel", "query"].includes(b.action)) {
    let j = find(d.jobs, b.job);
    check(j.project === p.id);
    if (b.action === "query") {
      valid(j.status === "待核对" || j.finished, "无需核对");
      receipt(d, j, Math.min(j.held, 2200), "完成");
    } else {
      valid(
        j.status === "排队" || j.status === "执行中",
        "仅排队或本地执行中的任务可取消",
      );
      receipt(d, j, 0, "已取消");
    }
    return { id: j.id };
  }
  check(p.rev === b.rev, "草稿已更新，请对照新版本", 409);
  if (
    b.action === "candidate" ||
    (b.action === "again" && find(d.jobs, b.job).kind === "候选")
  )
    valid(
      !d.settings.modelsOff &&
        (!d.settings.pilot || d.settings.pilot === p.account),
      "不在模型试点范围",
    );
  if (b.action === "revise") {
    valid(p.status === "已通过", "仅批准后另存");
    p.status = "制作中";
    p.v++;
    p.rev++;
    for (let s of d.schedules.filter(
      (s) => s.release === p.release && ["待确认", "已排期"].includes(s.status),
    )) {
      s.status = "已暂停";
      s.next = null;
      s.reason = "项目已另存版本";
    }
    p.release = null;
    p.comment = null;
    p.response = null;
    p.output = null;
    return { id: p.id };
  }
  valid(["制作中", "已退回"].includes(p.status), "版本已锁定");
  if (b.action === "save") {
    let result = z.array(part).min(1).max(20).safeParse(b.parts);
    valid(result.success, "请核对文案、字号和时长（整秒或 40 毫秒的倍数）");
    valid(
      new Set(b.parts.map((x) => x.id)).size === b.parts.length,
      "镜头编号重复",
    );
    for (let old of p.parts.filter((s) => s.locked)) {
      let next = result.data.find((s) => s.id === old.id);
      valid(
        next &&
          ["kind", "asset", "text", "size", "y", "ms", "method"].every(
            (k) => next[k] === old[k],
          ),
        "已锁定的片段需先单独解锁并保存",
      );
    }
    let next = result.data.map((s) => {
      let a = s.asset ? find(d.assets, s.asset) : null;
      if (a)
        valid(
          allowed(a, p) &&
            (a.type === "image" || (p.format === "视频" && a.type === "video")),
          "素材权限或类型不匹配",
        );
      let old = p.parts.find((x) => x.id === s.id);
      s.rev =
        old &&
        cell(p, s, a) ===
          cell(
            p,
            old,
            d.assets.find((x) => x.id === old.asset),
          )
          ? old.rev
          : (old?.rev || 0) + 1;
      return s;
    });
    if (b.voice) {
      let v = find(d.assets, b.voice);
      valid(v.type === "audio" && allowed(v, p), "音频权限不匹配");
    }
    Object.assign(p, {
      parts: next,
      tracks: p.tracks
        ? {
            ...p.tracks,
            stale:
              p.tracks.stale ||
              !!(
                (p.tracks.words?.length || p.tracks.layers?.length) &&
                hash(p.parts.map((s) => [s.id, s.text, s.ms])) !==
                  hash(next.map((s) => [s.id, s.text, s.ms]))
              ),
            cover: Math.min(
              p.tracks.cover,
              next.reduce((n, s) => n + s.ms, 0) - 40,
            ),
            keys: next.map(
              (s) =>
                p.tracks.keys.find((k) => k.id === s.id) || {
                  id: s.id,
                  start: 100,
                  end: 100,
                  trim: 0,
                  fade: false,
                },
            ),
          }
        : undefined,
      voice: b.voice || null,
      title: txt(b.title),
      body: txt(b.body, 4000),
      rev: p.rev + 1,
      output: null,
      file: null,
      saved: date(),
    });
    return { rev: p.rev, parts: p.parts };
  }
  verify(d, p);
  let old = b.action === "again" ? find(d.jobs, b.job) : null;
  if (old)
    valid(
      old.project === p.id && ["失败", "已取消"].includes(old.status),
      "请选择可重试任务",
    );
  let kind = old?.kind || (b.action === "candidate" ? "候选" : "合成"),
    slot = old?.slot || b.slot || null;
  if (kind === "合成") {
    valid(
      p.parts.every((s) => s.asset),
      "请为每个镜头或图文页选择素材",
    );
    valid(!p.file, "已上传整片，可直接送审");
  } else {
    let s = find(p.parts, slot);
    valid(!s.locked && s.method !== "实拍", "锁定或实拍片段不能生成候选");
  }
  contract(d, "media", p);
  let mode = b.mode || "成功",
    held = kind === "合成" ? 0 : mode === "超时" ? 3000 : 1500;
  valid(
    Math.min(budget(d, p).free, budget(d).free) >= held,
    "预算不足，已拦截任务",
  );
  valid(
    !d.jobs.some(
      (j) =>
        j.project === p.id &&
        j.kind === kind &&
        j.slot === slot &&
        ["排队", "执行中", "待核对"].includes(j.status),
    ),
    "已有任务，请先核对原请求",
  );
  let id = uid(),
    assets = d.assets.filter((a) => refs(p).includes(a.id));
  let job = {
    id,
    project: p.id,
    kind,
    slot,
    mode,
    held,
    cost: 0,
    estimate: held,
    at: date(),
    status: "排队",
    actor: u.name,
    inputRev: p.rev,
    version: p.v,
    digest: hash([p, assets, "SG-1"]),
    retry: old?.id,
  };
  d.jobs.push(job);
  d.ledger.push({
    id: uid(),
    job: id,
    type: "预占",
    amount: held,
    currency: "CNY",
    at: date(),
  });
  return { id };
}
