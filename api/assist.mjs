import { contract } from "./runtime.mjs";
import { find, uid, check, valid, date, hash } from "./db.mjs";
import { make, txt, skuOK, verify, allowed } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
export function assistant(d, u, b) {
  if (!["suggest", "useTurn"].includes(b.action)) return;
  let p = find(d.projects, b.id);
  check(hasAccount(d, u, p.account) && make(u, p));
  valid(
    !p.file && !p.closed && ["制作中", "已退回"].includes(p.status),
    "请选择可编辑分镜",
  );
  check(b.rev === p.rev, "草稿已更新，请重新获取建议", 409);
  valid(
    !d.jobs.some(
      (j) =>
        j.project === p.id && ["排队", "执行中", "待核对"].includes(j.status),
    ),
    "请先核对未完成任务",
  );
  let sku = find(d.skus, p.sku),
    g = find(d.products, sku.product);
  valid(
    skuOK(d, sku) && p.fact.rev === sku.rev && !p.recheck,
    "请先复核商品证据",
  );
  if (b.action === "suggest") {
    contract(d, "analysis", p);
    valid(
      !d.settings.modelsOff &&
        !d.settings.paused &&
        (!d.settings.pilot || p.account === d.settings.pilot),
      "已暂停或不在试用范围",
    );
    let request = txt(b.request, 180),
      s = find(p.parts, b.part);
    valid(!s.locked, "请先解锁目标片段");
    let parent = b.parent ? find(d.dialogues, b.parent) : null;
    if (parent)
      check(
        parent.project === p.id && parent.part === s.id,
        "请先选择同一片段的对话或重新提问",
        422,
      );
    const prior = parent?.choices[b.choice === 1 ? 1 : 0]?.text || s.text;
    let detail = sku.fact.slice(0, 58),
      name = g.name.slice(0, 36),
      tone = p.profile?.values.tone || p.tone;
    let scene = (
      request.match(/(?:场景|对象)[：:]([^，。；\n]{1,20})/)?.[1] || ""
    ).trim();
    let hook = scene ? scene + "，" : "";
    let choices = [
      {
        label: "问题开场",
        text: hook + name + "怎么选？先看" + detail + "。",
        why: "从顾客的问题切入，适合首次了解。",
      },
      {
        label: "证据先行",
        text:
          hook +
          "先看" +
          sku.proof.slice(0, 36) +
          "。" +
          name +
          "，" +
          detail +
          "。",
        why: "先展示可核对的依据，再提商品。",
      },
    ];
    if (/结尾|收尾|提醒/.test(request))
      choices = [
        {
          label: "使用边界",
          text: g.limit || "按包装说明使用。",
          why: "保留限制条件。",
        },
        {
          label: "行动建议",
          text:
            p.profile?.values.ending ||
            "先核对" + sku.name + "和使用说明，再按需选择。",
          why: "引导核对规格。",
        },
      ];
    else if (/简短|精简|缩短|更短/.test(request))
      choices = [
        {
          label: "保留重点",
          text: prior.split(/[。！？；]/)[0].slice(0, 32) + "。",
          why: "保留上一稿首句。",
        },
        {
          label: "只说事实",
          text: name + "，" + detail + "。",
          why: "移除铺垫，直接说明卖点。",
        },
      ];
    else if (/口语|轻松|自然/.test(request))
      choices = [
        {
          label: "对话",
          text: hook + "咱们一起看看，" + name + "有什么特点？",
          why: "先邀请观看，再展示证据。",
        },
        {
          label: "追问",
          text: hook + "你也在意" + detail + "吗？看看这款" + name + "。",
          why: "把已核实的事实变成问题。",
        },
      ];
    else if (parent)
      choices[0] = {
        label: "承接上一稿",
        text:
          hook + prior.slice(0, 80) + " 再核对" + sku.proof.slice(0, 40) + "。",
        why: "在所选上文基础上补充依据。",
      };
    const row = {
      id: uid(),
      project: p.id,
      rev: p.rev,
      part: s.id,
      slot: p.parts.indexOf(s) + 1,
      at: date(),
      by: u.name,
      parent: parent?.id,
      request,
      tone,
      proof: sku.proof,
      original: s.text,
      choices: choices.map((x) => ({ ...x, text: x.text.slice(0, 160) })),
      model: "fixture-local",
      template: "assistant-1",
      cost: 0,
    };
    d.dialogues.push(row);
    return { id: row.id };
  }
  let turn = find(d.dialogues, b.turn);
  check(turn.project === p.id);
  let s = find(p.parts, turn.part);
  valid(!s.locked, "锁定的片段不能修改");
  check(
    !turn.applied && turn.rev === p.rev && turn.original === s.text,
    "建议已过期，请继续对话",
    409,
  );
  valid([0, 1].includes(b.choice), "请选择方案");
  let value = txt(b.text || turn.choices[b.choice].text, 160);
  valid(value !== s.text, "请调整内容");
  s.text = value;
  s.rev++;
  p.rev++;
  p.output = null;
  p.saved = date();
  if (p.tracks?.words?.length) p.tracks.stale = true;
  turn.applied = {
    choice: b.choice,
    by: u.name,
    text: value,
    at: date(),
    rev: p.rev,
  };
  verify(d, { ...p, tracks: undefined });
  return { id: p.id, rev: p.rev };
}
export function analyseMedia(d, a, w) {
  const file = ".local/files/" + d.id + "/" + a.file;
  valid(hash(readFileSync(file)) === a.sha, "参考文件已变化");
  const decode = (args) =>
    execFileSync(
      "ffmpeg",
      [
        "-nostdin",
        "-v",
        "error",
        "-protocol_whitelist",
        "file",
        "-i",
        file,
        "-t",
        "180",
        ...args,
        "-",
      ],
      {
        timeout: 25000,
        maxBuffer: 6 * 1024 * 1024,
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
  const bytes = decode([
    "-an",
    "-vf",
    "fps=2,scale=16:16",
    "-pix_fmt",
    "gray",
    "-f",
    "rawvideo",
  ]);
  const points = [0],
    duration = Math.min(a.seconds, 180);
  for (let i = 256; i < bytes.length; i += 256) {
    let diff = 0;
    for (let j = 0; j < 256; j++)
      diff += Math.abs(bytes[i + j] - bytes[i + j - 256]);
    let time = i / 512;
    if (diff / 256 >= 20 && time - points.at(-1) >= 0.5 && time < duration)
      points.push(time);
  }
  let voice = [];
  try {
    const samples = decode(["-vn", "-ac", "1", "-ar", "8000", "-f", "s16le"]);
    for (let i = 0; i + 1600 <= samples.length; i += 1600) {
      let power = 0;
      for (let j = i; j < i + 1600; j += 2)
        power += Math.abs(samples.readInt16LE(j));
      if (power / 800 > 160) voice.push(i / 16000);
    }
  } catch {}
  let scenes = points.map((start, i) => {
    let end = points[i + 1] ?? duration;
    return {
      start,
      end,
      activeMs: voice.filter((x) => x >= start && x < end).length * 100,
      kind:
        i === 0
          ? "开场观察"
          : i === points.length - 1
            ? "收尾观察"
            : "主体展示",
    };
  });
  return {
    duration,
    scenes,
    tempo: +(duration / scenes.length).toFixed(2),
    prompt: w.title,
    model: "fixture",
    hint: "请核对商品首次露出、口播与画面是否一致",
  };
}
export function annotate(d, u, b) {
  if (b.action !== "annotation") return;
  check(["负责人", "运营", "制作"].includes(u.role));
  let w = find(d.works, b.id),
    x = w.analysis;
  valid(
    x &&
      x.id === b.asset &&
      allowed(
        find(d.assets, x.id),
        { sku: null, platform: w.platform },
        "分析",
      ),
    "授权或参考视频已变更",
  );
  check((x.rev || 0) === b.rev, "片段标注已更新", 409);
  let at = Number(b.at);
  valid(
    b.at !== "" && Number.isFinite(at) && at >= 0 && at < x.duration,
    "请选择视频中的时间点",
  );
  let item = {
    id: uid(),
    at,
    text: txt(b.text, 240),
    kind: b.kind,
    by: u.name,
    time: date(),
  };
  valid(
    ["商品露出", "口播", "卖点", "转化", "画面冲突"].includes(b.kind),
    "未知标记类型",
  );
  (x.notes ??= []).push(item);
  x.rev = b.rev + 1;
  x.notes.sort((a, b) => a.at - b.at);
  return { id: item.id };
}
