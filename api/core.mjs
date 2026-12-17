import { sevenDay } from "./diagnose.mjs";
import { inspectCopy, inspectProject } from "./review.mjs";
import {
  notify,
  editors,
  submitReview,
  reviewGate,
  assign,
  membershipView,
  alertsView,
} from "./teamwork.mjs";
import { goal } from "./attribution.mjs";
import { validateTracks } from "./trackcheck.mjs";
import { applyProfile, resolveProfile } from "./workspace.mjs";
import { limitView, hasAccount } from "./permissions.mjs";
import { storyboard } from "./growth.mjs";
import { attest } from "./integrity.mjs";
import { uid, check, valid, find, day, date, hash } from "./db.mjs";
export const ops = (u) => ["负责人", "运营"].includes(u.role),
  admin = (u) => u.role === "负责人";
export const see = (u, p) => u.role !== "制作" || editors(p).includes(u.id);
export const make = (u, p) => ops(u) || (u.role === "制作" && see(u, p));
export const txt = (s, n = 200) => {
  valid(
    typeof s === "string" && s.trim() && s.length <= n,
    "请填写有效文字，最多 " + n + " 字",
  );
  return s.trim();
};
export const integer = (v, max = 1e9) => {
  valid(Number.isSafeInteger(v) && v >= 0 && v <= max, "数值无效");
  return v;
};
export function skuOK(d, s) {
  return (
    s.fact &&
    s.proof &&
    !s.revoked &&
    s.until >= day() &&
    !find(d.products, s.product).off
  );
}
export const refs = (p) =>
  [
    p.file,
    p.tracks?.music,
    p.voice,
    ...(p.tracks?.layers || []).map((l) => l.asset),
    ...p.parts.map((s) => s.asset),
  ].filter(Boolean);
