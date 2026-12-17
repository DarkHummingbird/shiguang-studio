import { date, day, hash, find, check, valid, uid } from "./db.mjs";
import { ops, admin } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { matureRows } from "./outcomes.mjs";
const DAY = 86400000,
  HOUR = 3600000;
const instant = (t) =>
  typeof t === "number" ? t : Date.parse(t?.length === 16 ? t + "+08:00" : t);
const ratio = (n, d) => (d ? +((100 * n) / d).toFixed(2) : null);
function week(at) {
  const t = new Date(instant(at) + 8 * HOUR);
  t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7));
  return t.toISOString().slice(0, 10);
}
function log(d, u, type, id, ms = 0, token = "") {
  const at = date(),
    key = hash([u.id, type, id, token || day()]);
  if (!d.journeys.some((x) => x.id === key))
    d.journeys.push({ id: key, at, type, actor: u.id, object: id, ms });
}
export function track(d, u, b) {
  if (!["attention", "baselineWeek"].includes(b.action)) return;
  check(ops(u));
  if (b.action === "baselineWeek") {
    check(admin(u));
    let start = new Date(b.start + "T00:00:00Z");
    valid(
      Number.isFinite(+start) &&
        start.getUTCDay() === 1 &&
        start.toISOString().slice(0, 10) === b.start &&
        b.start <= day(),
      "以周一为基线起点",
    );
    let row = { start: b.start, at: date(), by: u.id };
    (d.settings.trials ??= []).push(row);
    return row;
  }
  valid(
    ["简报打开", "推荐曝光", "证据展开", "选题计时"].includes(b.type),
    "事件无效",
  );
  valid(Array.isArray(b.ids) && b.ids.length <= 20, "记录数量无效");
  let ms = b.type === "选题计时" ? b.ms : 0;
  valid(Number.isInteger(ms) && ms >= 0 && ms <= 60000, "超出单次计时上限");
  if (b.type === "推荐曝光" || b.type === "证据展开") {
    for (const id of new Set(b.ids)) {
      let t = find(d.topics, id);
      if (t.loop) check(hasAccount(d, u, t.control.account));
      if (b.type === "推荐曝光") t.firstSeen ??= date();
      log(d, u, b.type, id);
    }
  } else
    log(
      d,
      u,
      b.type,
      d.id,
      ms,
      ms ? String(Math.floor(Date.now() / 15000)) : "",
    );
  return { ok: true };
}
export function record(d, u, b, result) {
  if (b.action === "decision") log(d, u, b.state, b.id, 0, uid());
  if (b.action === "submit") log(d, u, "送审", b.id, 0, String(b.rev));
  if (["approve", "reject"].includes(b.action)) {
    let v = find(d.versions, find(d.projects, b.id).version);
    v.verdict = b.action === "approve" ? "通过" : "退回";
    v.reviewed = date();
  }
  for (const id of [
    "adopt",
    "runFlow",
    "variant",
    "series",
    "missionStart",
  ].includes(b.action)
    ? result.ids || []
    : []) {
    let p = find(d.projects, id),
      t = find(d.topics, p.topic);
    t.adoptedAt ??= p.created;
    log(d, u, "采用", t.id, 0, id);
  }
}
function evaluate(groups, rows, d, now) {
  if (!groups.length) return null;
  let byWeek = new Map(groups.map((g, i) => [g.week, i < 2 ? 0 : 1]));
  const median = (a) => {
    let n = a.length;
    if (!n) return null;
    a.sort((a, b) => a - b);
    return +((a[Math.floor(n / 2)] + a[Math.floor((n - 1) / 2)]) / 2).toFixed(
      2,
    );
  };
  let base = groups.slice(0, 2),
    pilot = groups.slice(2);
  let values = (parts) => {
    let active = parts.map((p) => p.row).filter(Boolean),
      sum = (k) => active.reduce((n, x) => n + x[k], 0);
    return {
      active: active.length,
      median: median(active.filter((x) => x.minutes > 0).map((x) => x.minutes)),
      timed: active.filter((x) => x.minutes > 0).length,
      quality: ratio(sum("passed"), sum("mature")),
      coverage: ratio(sum("eligible"), sum("mature")),
      weekly: active.length
        ? +(sum("passed") / active.length).toFixed(3)
        : null,
      recovery: ratio(sum("onTime"), sum("due")),
    };
  };
  let before = values(base),
    after = values(pilot);
  let segments = new Map();
  for (let r of rows) {
    let phase = byWeek.get(r.week);
    if (phase == null) continue;
    let p = d.publications.find((x) => x.id === r.id),
      s = d.skus.find((x) => x.id === r.sku),
      g = d.products.find((x) => x.id === s?.product);
    let name = [
      r.platform,
      g?.category || "其他",
      r.format,
      r.paid ? "含投流" : "自然",
      p.promotion ? "促销" : "常规",
      r.metric || "商品点击率",
    ].join(" · ");
    let pair = segments.get(name) || [
      { n: 0, pass: 0 },
      { n: 0, pass: 0 },
    ];
    pair[phase].n++;
    if (r.pass) pair[phase].pass++;
    segments.set(name, pair);
  }
  const diff = (a, b) =>
    a == null || b == null
      ? null
      : a === 0
        ? b
        : +((100 * (b - a)) / a).toFixed(2);
  return {
    before,
    after,
    ready:
      now >= Date.parse(groups[0].week + "T00:00:00+08:00") + 49 * DAY &&
      before.active === 2 &&
      after.active === 4 &&
      before.timed === 2 &&
      after.timed === 4 &&
      before.coverage === 100 &&
      after.coverage === 100,
    minutes: diff(before.median, after.median),
    weekly: diff(before.weekly, after.weekly),
    segments: Array.from(segments, ([name, pair]) => ({ name, pair })),
  };
}
export function aggregate(brands) {
  let map = new Map();
  for (let b of brands)
    for (let w of b.weeks) {
      let g = map.get(w.week) || {
        week: w.week,
        count: 0,
        passed: 0,
        mature: 0,
        eligible: 0,
      };
      g.count++;
      for (let k of ["passed", "mature", "eligible"]) g[k] += w[k];
      map.set(w.week, g);
    }
  return [...map.values()]
    .sort((a, b) => b.week.localeCompare(a.week))
    .map((g) => ({
      ...g,
      avg: +(g.passed / g.count).toFixed(2),
      coverage: ratio(g.eligible, g.mature),
    }));
}
export function dashboard(d, now = Date.now()) {
  let rows = matureRows(d, now),
    mature = new Map(rows.map((x) => [x.id, x])),
    active = new Map();
  function group(at) {
    let key = week(at);
    if (!active.has(key))
      active.set(key, {
        week: key,
        total: 0,
        due: 0,
        onTime: 0,
        eligible: 0,
        passed: 0,
        mature: 0,
      });
    return active.get(key);
  }
  const decisions = new Set([
    "采用",
    "候选",
    "跳过",
    "稍后",
    "待补资料",
    "纠正",
    "送审",
  ]);
  for (let e of d.journeys) if (decisions.has(e.type)) group(e.at);
  for (let v of d.versions) if (v.at) group(v.at);
  let due = 0,
    onTime = 0;
  for (let p of d.publications) {
    let g = group(p.time);
    g.total++;
    let r = mature.get(p.id);
    if (r) {
      g.mature++;
      if (r.pass != null) g.eligible++;
      if (r.pass) g.passed++;
    }
    for (let [window, h] of [
      ["2h", 2],
      ["24h", 24],
      ["7d", 168],
    ]) {
      let deadline = instant(p.time) + h * HOUR;
      if (now < deadline) continue;
      due++;
      g.due++;
      if (
        d.snapshots.some(
          (s) =>
            s.publication === p.id &&
            s.window === window &&
            !s.withdrawn &&
            instant(s.at) >= deadline &&
            instant(s.at) <= deadline + 24 * HOUR,
        )
      ) {
        onTime++;
        g.onTime++;
      }
    }
  }
  let seen = d.topics.filter((x) => now - instant(x.firstSeen) >= 7 * DAY);
  let adopted = seen.filter(
    (x) =>
      instant(x.adoptedAt) >= instant(x.firstSeen) &&
      instant(x.adoptedAt) <= instant(x.firstSeen) + 7 * DAY,
  );
  let cohort = d.topics.filter((x) => now - instant(x.adoptedAt) >= 14 * DAY);
  let posted = cohort.filter((t) =>
    d.publications.some(
      (r) =>
        d.projects.some((p) => p.id === r.project && p.topic === t.id) &&
        instant(r.time) >= instant(t.adoptedAt) &&
        instant(r.time) <= instant(t.adoptedAt) + 14 * DAY,
    ),
  );
  let initial = d.versions.filter(
    (v) =>
      v.number === 1 &&
      (v.verdict || d.releases.some((r) => r.version === v.id)),
  );
  let passed = initial.filter(
    (v) => v.verdict === "通过" || d.releases.some((r) => r.version === v.id),
  );
  let time = d.journeys.filter((x) => x.type === "选题计时");
  let first = Math.min(
      ...d.projects.map((p) => instant(p.created)).filter(Number.isFinite),
    ),
    elapsed = first - instant(d.settings.born);
  let weeks = [...active.values()]
    .sort((a, b) => b.week.localeCompare(a.week))
    .map((x) => ({
      ...x,
      coverage: ratio(x.eligible, x.mature),
      rate: ratio(x.passed, x.mature),
      minutes:
        Math.round(
          time
            .filter((e) => week(e.at) === x.week)
            .reduce((n, e) => n + e.ms, 0) / 6000,
        ) / 10,
    }));
  let trial = d.settings.trials?.at(-1);
  let groups = trial
    ? [0, 1, 2, 3, 4, 5].map((i) => {
        let key = week(instant(trial.start) + i * 7 * DAY);
        return {
          week: key,
          phase: i < 2 ? "人工基线" : "试用",
          row: weeks.find((x) => x.week === key),
        };
      })
    : [];
  return {
    weeks,
    groups,
    trial: evaluate(groups, rows, d, now),
    first:
      Number.isFinite(elapsed) && elapsed >= 0
        ? Math.round(elapsed / 60000)
        : null,
    stats: [
      ["推荐七日采用", adopted.length, seen.length],
      ["采用十四日发布", posted.length, cohort.length],
      ["首审通过", passed.length, initial.length],
      ["按期回收", onTime, due],
      ["到期作品达标", rows.filter((x) => x.pass).length, rows.length],
    ].map(([name, n, m]) => ({ name, n, m, rate: ratio(n, m) })),
    missed: due - onTime,
  };
}
