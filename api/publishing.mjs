import { contract } from "./runtime.mjs";
import { uid, find, check, valid, date, hash, day } from "./db.mjs";
import { admin, ops, txt, metric, verify, refs, integer } from "./core.mjs";
import { attest } from "./integrity.mjs";
import { hasAccount } from "./permissions.mjs";
import { fixtureChannel as adapter } from "./sandbox.mjs";
const hour = 3600000,
  windows = { "2h": 2, "24h": 24, "7d": 168 };
const localDay = (ms) => new Date(ms + 8 * hour).toISOString().slice(0, 10);
function access(d, u, id) {
  check(ops(u) && hasAccount(d, u, id), "需要账号运营权限");
}
function auth(a, at) {
  return a.authorization?.enabled && a.authorization.until >= localDay(at);
}
function preflight(d, s, now) {
  let p = find(d.projects, s.project),
    a = find(d.accounts, s.account),
    r = find(d.releases, s.release),
    v = find(d.versions, r.version);
  valid(
    !r.withdrawn &&
      auth(a, Math.max(now, s.due)) &&
      a.authorization.version === s.authorization,
    "账号授权已过期或改变",
  );
  valid(
    p.status === "已通过" &&
      p.release === s.release &&
      p.account === a.id &&
      v.draft.account === a.id &&
      r.digest === s.digest &&
      v.digest === s.digest,
    "锁定版本已变化",
  );
  verify(d, v.draft);
  valid(
    v.draft.fact.until >= localDay(s.due) &&
      refs(v.draft).every((id) => find(d.assets, id).until >= localDay(s.due)),
    "证据或素材早于排期过期",
  );
  let actual = attest(d, v.draft);
  valid(
    hash(actual) === hash(Object.fromEntries(Object.entries(v.files).sort())),
    "文件摘要不符",
  );
  if (s.confirmedBy) access(d, find(d.members, s.confirmedBy), s.account);
}
function accept(d, s, r, now) {
  if (r.status === "unknown") {
    s.status = "待核对";
    s.next = now + 60000;
    return;
  }
  s.next = null;
  if (r.status === "failed") {
    s.status = "失败";
    s.reason = "平台明确拒绝，可重新排期";
    return;
  }
  valid(
    r.account === s.account &&
      r.release === s.release &&
      r.request === s.request,
    "回执关联不符",
  );
  let pub = d.publications.find((x) => x.request === s.request);
  if (!pub) {
    valid(
      !d.publications.some(
        (x) => x.external === r.externalId && x.account === s.account,
      ),
      "作品编号已登记",
    );
    pub = {
      id: String(d.publications.length + 1),
      request: s.request,
      release: s.release,
      account: s.account,
      project: s.project,
      external: r.externalId,
      time: r.at,
      actor: s.operator,
      receipt: r.id,
      environment: "fixture",
      paid: s.paid,
      promotion: !!s.promotion,
      next: Date.parse(r.at) + 2 * hour,
    };
    let withdrawal = d.releases?.find((r) => r.id === s.release)?.withdrawn;
    if (withdrawal) pub.follow = withdrawal;
    d.publications.push(pub);
  }
  s.status = "已发布";
  s.publication = pub.id;
  s.external = r.externalId;
  s.receipt = r.id;
}
function send(d, s, now) {
  if (s.status === "待核对") {
    accept(d, s, adapter.query(d, s), now);
    return;
  }
  if (s.status !== "已排期" || s.due > now) return;
  try {
    preflight(d, s, now);
  } catch (e) {
    s.status = "已暂停";
    s.reason = e.status ? e.message : "文件复核失败";
    s.next = null;
    return;
  }
  contract(d, "publication", s);
  accept(d, s, adapter.publish(d, s, now), now);
}
function collect(d, pub, now) {
  let a = find(d.accounts, pub.account);
  if (!auth(a, Date.now())) {
    pub.problem = "授权失效，等待重新授权";
    pub.next = Date.now() + hour;
    return 0;
  }
  delete pub.problem;
  let count = 0;
  pub.next = null;
  for (let [window, h] of Object.entries(windows)) {
    let target = Date.parse(pub.time) + h * hour;
    if (target > now) {
      pub.next ??= target;
      continue;
    }
    for (let flow of pub.paid ? ["自然", "投流"] : ["自然"]) {
      if (
        d.snapshots.some(
          (s) =>
            s.publication === pub.id &&
            s.window === window &&
            s.flow === flow &&
            s.source === "模拟平台",
        )
      )
        continue;
      contract(d, "metrics", { external: pub.external, window });
      let { row } = metric(
        d,
        { role: "负责人", name: "模拟回收" },
        { id: pub.id, flow, window, ...adapter.metrics(pub, window, flow) },
        "模拟平台",
      );
      Object.assign(row, {
        observed: new Date(target).toISOString(),
        environment: "fixture",
        currency: "CNY",
        definition: "SG-1",
      });
      count++;
    }
  }
  return count;
}
export function tickPublishing(d, now = Date.now()) {
  let events = [];
  for (let s of d.schedules)
    if (s.next != null && s.next <= now) {
      send(d, s, now);
      events.push([s.status, s.id]);
    }
  for (let p of d.publications)
    if (p.environment === "fixture" && p.next != null && p.next <= now) {
      let n = collect(d, p, Math.max(now, p.simulatedThrough || 0));
      events.push(["自动回收 " + n, p.id]);
    }
  return events;
}
export function experimentResult(d, e) {
  let reasons = new Set(),
    sets = [],
    identity = new Set(),
    flows = new Set(),
    periods = new Set();
  for (let ids of [e.a, e.b]) {
    let clicks = 0,
      exposure = 0,
      rows = [];
    for (let id of ids) {
      let p = find(d.publications, id),
        v = find(d.versions, find(d.releases, p.release).version).draft;
      let duration =
        v.format === "视频"
          ? v.file
            ? find(d.assets, v.file).seconds
            : v.parts.reduce((n, s) => n + s.ms, 0) / 1000
          : 0;
      identity.add(
        JSON.stringify([p.account, v.sku, v.format, Math.round(duration)]),
      );
      let at = Date.parse(
        p.time.match(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/)
          ? p.time + "+08:00"
          : p.time,
      );
      periods.add(Math.floor(new Date(at + 8 * hour).getUTCHours() / 6));
      if (
        Math.max(Date.now(), p.simulatedThrough || 0) <
        at + windows[e.window] * hour
      )
        reasons.add("观察窗未到");
      let matches = d.snapshots.filter(
        (x) => x.publication === id && x.window === e.window && !x.withdrawn,
      );
      flows.add(
        p.paid || matches.some((x) => x.flow !== "自然" || x.values.adCost > 0)
          ? "含投流"
          : "自然",
      );
      let snap = matches
        .filter((x) => x.source === e.source && x.flow === e.flow)
        .sort((a, b) => b.revision - a.revision)[0];
      if (!snap?.values.exposure || snap.values.clicks == null) {
        reasons.add("缺少同口径曝光或点击");
        continue;
      }
      clicks += snap.values.clicks;
      exposure += snap.values.exposure;
      rows.push(snap.id);
    }
    sets.push({
      count: ids.length,
      rows,
      clicks,
      exposure,
      rate: exposure ? clicks / exposure : null,
    });
  }
  if (identity.size !== 1) reasons.add("账号、SKU、形式或时长不一致");
  if (periods.size > 1) reasons.add("发布时间段不一致");
  if (flows.size > 1) reasons.add("投流条件不一致");
  return {
    at: date(),
    sets,
    reasons: [...reasons],
    status: reasons.size
      ? "不可直接比较"
      : sets.some((x) => x.count < 5)
        ? "样本不足，仅观察"
        : "待人工复核",
    autoWeight: false,
  };
}
export function publishing(d, u, b) {
  let now = Date.now();
  switch (b.action) {
    case "authorize": {
      check(admin(u));
      let a = find(d.accounts, b.id);
      valid(/^\d{4}-\d\d-\d\d$/.test(b.until), "请填写到期日");
      a.authorization = {
        version: (a.authorization?.version || 0) + 1,
        enabled: b.enabled === true,
        until: b.until,
        by: u.name,
        at: date(),
        environment: "fixture",
      };
      for (let s of d.schedules.filter(
        (s) => s.account === a.id && ["待确认", "已排期"].includes(s.status),
      )) {
        s.status = "已暂停";
        s.next = null;
        s.reason = "授权变化，需重新排期";
      }
      for (let p of d.publications.filter(
        (p) => p.account === a.id && p.problem,
      ))
        p.next = now;
      return { id: a.id };
    }
    case "schedule": {
      let p = find(d.projects, b.id);
      access(d, u, p.account);
      let a = find(d.accounts, p.account);
      let due = b.when === "立即" ? now : Date.parse(b.when + "+08:00");
      valid(
        b.when === "立即" ||
          (Number.isFinite(due) &&
            new Date(due + 28800000).toISOString().slice(0, 16) === b.when),
        "无效北京时间",
      );
      valid(Number.isFinite(due) && due >= now - 60000, "请选择未来的北京时间");
      valid(auth(a, due), "请先授权本方模拟账号并检查有效期");
      valid(
        p.status === "已通过" && b.release === p.release,
        "请选择当前通过的版本",
      );
      let minute = Math.floor(due / 60000);
      valid(
        !d.schedules.some(
          (s) =>
            s.account === p.account &&
            s.minute === minute &&
            ["待确认", "已排期", "待核对", "已发布"].includes(s.status),
        ),
        "该账号同一分钟已有排期",
      );
      valid(
        !d.schedules.some(
          (s) =>
            s.release === p.release &&
            ["待确认", "已排期", "待核对"].includes(s.status),
        ),
        "已有待处理请求，请核对原任务",
      );
      valid(
        ["成功", "超时后成功", "明确失败"].includes(b.behavior),
        "请选择模拟场景",
      );
      let r = find(d.releases, p.release),
        s = {
          id: uid(),
          request: uid(),
          project: p.id,
          account: p.account,
          release: r.id,
          digest: r.digest,
          authorization: a.authorization.version,
          version: p.v,
          title: p.title,
          status: "待确认",
          created: date(),
          by: u.name,
          due,
          minute,
          paid: b.paid === true,
          promotion: b.promotion === "促销",
          behavior: b.behavior,
          environment: "fixture",
        };
      preflight(d, s, now);
      d.schedules.push(s);
      return { id: s.id };
    }
    case "confirmSlot":
    case "cancelSlot":
    case "querySlot": {
      let s = find(d.schedules, b.id);
      access(d, u, s.account);
      if (b.action === "cancelSlot") {
        valid(
          ["待确认", "已排期", "已暂停"].includes(s.status),
          "当前不可撤销",
        );
        s.status = "已取消";
        s.next = null;
      } else if (b.action === "querySlot") {
        valid(["待核对", "已发布"].includes(s.status), "请先执行任务");
        if (s.status === "待核对") send(d, s, now);
      } else {
        valid(
          s.status === "待确认" &&
            s.digest === b.digest &&
            (!s.batchLocked || admin(u)),
          "版本或排期已变化",
        );
        preflight(d, s, now);
        s.confirmedBy = u.id;
        s.operator = u.name;
        s.confirmedAt = date();
        s.status = "已排期";
        s.next = s.due;
        send(d, s, now);
      }
      return { id: s.id, status: s.status, publication: s.publication };
    }
    case "fastForward": {
      let p = find(d.publications, String(b.id));
      access(d, u, p.account);
      valid(
        p.environment === "fixture" && Object.hasOwn(windows, b.window),
        "仅限模拟回执",
      );
      p.simulatedThrough = Math.max(
        p.simulatedThrough || 0,
        Date.parse(p.time) + windows[b.window] * hour,
      );
      return { id: p.id, count: collect(d, p, p.simulatedThrough) };
    }
    case "correct": {
      let snap = find(d.snapshots, b.id),
        p = find(d.publications, snap.publication);
      access(d, u, p.account);
      valid(
        snap.source === "模拟平台" &&
          !d.snapshots.some(
            (x) =>
              x.publication === p.id &&
              x.window === snap.window &&
              x.flow === snap.flow &&
              x.source === snap.source &&
              x.revision > snap.revision,
          ),
        "请选择最新平台快照",
      );
      let reason = txt(b.reason);
      let { row, state } = metric(
        d,
        u,
        { ...b.values, id: p.id, window: snap.window, flow: snap.flow },
        snap.source,
      );
      valid(state === "修订", "未更改数据");
      Object.assign(row, {
        reason,
        previous: snap.id,
        environment: "fixture",
        observed: snap.observed,
        currency: "CNY",
        definition: "SG-1",
      });
      return { id: row.id };
    }
    case "allocate": {
      check(ops(u));
      let j = find(d.jobs, b.job),
        p = find(d.projects, j.project);
      access(d, u, p.account);
      valid(
        j.cost > 0 && !d.allocations.some((x) => x.job === j.id),
        "费用不可分配或已分配",
      );
      let other = find(d.projects, b.other);
      access(d, u, other.account);
      valid(
        p.id !== other.id && p.topic === other.topic,
        "请选择同题的另一项目",
      );
      let percent = integer(+b.percent, 99);
      valid(percent > 0, "请输入 1–99 的比例");
      let amount = Math.round((j.cost * percent) / 100),
        row = {
          id: uid(),
          job: j.id,
          at: date(),
          actor: u.name,
          amount: j.cost,
          items: [
            { project: p.id, amount },
            { project: other.id, amount: j.cost - amount },
          ],
        };
      d.allocations.push(row);
      return row;
    }
    case "experiment":
    case "recompute": {
      check(ops(u));
      let e =
        b.action === "experiment"
          ? {
              id: uid(),
              a: b.a,
              b: b.b,
              created: date(),
              hypothesis: txt(b.hypothesis),
              window: b.window,
              source: b.source,
              flow: b.flow,
              history: [],
              actor: u.name,
            }
          : find(d.experiments, b.id);
      valid(
        Object.hasOwn(windows, e.window) &&
          ["自然", "投流", "混合"].includes(e.flow) &&
          ["模拟平台", "人工", "CSV"].includes(e.source),
        "统计口径无效",
      );
      valid(
        [e.a, e.b].every((x) => Array.isArray(x) && x.length),
        "两组均需样本",
      );
      let all = [...e.a, ...e.b];
      valid(new Set(all).size === all.length, "样本不可重复");
      for (let id of all) access(d, u, find(d.publications, id).account);
      e.history.push(experimentResult(d, e));
      if (b.action === "experiment") d.experiments.push(e);
      return e;
    }
    default:
      return null;
  }
}
// 只对当前成员可见的发布记录计算待办，使用与模拟回收相同的累计窗口。
export function publicationTasks(d, now = Date.now()) {
  const pending = [],
    recorded = new Set(d.publications.map((r) => r.release)),
    slots = new Map(),
    flows = new Map();
  for (const s of d.schedules)
    if (s.status !== "已取消") slots.set(s.release, s);
  for (const s of d.snapshots)
    if (!s.withdrawn) {
      let key = s.publication + "/" + s.window;
      if (!flows.has(key)) flows.set(key, new Set());
      flows.get(key).add(s.flow);
    }
  for (const r of d.publications) {
    const start = Date.parse(r.time.length === 16 ? r.time + "+08:00" : r.time);
    const missing = [];
    for (const [window, h] of Object.entries(windows)) {
      if (!(start + h * hour <= now)) continue;
      const got = flows.get(r.id + "/" + window);
      for (const flow of r.paid ? ["自然", "投流"] : ["自然"]) {
        if (!got?.has(flow) && (r.paid || !got?.has("混合")))
          missing.push({ window, flow });
      }
    }
    const issues = [];
    if (r.follow && !r.follow.result) issues.push("待纠错");
    if (r.problem) issues.push(r.problem);
    if (missing.length)
      issues.push(
        "待回填 " +
          missing
            .map((x) => x.window + (r.paid ? " " + x.flow : ""))
            .join(" / "),
      );
    if (issues.length)
      pending.push({
        record: r.id,
        title: "发布 #" + r.id + " · " + r.external,
        sub: issues.join(" · "),
        missing,
      });
  }
  for (const p of d.projects) {
    if (
      p.closed ||
      p.status !== "已通过" ||
      !p.release ||
      recorded.has(p.release)
    )
      continue;
    const s = slots.get(p.release);
    if (s?.status === "已排期" || s?.status === "已发布") continue;
    pending.push({
      project: p.id,
      slot: s?.id,
      title: p.title,
      sub: s
        ? ["排期" + s.status, s.reason].filter(Boolean).join(" · ")
        : "待安排发布或登记",
    });
  }
  return pending;
}
export function channelView(d, u) {
  d.schedules = d.schedules.filter(
    (s) => d.projects.some((p) => p.id === s.project) && ops(u),
  );
  d.receipts = d.receipts.filter((r) =>
    d.publications.some((p) => p.receipt === r.id),
  );
  d.experiments = d.experiments.filter((e) =>
    [...e.a, ...e.b].every((id) => d.publications.some((p) => p.id === id)),
  );
  d.allocations = d.allocations.filter((a) =>
    a.items.every((x) => d.projects.some((p) => p.id === x.project)),
  );
  for (let p of d.projects)
    p.allocatedCost =
      d.jobs
        .filter(
          (j) =>
            j.project === p.id && !d.allocations.some((a) => a.job === j.id),
        )
        .reduce((n, j) => n + j.cost, 0) +
      d.allocations
        .flatMap((a) => a.items)
        .filter((x) => x.project === p.id)
        .reduce((n, x) => n + x.amount, 0);
}
