// 按实际发布的锁定版本计算，跨窗口和修订绝不相加。
import { kpiValue } from "./attribution.mjs";
const day = 86400000;
export function matureRows(d, now = Date.now()) {
  let snaps = new Map(),
    paid = new Set();
  for (const order of d.settings?.orderBook || [])
    if (!order.superseded && order.flow !== "自然")
      for (const line of order.lines) paid.add(line.publication);
  for (let s of d.snapshots) {
    if (s.withdrawn) continue;
    if (s.flow !== "自然" || s.values.adCost > 0) paid.add(s.publication);
    if (s.window !== "7d" || s.flow !== "自然") continue;
    let prior = snaps.get(s.publication);
    let priority = ["模拟平台", "人工", "CSV"];
    if (
      !prior ||
      priority.indexOf(s.source) < priority.indexOf(prior.source) ||
      (s.source === prior.source && s.revision > prior.revision)
    )
      snaps.set(s.publication, s);
  }
  let releases = new Map(d.releases.map((r) => [r.id, r.version])),
    versions = new Map(d.versions.map((v) => [v.id, v.draft]));
  let out = [],
    seen = new Set();
  for (let r of d.publications) {
    let t = Date.parse(r.time.length === 16 ? r.time + "+08:00" : r.time);
    let v = versions.get(releases.get(r.release));
    if (!v || !(now - t >= 7 * day)) continue;
    let key = JSON.stringify([v.platform, r.account, r.external]);
    if (seen.has(key)) continue;
    seen.add(key);
    let date = new Date(t + 8 * 3600000);
    date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
    let s = snaps.get(r.id),
      m = s?.values;
    let rate =
      m?.exposure > 0 && m.clicks != null ? m.clicks / m.exposure : null;
    let pass =
      v.goal === "商品点击率" && v.threshold != null && rate != null
        ? m.clicks * 10000 >= m.exposure * v.threshold
        : null;
    if (v.kpi) {
      let value = kpiValue(d, r, v.kpi);
      pass =
        value == null || v.threshold == null
          ? null
          : v.kpi.direction === "至少"
            ? value >= v.threshold / 100
            : value <= v.threshold / 100;
    }
    out.push({
      custom: !!v.kpi,
      metric: v.kpi
        ? v.kpi.name +
          " v" +
          v.kpi.version +
          " · " +
          v.kpi.window +
          " · " +
          v.kpi.flow
        : null,
      id: r.id,
      week: date.toISOString().slice(0, 10),
      platform: v.platform,
      account: r.account,
      format: v.format,
      sku: v.sku,
      paid: !!r.paid || paid.has(r.id),
      rate,
      pass,
    });
  }
  return out;
}
export function scoreFor(rows, t, w) {
  let matching = rows.filter(
    (x) =>
      !x.custom &&
      !x.paid &&
      x.sku === t.sku &&
      x.pass != null &&
      (t.control
        ? x.account === t.control.account
        : !w || x.platform === w.platform),
  );
  let identities = new Set(
    matching.map((x) => JSON.stringify([x.account, x.format])),
  );
  if (identities.size !== 1 || matching.length < 5) return null;
  return {
    account: matching[0].account,
    format: matching[0].format,
    n: matching.length,
    value: (matching.filter((x) => x.pass).length * 100) / matching.length,
  };
}
export function weeks(rows) {
  let groups = new Map();
  for (let x of rows) {
    let key = [
      x.week,
      x.platform,
      x.format,
      x.paid ? "含投流" : "自然",
      x.metric,
    ]
      .filter(Boolean)
      .join(" · ");
    if (!groups.has(key))
      groups.set(key, { key, total: 0, eligible: 0, passed: 0 });
    let g = groups.get(key);
    g.total++;
    if (x.pass != null) g.eligible++;
    if (x.pass) g.passed++;
  }
  return [...groups.values()].sort((a, b) => b.key.localeCompare(a.key));
}