export function allowed(a, p, purpose = "商用") {
  return (
    !a.revoked &&
    !a.archived &&
    a.until >= day() &&
    (!a.sku || a.sku === p.sku) &&
    (a.platform === "全部" || a.platform === p.platform) &&
    (purpose === "分析"
      ? a.right !== "仅供参考"
      : ["自有", "已授权"].includes(a.right))
  );
}
export function verify(d, p) {
  if (!p.file) {
    valid(!p.tracks?.stale, "分镜已变更，请重新校对时间线与逐词字幕");
    validateTracks(d, p, p.tracks);
  }
  let s = find(d.skus, p.sku);
  valid(
    skuOK(d, s) && p.fact.rev === s.rev && !p.recheck,
    "商品或证据变更，请复核脚本、镜头与封面",
  );
  if (!p.file)
    for (let part of p.parts.filter((s) => s.method === "实拍")) {
      let a = d.assets.find((x) => x.id === part.asset);
      valid(
        a?.type === "video" && !a.project,
        "实拍镜头需绑定已授权的原始视频",
      );
    }
  for (let id of refs(p))
    valid(allowed(find(d.assets, id), p), "素材过期、撤权、平台或规格不符");
  const issue = inspectCopy(p, s)[0];
  if (issue) valid(false, issue.where + " · " + issue.why + " · " + issue.fix);
}
export function adopt(d, u, b) {
  check(ops(u));
  let t = find(d.topics, b.topic),
    s = find(d.skus, t.sku);
  if (t.loop) {
    check(hasAccount(d, u, t.control.account));
    if (t.observation?.snapshot)
      check(
        sevenDay(d.snapshots, t.parent)?.id === t.observation.snapshot,
        "来源快照已变化，请重新复盘",
        409,
      );
    valid(
      !t.withdrawn &&
        Array.isArray(b.accounts) &&
        b.accounts.length === 1 &&
        b.accounts[0] === t.control.account,
      "复盘对照仅限有效快照对应的原账号",
    );
  }
  valid(t.status !== "归档" && skuOK(d, s), "选题已归档或缺少商品证据");
  valid(
    Array.isArray(b.accounts) && b.accounts.length && b.accounts.length <= 8,
    "请选择账号",
  );
  let ids = [],
    errors = [];
  for (let id of new Set(b.accounts)) {
    let a = d.accounts.find((x) => x.id === id);
    if (!a || a.expired) {
      errors.push("目标账号不可用");
      continue;
    }
    let base = t.loop ? find(d.versions, t.control.version).draft : null;
    if (base)
      valid(base.sku === s.id && base.account === a.id, "请核对原账号及款式");
    let preferred =
      base?.mode ||
      b.mode ||
      resolveProfile(d, { account: id, sku: s.id }, b.override).values.mode;
    let mode =
      a.platform === "小红书"
        ? preferred === "视频笔记"
          ? "视频笔记"
          : "图文教程"
        : ["视频笔记", "图文教程"].includes(preferred)
          ? "商品演示"
          : preferred || "商品演示";
    let format = a.platform === "抖音" || mode === "视频笔记" ? "视频" : "图文",
      variant = txt(b.variant || "首稿");
    let p = d.projects.find(
      (x) =>
        x.topic === t.id &&
        x.account === id &&
        x.format === format &&
        x.variant === variant,
    );
    if (p?.closed) {
      errors.push(a.name + " 已取消，请更改变体标识");
      continue;
    }
    if (!p) {
      const owner = find(d.members, b.owner);
      valid(
        !owner.disabled && ["制作", "运营", "负责人"].includes(owner.role),
        "请选择制作负责人",
      );
      valid(hasAccount(d, owner, a.id), "该制作负责人尚无此账号权限");
      valid(/^\d{4}-\d\d-\d\d$/.test(b.due), "请选择截止日");
      let product = find(d.products, s.product),
        title = txt(b.title || t.title);
      p = {
        id: uid(),
        title,
        topic: t.id,
        account: id,
        platform: a.platform,
        format,
        variant,
        owner: b.owner,
        due: b.due,
        budget: integer(b.budget),
        goal: txt(b.goal || "商品点击率"),
        kpi: goal(d, b.kpiId),
        threshold:
          b.threshold == null || b.threshold === ""
            ? null
            : integer(
                Math.round(Number(b.threshold) * 100),
                b.kpiId ? 1e12 : 10000,
              ),
        sku: s.id,
        fact: structuredClone(s),
        sources: t.works,
        body: t.reason,
        rev: 1,
        v: 1,
        policy:
          d.settings.policy?.[s.id]?.until >= day()
            ? structuredClone(d.settings.policy[s.id])
            : null,
        status: "制作中",
        created: date(),
        parts: [
          title,
          product.name + " · " + s.fact,
          "使用前请查看包装说明",
        ].map((text, i) => ({
          id: uid(),
          text,
          asset:
            (i !== 1 && s.id === "G1-S1" && t.works[0] === "W1"
              ? d.assets.find((a) => a.scene === (i === 0 ? 0 : 8))?.id
              : null) || s.image,
          ms: 3000,
          rev: 1,
          y: 76,
          size: 20,
          kind: ["问题开场", "商品近景", "使用提醒"][i],
        })),
      };
      if (b.script) valid(!find(d.scripts, b.script).withdrawn, "脚本已撤回");
      if (b.script) check(hasAccount(d, u, find(d.scripts, b.script).account));
      if (p.kpi) p.goal = p.kpi.name;
      storyboard(mode, p, d, b);
      applyProfile(d, p, b.override);
      if (t.structure?.length && !b.script) {
        p.parts.forEach((s, i) => {
          if (t.structure[i]) s.kind = t.structure[i];
        });
      }
      if (base) {
        for (let k of [
          "format",
          "mode",
          "parts",
          "body",
          "title",
          "tracks",
          "voice",
          "tone",
          "profile",
          "goal",
          "kpi",
          "threshold",
          "script",
        ])
          p[k] = structuredClone(base[k]);
        p.control = {
          ...t.control,
          publication: t.parent,
          variable: t.observation.variable,
          hypothesis: t.hypothesis,
        };
        let i = t.observation.variable === "结尾引导" ? p.parts.length - 1 : 0;
        let part = p.parts[i];
        if (base.file || base.fact.rev !== s.rev || part.locked)
          p.control.manual =
            "参考版本使用外部成品、锁定片段或旧证据，请手动核对调整";
        else if (t.observation.variable === "首镜商品图") {
          part.asset = s.image;
          part.method = "已有素材";
          part.rev++;
        } else {
          let proposed =
            i === 0
              ? product.name + "，你最在意" + s.fact + "吗？"
              : "先确认" + s.name + "是否适合，再按需要选择。";
          if (proposed === part.text)
            proposed =
              i === 0
                ? "先看这一点，" + s.fact
                : "需要" + s.name + "？下单前请核对使用说明。";
          part.text = proposed.slice(0, 160);
          part.rev++;
          if (p.tracks?.words?.length) p.tracks.stale = true;
        }
        if (base.fact.rev !== s.rev)
          p.recheck = "原稿商品证据已更新，请复核对照内容";
      }
      const conflicts = d.works
        .filter((w) => t.works.includes(w.id))
        .flatMap(
          (w) => w.analysis?.notes?.filter((n) => n.kind === "画面冲突") || [],
        );
      if (conflicts.length)
        p.recheck =
          "参考视频存在口播或画面冲突，请人工核对脚本及素材 · " +
          conflicts[0].at +
          " 秒 " +
          conflicts[0].text;
      p.planner = u.id;
      assign(d, p, u);
      d.projects.push(p);
    }
    ids.push(p.id);
  }
  if (ids.length) {
    t.status = "已采用";
    t.resume = null;
  }
  return { ids, errors };
}
export function metric(
  d,
  u,
  b,
  source = "人工",
  batch = null,
  preview = false,
) {
  check(ops(u));
  let pub = d.publications.find((x) => x.id === String(b.id));
  valid(pub, "发布编号缺失、歧义或未匹配");
  check(hasAccount(d, u, pub.account));
  const flow = b.flow || "自然",
    window = b.window;
  valid(
    ["自然", "投流", "混合"].includes(flow) &&
      ["2h", "24h", "7d"].includes(window),
    "窗口或流量无效",
  );
  let prior = d.snapshots
      .filter(
        (x) =>
          x.publication === pub.id &&
          x.window === window &&
          x.flow === flow &&
          x.source === source,
      )
      .sort((a, b) => b.revision - a.revision),
    prev = prior.find((x) => !x.withdrawn);
  const values = { ...prev?.values };
  let any = false;
  for (let k of [
    "views",
    "likes",
    "clicks",
    "orders",
    "exposure",
    "retained",
    "completed",
    "saves",
    "comments",
    "shares",
    "praise",
    "refunds",
    "revenue",
    "adCost",
    ...(d.settings.fields || []).map((x) => x.id),
  ]) {
    let v = b[k];
    if (v == null || v === "") continue;
    valid(/^\d+$/.test(String(v)), k + " 应为非负整数");
    values[k] = integer(+v, Number.MAX_SAFE_INTEGER);
    any = true;
  }
  valid(any, "至少填写一项指标");
  const row = {
    id: uid(),
    publication: pub.id,
    window,
    flow,
    source,
    batch,
    revision: (prior[0]?.revision || 0) + 1,
    values,
    at: date(),
    actor: u.name,
  };
  let same =
    prev && Object.keys(values).every((k) => values[k] === prev.values[k]);
  if (!preview && !same) d.snapshots.push(row);
  return { state: same ? "重复" : prev ? "修订" : "新增", row };
}
export function execute(d, u, b) {
  let { action } = b;
  if (action === "adopt") return adopt(d, u, b);
  if (action === "metric") return metric(d, u, b);
  const p = find(d.projects, b.id);
  check(see(u, p));
  check(p.rev === b.rev, "内容已变更，请刷新核对", 409);
  if (action === "publish") {
    check(ops(u));
    valid(p.status === "已通过" && b.release === p.release, "请确认批准版本");
    let r = find(d.releases, p.release);
    let locked = find(d.versions, r.version);
    verify(d, locked.draft);
    valid(
      hash(attest(d, locked.draft)) ===
        hash(Object.fromEntries(Object.entries(locked.files).sort())),
      "成品已变更",
    );
    let raw = txt(b.external, 500),
      external = raw.split(/[?#]/)[0].replace(/\/$/, "").split("/").pop();
    valid(
      /^[a-zA-Z0-9_-]+$/.test(external) &&
        (!raw.includes("/") ||
          (p.platform === "抖音"
            ? /^https:\/\/(www\.)?douyin\.com\/video\//
            : /^https:\/\/(www\.)?xiaohongshu\.com\/explore\//
          ).test(raw)),
      "请填写对应平台原作地址或作品编号",
    );
    const local =
      typeof b.time === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(b.time);
    const published = Date.parse(local ? b.time + "+08:00" : b.time);
    valid(
      Number.isFinite(published) &&
        (local
          ? new Date(published + 28800000).toISOString().slice(0, 16) === b.time
          : /^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$/.test(b.time)),
      "实际发布时间无效",
    );
    valid(published <= Date.now(), "实际发布时间不能晚于现在，请改用排期");
    valid(!external.startsWith("SIM-"), "模拟平台编号仅由回执登记");
    let old = d.publications.find(
      (x) => x.account === p.account && x.external === external,
    );
    if (old) return { id: old.id, duplicate: true };
    let id = String(d.publications.length + 1);
    d.publications.push({
      id,
      release: r.id,
      project: p.id,
      account: p.account,
      external,
      raw,
      time: b.time,
      promotion: b.promotion === "促销",
      actor: u.name,
    });
    return { id };
  }
  if (["attach", "submit"].includes(action)) {
    check(make(u, p));
    valid(["制作中", "已退回"].includes(p.status), "已锁定");
    if (action === "attach") {
      let a = find(d.assets, b.asset);
      valid(
        a.type === "video" && p.format === "视频" && allowed(a, p),
        "请选择有效视频",
      );
      p.file = a.id;
      p.output = null;
    } else {
      verify(d, p);
      valid(p.output || p.file, "请先上传样片或合成");
      valid(
        !d.jobs.some(
          (j) =>
            j.project === p.id &&
            ["排队", "执行中", "待核对"].includes(j.status),
        ),
        "请先完成生成并核对费用",
      );
      if (p.comment) p.response = txt(b.response);
      submitReview(d, p, u, b);
      let files = attest(d, p);
      let v = {
        files,
        id: uid(),
        project: p.id,
        draft: structuredClone(p),
        number: p.v,
        by: u.id,
        at: date(),
        digest: hash([p, files]),
      };
      d.versions.push(v);
      p.version = v.id;
      p.status = "待审核";
    }
  } else if (["approve", "reject"].includes(action)) {
    check(admin(u) || u.role === "审核人");
    valid(p.status === "待审核", "请先送审");
    let v = find(d.versions, p.version);
    reviewGate(d, p, u, v, b);
    if (action === "approve") {
      valid(v.number === p.v && v.draft.sku === p.sku, "版本不匹配");
      verify(d, p);
      valid(!(p.issues || []).some((i) => !i.solution), "请先回应未解决的批注");
      attest(d, v.draft);
      valid(!d.settings.dual || v.by !== u.id, "需另一位审核人");
      let r = {
        id: uid(),
        version: v.id,
        digest: v.digest,
        by: u.name,
        at: date(),
      };
      d.releases.push(r);
      p.release = r.id;
      p.status = "已通过";
      notify(
        d,
        p,
        u,
        [...editors(p), p.planner, v.by],
        "审核通过",
        "可安排发布",
      );
    } else {
      p.comment = txt(b.note);
      notify(d, p, u, [...editors(p), p.planner, v.by], "审核退回", p.comment);
      p.notes = [
        ...(p.notes || []),
        { v: p.v, note: p.comment, by: u.name, at: date() },
      ];
      p.v++;
      p.status = "已退回";
    }
  } else valid(false, "未知操作");
  p.rev++;
  return { id: p.id, rev: p.rev };
}
export function view(d, u) {
  membershipView(d, u);
  d.missions = ops(u)
    ? (d.missions || []).filter((m) =>
        m.spec.targets.every((t) => hasAccount(d, u, t.account)),
      )
    : [];
  limitView(d, u);
  if (d.settings.subscriptions?.[u.id] === false)
    d.alerts = d.alerts.filter((a) => !a.work);
  d.projects = d.projects.filter((p) => see(u, p));
  for (const p of d.projects) p.reviewReport = inspectProject(d, p);
  d.scripts = d.scripts.filter((t) => !t.withdrawn);
  d.alerts = d.alerts.filter(
    (a) => !a.project || d.projects.some((p) => p.id === a.project),
  );
  alertsView(d, u);
  d.matrices = d.matrices.filter(
    (m) => ops(u) && m.rows.every((r) => d.projects.some((p) => p.id === r.id)),
  );
  d.versions = d.versions.filter((v) =>
    d.projects.some((p) => p.id === v.project),
  );
  d.releases = d.releases.filter((r) =>
    d.versions.some((v) => v.id === r.version),
  );
  d.jobs = d.jobs.filter((j) => d.projects.some((p) => p.id === j.project));
  if (!ops(u) && u.role !== "只读") {
    d.publications = [];
    d.snapshots = [];
    d.batches = [];
    d.ledger = [];
  }
  d.assets = d.assets.filter(
    (a) => !a.project || d.projects.some((p) => p.id === a.project),
  );
  if (!ops(u)) {
    d.ledger = [];
    d.weeks = [];
    d.lookups = [];
  }
  if (!admin(u)) delete d.settings.newMemberIds;
  if (!admin(u))
    d.settings.subscriptions = { [u.id]: d.settings.subscriptions?.[u.id] };
  d.ledger = d.ledger.filter((l) => d.jobs.some((j) => j.id === l.job));
  return { ...d, user: u, today: day() };
}
