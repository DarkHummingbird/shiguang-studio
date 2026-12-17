import { uid, find, day, valid, check, date, hash } from "./db.mjs";
import {
  ops,
  admin,
  skuOK,
  adopt,
  allowed,
  make,
  txt,
  integer,
} from "./core.mjs";
import { sync, baseline } from "./providers.mjs";
import { hasAccount } from "./permissions.mjs";
import { production, budget } from "./production.mjs";

export function feeds(now = Date.now()) {
  return ["品类榜单", "抖音竞品", "小红书竞品"].map((name, i) => ({
    id: "F" + i,
    name,
    hours: [1, 2, 6][i],
    last: new Date(now).toISOString(),
    next: now + 3600000,
    fail: 0,
    cursor: 0,
    paused: true,
    initial: true,
  }));
}
export function clockDay(ms) {
  return new Date(ms + 28800000).toISOString().slice(0, 10);
}
function sourceSku(d, w) {
  let items = d.skus.filter((s) => skuOK(d, s));
  let match = items.filter(
    (s) =>
      w.product === s.product ||
      (!w.product &&
        [
          find(d.products, s.product).name,
          find(d.products, s.product).category,
        ].some((name) => name?.length >= 2 && w.title.includes(name))),
  );
  return (
    match.find((s) => s.id === w.sku) || match.find((s) => s.image) || match[0]
  );
}
const scenarios = [
  "第一次用",
  "选规格",
  "使用边界",
  "常见误区",
  "细节对照",
  "新手问答",
  "购买前核对",
];
export function discover(d, works, now = Date.now()) {
  if (d.settings.paused || d.settings.routine?.on === false) return 0;
  let seen = new Set(d.topics.flatMap((t) => t.works)),
    added = 0;
  for (let w of works) {
    if (seen.has(w.id) || !d.sources.some((x) => x.work === w.id)) continue;
    const s = sourceSku(d, w);
    if (!s) continue;
    let g = find(d.products, s.product),
      m = baseline(w);
    if (
      w.interactions24h != null &&
      (m.ratio == null || m.ratio < (d.settings.routine?.min ?? 1.5))
    )
      continue;
    let angle =
      scenarios[
        w.angle ?? parseInt(hash(w.id).slice(0, 6), 16) % scenarios.length
      ];
    let group = d.topics.find(
      (t) =>
        t.angle === angle &&
        t.sku === s.id &&
        t.auto &&
        now - Date.parse(t.created) < 604800000,
    );
    if (group) {
      if (group.status === "候选" && group.works.length < 40)
        group.works.push(w.id);
      continue;
    }
    let messages = [
      "先看哪一步？",
      "怎么看规格才合适？",
      "使用前要注意什么？",
      "哪些用法容易弄错？",
      "先看这处细节",
      "第一次买该问什么？",
      "下单前先核对这点",
    ];
    let title =
      g.name + " · " + angle + "，" + messages[scenarios.indexOf(angle)];
    let reason =
      (m.ratio
        ? w.author + " 的互动为同期 " + m.ratio + " 倍。"
        : "依据标题匹配，暂无互动基准。") +
      "围绕「" +
      s.fact +
      "」组织原创演示，核对" +
      s.proof +
      "。";
    d.topics.push({
      id: uid(),
      created: new Date(now).toISOString(),
      creator: "运营助手",
      sku: s.id,
      title,
      reason,
      works: [w.id],
      angle,
      auto: true,
      status: "候选",
      risk: g.limit || "只使用已核实的商品事实",
      counter: "互动高也可能来自账号体量或促销，成交效果需单独验证",
      structure: ["场景提问", "展示商品证据", "说明适用范围"],
    });
    added++;
  }
  return added;
}
export function planFor(d, t) {
  let s = find(d.skus, t.sku),
    a = d.assets.find((a) => a.id === s.image),
    issues = [];
  if (!skuOK(d, s)) issues.push("商品事实待复核");
  if (
    !a ||
    !d.accounts.some(
      (x) => !x.expired && allowed(a, { sku: s.id, platform: x.platform }),
    )
  )
    issues.push("需要可用的 SKU 原图与账号");
  if (!d.accounts.length) issues.push("添加本方账号");
  return { issues, estimate: 0, minutes: issues.length ? 15 : 5 };
}
export function summary(d, now = Date.now()) {
  let since = now - 86400000,
    fresh = d.works.filter((w) => Date.parse(w.time) >= since);
  let hot = fresh.filter((w) => baseline(w).ratio >= 2),
    candidates = d.topics.filter(
      (t) => t.status === "候选" && t.auto && skuOK(d, find(d.skus, t.sku)),
    );
  let available = candidates.filter((t) => !planFor(d, t).issues.length);
  let possible = d.watch.filter((a) => a.on).length;
  return {
    at: new Date(now).toISOString(),
    sources: d.feeds.filter((x) => !x.initial && !x.paused).length,
    failed: d.feeds.filter((x) => x.fail || x.problem).map((x) => x.name),
    accounts: possible,
    fresh: fresh.length,
    hot: hot.length,
    ready: available.length,
    needs: candidates.length - available.length,
    minutes: available.slice(0, 3).length * 5,
  };
}
export function report(d, now = Date.now(), force = false) {
  let cfg = d.settings.routine;
  if (!cfg?.on || d.settings.paused) return;
  const today = clockDay(now),
    h = new Date(now + 28800000).getUTCHours();
  if (!force && (cfg.skip || []).includes(today)) return;
  let brief = summary(d, now);
  let messages = [];
  if (force || h >= cfg.hour) {
    d.settings.digest = brief;
    messages.push([
      "晨间简报",
      "近 24h 新增 " +
        brief.fresh +
        " 条作品，" +
        brief.hot +
        " 条高互动，" +
        brief.ready +
        " 条可制作，" +
        brief.needs +
        " 条需补资料。",
    ]);
  }
  if (h >= 19)
    messages.push([
      "晚间待办",
      "待审核 " +
        d.projects.filter((p) => p.status === "待审核").length +
        " 项，明日排期 " +
        d.schedules.filter(
          (s) =>
            ["已排期", "待确认"].includes(s.status) &&
            clockDay(s.due) === clockDay(now + 86400000),
        ).length +
        " 条。",
    ]);
  if (new Date(now + 28800000).getUTCDay() === 1 && h >= cfg.hour)
    messages.push([
      "周复盘",
      "可核对 " +
        d.snapshots.filter((x) => !x.withdrawn && x.window === "7d").length +
        " 份七日快照，查看下一轮实验。",
    ]);
  for (const [key, text] of messages) {
    let id = "brief-" + today + "-" + key;
    if (!d.alerts.some((a) => a.id === id))
      d.alerts.push({
        id,
        time: brief.at,
        text: key + " · " + text,
        to: cfg.to,
        brief: true,
      });
  }
}
export function followMetrics(d, publication) {
  if (
    !d.settings.routine?.on ||
    !d.settings.routine.review ||
    d.settings.paused
  )
    return;
  for (let r of d.publications) {
    if (publication && r.id !== publication) continue;
    let snap = d.snapshots
      .filter(
        (x) =>
          x.publication === r.id &&
          x.window === "7d" &&
          x.flow === "自然" &&
          !x.withdrawn,
      )
      .sort((a, b) => {
        let order = ["模拟平台", "人工", "CSV"];
        return (
          order.indexOf(a.source) - order.indexOf(b.source) ||
          b.revision - a.revision
        );
      })[0];
    let prior = d.topics.find((q) => q.parent === r.id && q.loop);
    if (!snap || !(snap.values.exposure > 0) || snap.values.clicks == null) {
      delete r.diagnosis;
      if (prior?.status === "候选") {
        prior.status = "待补资料";
        prior.withdrawn = true;
        prior.reason = "复盘数据已撤回或不完整，等待有效快照";
      }
      continue;
    }
    if (prior?.withdrawn) {
      prior.status = "候选";
      delete prior.withdrawn;
    }
    let v = find(d.versions, find(d.releases, r.release).version),
      p = v.draft,
      t = find(d.topics, p.topic);
    let rate = snap.values.clicks / snap.values.exposure,
      low =
        rate <
        (p.goal === "商品点击率" && p.threshold != null
          ? p.threshold / 10000
          : 0.04);
    let analysis = {
      snapshot: snap.id,
      revision: snap.revision,
      rate,
      source: snap.source,
      variable: low
        ? p.parts[0].asset !== p.fact?.image && p.fact?.image
          ? "首镜商品图"
          : "首句文案"
        : "结尾引导",
      hypothesis: low
        ? p.parts[0].asset !== p.fact?.image && p.fact?.image
          ? "保持时长和文案，将商品首次露出提前至首镜，观察点击率"
          : "保留首镜画面和时长，只改开场提问，观察点击率"
        : "保持时长与商品出场时机，只改结尾引导，观察点击成交率",
    };
    if (
      prior &&
      r.diagnosis?.snapshot === snap.id &&
      prior.observation?.variable
    )
      continue;
    r.diagnosis = analysis;
    let prev = d.topics.find((q) => q.parent === r.id && q.loop);
    if (prev) {
      if (prev.status === "候选") {
        prev.hypothesis = analysis.hypothesis;
        prev.reason = analysis.hypothesis;
        prev.observation = analysis;
      }
      continue;
    }
    if (!skuOK(d, find(d.skus, p.sku))) continue;
    d.topics.push({
      id: uid(),
      loop: true,
      created: date(),
      creator: "复盘助手",
      sku: p.sku,
      works: [...t.works],
      parent: r.id,
      observation: analysis,
      control: {
        account: r.account,
        version: v.id,
        ms: p.parts.reduce((n, x) => n + x.ms, 0),
      },
      title: p.title.slice(0, 130) + " · 单变量对照 #" + r.id,
      reason: analysis.hypothesis,
      hypothesis: analysis.hypothesis,
      status: "候选",
    });
  }
}
function perform(d, u, p) {
  check(hasAccount(d, u, p.account) && make(u, p));
  valid(p.status === "制作中" || p.status === "已退回", "项目已锁定");
  valid(!p.output && !p.file, "请先核对现有成品");
  let job = d.jobs.find(
    (x) =>
      x.project === p.id && ["排队", "执行中", "待核对"].includes(x.status),
  );
  if (job) return { id: p.id, job: job.id };
  let reason;
  if (p.recheck || p.fact.rev !== find(d.skus, p.sku).rev)
    reason = "先核对商品证据";
  if (p.tracks?.stale) reason = "请核对改稿后的字幕";
  if (p.control?.manual && p.rev === 1) reason = p.control.manual;
  if (p.parts.some((x) => !x.asset)) reason = "先补齐分镜素材";
  if (!reason)
    try {
      const r = production(d, u, { action: "render", id: p.id, rev: p.rev });
      job = find(d.jobs, r.id);
    } catch (e) {
      if (e.status !== 422) throw e;
      reason = e.message;
    }
  p.flow = { time: date(), actor: u.name, job: job?.id, reason };
  return { id: p.id, reason, job: job?.id };
}
export function routine(d, u, b) {
  if (!["scan", "runFlow", "resumeFlow", "configureFlow"].includes(b.action))
    return;
  check(!d.settings.paused, "请先解除团队暂停", 422);
  if (b.action === "resumeFlow") {
    let p = find(d.projects, b.id);
    check(b.rev === p.rev, "请刷新", 409);
    return perform(d, u, p);
  }
  check(ops(u));
  if (b.action === "runFlow") {
    let t = find(d.topics, b.topic);
    valid(t.status === "候选" && !t.blocked, "选题已处理，请检查已有项目");
    valid(
      Array.isArray(b.accounts) &&
        b.accounts.length > 0 &&
        b.accounts.length <= 8,
      "请选择账号",
    );
    for (let id of b.accounts) check(hasAccount(d, u, id));
    valid(integer(b.budget) <= d.settings.limit, "超出品牌上限");
    let result = adopt(d, u, b);
    valid(result.ids.length && !result.errors.length, "请检查目标账号");
    return {
      ...result,
      steps: result.ids.map((id) => perform(d, u, find(d.projects, id))),
    };
  }
  if (b.action === "configureFlow") {
    check(admin(u));
    let owner = find(d.members, b.to);
    valid(!owner.disabled && ops(owner), "简报需分派给运营或负责人");
    let min = Number(b.min),
      skip = String(b.skip || "")
        .split(/[,，\s]+/)
        .filter(Boolean);
    valid(
      min >= 0 &&
        min <= 100 &&
        skip.length <= 60 &&
        skip.every((x) => /^\d{4}-\d\d-\d\d$/.test(x)),
      "请核对倍数及静默日期",
    );
    let old = d.settings.routine;
    check((old?.rev || 0) === b.rev, "配置已更新", 409);
    d.settings.routine = {
      to: owner.id,
      on: !!b.on,
      review: !!b.review,
      hour: integer(+b.hour, 18),
      min,
      skip,
      rev: b.rev + 1,
      by: u.name,
      at: date(),
    };
    if (!b.on) return { on: false };
  }
  if (!d.settings.routine) {
    check(admin(u));
    d.settings.routine = {
      on: true,
      hour: 8,
      to: u.id,
      min: 1.5,
      review: true,
      at: date(),
      rev: 1,
      by: u.name,
    };
  }
  valid(d.settings.routine.on, "请负责人启用每日运营");
  valid(
    d.products.some((g) => !g.off),
    "请先建立在售商品",
  );
  if (!d.feeds.length) d.feeds.push(...feeds());
  let failures = [];
  for (let f of d.feeds) {
    if (f.initial) {
      f.paused = false;
      delete f.initial;
    }
    if (f.paused || (!admin(u) && f.fail)) continue;
    try {
      sync(d, f, "同步");
      delete f.problem;
    } catch (e) {
      if (e.status !== 422) throw e;
      f.problem = e.message;
      f.paused = true;
      failures.push(f.name);
    }
  }
  discover(
    d,
    d.works.filter(
      (w) => Date.now() - Date.parse(w.time) < 7 * 86400000 && w.product,
    ),
  );
  followMetrics(d);
  report(d, Date.now(), true);
  return { failed: failures, ready: d.settings.digest.ready };
}
