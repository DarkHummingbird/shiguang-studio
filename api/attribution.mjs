import { valid, check, find, date, uid } from "./db.mjs";
import { ops, admin, txt, integer } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
const windows = { "2h": 2, "24h": 24, "7d": 168 };
const priority = ["模拟平台", "人工", "CSV"];
const orderFields = ["attributed", "returns", "net", "deals"];
const pct = "比率 %";
export function measures(d) {
  return {
    views: "播放或阅读",
    likes: "互动合计",
    clicks: "商品点击",
    orders: "平台订单",
    exposure: "商品曝光",
    retained: "三秒留存",
    completed: "完播人数",
    saves: "收藏",
    comments: "评论",
    shares: "分享",
    praise: "点赞",
    refunds: "退款单数",
    revenue: "平台成交额（分）",
    adCost: "投放费用（分）",
    attributed: "分摊成交额（分）",
    returns: "分摊退款（分）",
    net: "分摊净额（分）",
    deals: "归因订单数",
    ...Object.fromEntries(
      (d.settings.fields || []).map((x) => [
        x.id,
        x.name + "（" + x.unit + "）",
      ]),
    ),
  };
}
const local = (t) => Date.parse(t.length === 16 ? t + "+08:00" : t);
export function goal(d, id) {
  if (!id) return null;
  return structuredClone(find(d.settings.kpis || [], id));
}
export function attribution(d, u, b) {
  if (!["addField", "defineKpi", "bookOrder"].includes(b.action)) return;
  check(ops(u));
  let id = uid(),
    by = u.name,
    at = date();
  if (b.action === "addField") {
    check(admin(u));
    let name = txt(b.name, 24),
      unit = txt(b.unit, 10);
    d.settings.fields ??= [];
    valid(!d.settings.fields.some((x) => x.name === name), "字段已存在");
    id = "custom_" + id;
    d.settings.fields.push({ id, name, unit, by, at });
    return { id };
  }
  if (b.action === "defineKpi") {
    check(admin(u));
    let { left, right, op, window, flow, source, direction } = b,
      options = measures(d),
      name = txt(b.name, 36);
    valid(
      ["合计", "差额", "倍数", pct].includes(op) &&
        Object.hasOwn(options, left) &&
        (op === "合计" || Object.hasOwn(options, right)),
      "计算字段或运算无效",
    );
    valid(
      Object.hasOwn(windows, window) &&
        ["自然", "投流", "混合"].includes(flow) &&
        [...priority, "自动择源"].includes(source) &&
        ["至少", "至多"].includes(direction),
      "请核对口径",
    );
    if (op === "合计") right = null;
    d.settings.kpis ??= [];
    let version = 1 + d.settings.kpis.filter((x) => x.name === name).length;
    d.settings.kpis.push({
      id,
      name,
      version,
      op,
      left,
      right,
      window,
      flow,
      source,
      direction,
      at,
      by,
    });
    return { id };
  }
  let number = txt(b.number, 70),
    total = integer(b.total),
    refund = integer(b.refund),
    flow = b.flow,
    method = b.method;
  valid(
    total > 0 &&
      refund <= total &&
      ["自然", "投流", "混合"].includes(flow) &&
      ["订单明细", "平台归因"].includes(method),
    "金额、流量或依据无效",
  );
  valid(
    Array.isArray(b.lines) && b.lines.length > 0 && b.lines.length <= 50,
    "请核对订单拆分",
  );
  let time = txt(b.time, 16),
    ms = local(time);
  valid(
    Number.isFinite(ms) &&
      new Date(ms + 288e5).toISOString().slice(0, 16) === time,
    "请填写北京时间",
  );
  let platform,
    used = new Set();
  let lines = b.lines.map((x) => {
    let r = find(d.publications, x.publication);
    check(hasAccount(d, u, r.account));
    let draft = find(d.versions, find(d.releases, r.release).version).draft;
    platform ??= draft.platform;
    let sku = find(d.skus, x.sku);
    valid(
      !used.has(JSON.stringify([r.id, sku.id])) && platform === draft.platform,
      "发布和款式重复或平台不一致",
    );
    used.add(JSON.stringify([r.id, sku.id]));
    let amount = integer(x.amount),
      back = integer(x.refund);
    valid(
      amount > 0 &&
        back <= amount &&
        ms >= Math.floor(local(r.time) / 60000) * 60000 &&
        ms - local(r.time) <= 168 * 36e5,
      "金额或退款不合理，或下单不在发布后七日内",
    );
    return {
      sku: sku.id,
      publication: r.id,
      amount,
      refund: back,
      account: r.account,
      release: r.release,
    };
  });
  valid(
    lines.reduce((n, l) => n + l.amount, 0) === total &&
      lines.reduce((n, l) => n + l.refund, 0) === refund,
    "拆分金额与订单或退款合计不符",
  );
  let list = (d.settings.orderBook ??= []);
  let old = list.find(
    (x) => x.number === number && x.platform === platform && !x.superseded,
  );
  if (old) {
    check(old.lines.every((l) => hasAccount(d, u, l.account)));
    check(old.id === b.previous, "订单已登记或已修订，请核对最新记录", 409);
    old.superseded = id;
  } else valid(!b.previous, "修订时不能更改平台或单号");
  list.push({
    id,
    number,
    total,
    refund,
    flow,
    method,
    time,
    platform,
    lines,
    at,
    by,
    currency: "CNY",
    previous: old?.id,
    reason: old ? txt(b.reason) : null,
  });
  return { id };
}
function evaluate(k, arr) {
  let rows = arr.filter(
    (x) => x.values[k.left] != null && (!k.right || x.values[k.right] != null),
  );
  let sum = (key) =>
    key === "deals"
      ? new Set(rows.flatMap((x) => x.orders)).size
      : rows.reduce((n, x) => n + x.values[key], 0);
  let a = sum(k.left),
    b = k.right ? sum(k.right) : null;
  let reason = !rows.length
    ? "缺少同口径数据"
    : b === 0 && ["倍数", pct].includes(k.op)
      ? "分母为零"
      : "";
  return {
    count: rows.length,
    left: rows.length ? a : null,
    right: rows.length ? b : null,
    reason,
    value: reason
      ? null
      : k.op === "合计"
        ? a
        : k.op === "差额"
          ? a - b
          : (k.op === pct ? a * 100 : a) / b,
  };
}
export function observations(d, r, k) {
  let required = [k.left, k.right].filter((x) => x && !orderFields.includes(x));
  let ranked = d.snapshots
    .filter(
      (x) =>
        x.publication === r.id &&
        !x.withdrawn &&
        x.flow === k.flow &&
        x.window === k.window &&
        (x.source === k.source || k.source === "自动择源"),
    )
    .sort(
      (a, b) =>
        priority.indexOf(a.source) - priority.indexOf(b.source) ||
        b.revision - a.revision,
    );
  const snap =
    ranked.find((s) => required.every((field) => s.values[field] != null)) ||
    ranked[0];
  let v = find(d.versions, find(d.releases, r.release).version),
    p = v.draft;
  let rows = new Map();
  function row(sku) {
    if (!rows.has(sku))
      rows.set(sku, {
        publication: r.id,
        account: r.account,
        platform: p.platform,
        project: r.project,
        version: v.number,
        sku,
        values: {},
        orders: [],
      });
    return rows.get(sku);
  }
  let a = row(p.sku);
  if (snap) {
    a.values = { ...snap.values };
    a.snapshot = snap.id;
  }
  for (let order of d.settings.orderBook || []) {
    if (
      order.superseded ||
      order.flow !== k.flow ||
      local(order.time) - local(r.time) > windows[k.window] * 36e5
    )
      continue;
    for (let l of order.lines.filter((x) => x.publication === r.id)) {
      let target = row(l.sku),
        m = target.values;
      target.orders.push(order.id);
      m.attributed = (m.attributed || 0) + l.amount;
      m.returns = (m.returns || 0) + l.refund;
      m.net = m.attributed - m.returns;
      m.deals = target.orders.length;
    }
  }
  return [...rows.values()];
}
function combine(rows) {
  let by = new Map();
  for (let row of rows) {
    if (!by.has(row.publication))
      by.set(row.publication, { ...row, values: {}, orders: [] });
    let t = by.get(row.publication);
    t.orders.push(...row.orders);
    for (let [k, v] of Object.entries(row.values))
      t.values[k] = (t.values[k] || 0) + v;
  }
  return [...by.values()];
}
export function rollup(k, rows) {
  let groups = {};
  for (let key of ["account", "sku", "platform", "project", "publication"]) {
    let bins = new Map();
    for (let x of rows) {
      if (!bins.has(x[key])) bins.set(x[key], []);
      bins.get(x[key]).push(x);
    }
    groups[key] = [...bins].map(([id, items]) => ({
      id,
      ...evaluate(k, key === "sku" ? items : combine(items)),
      detail: items.map((x) => ({
        ...x,
        values: undefined,
        ...evaluate(k, [x]),
        left: x.values[k.left] ?? null,
        right: x.values[k.right] ?? null,
      })),
    }));
  }
  return { total: evaluate(k, combine(rows)), groups };
}
export function kpiValue(d, r, k) {
  return evaluate(k, combine(observations(d, r, k))).value;
}
export function results(d, u) {
  let s = d.settings;
  if (!ops(u)) {
    delete s.orderBook;
    delete s.kpis;
    delete s.fields;
    return;
  }
  s.orderBook = (s.orderBook || []).filter((o) =>
    o.lines.every((l) => hasAccount(d, u, l.account)),
  );
  d.measures = measures(d);
  d.attribution = (s.kpis || []).map((k) => ({
    id: k.id,
    ...rollup(
      k,
      d.publications.flatMap((r) => observations(d, r, k)),
    ),
  }));
}
