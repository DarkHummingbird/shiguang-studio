import { check, valid, day, date, hash, uid, find } from "./db.mjs";
import { ops, skuOK, txt, adopt, allowed } from "./core.mjs";
import { resolveProfile } from "./workspace.mjs";
import { hasAccount } from "./permissions.mjs";
import { baseline } from "./providers.mjs";
import { budget } from "./production.mjs";
import { routine, followMetrics } from "./flow.mjs";
import { sevenDay, hypothesis } from "./diagnose.mjs";
import { inspectProject } from "./review.mjs";
import { contract } from "./runtime.mjs";
import { validDay } from "./audit.mjs";
import { z } from "zod";

const channels = ["抖音", "小红书"],
  version = "local-rules/1",
  ms = 86400000;
const target = z.object({
  account: z.string().min(1),
  count: z.number().int().min(1).max(8),
});
const input = z
  .object({
    goal: z.string().trim().min(1).max(300),
    sku: z.string(),
    owner: z.string(),
    due: z.string().regex(/^\d{4}-\d\d-\d\d$/),
    limit: z.number().int().min(0).max(100000000),
    targets: z.array(target).min(1).max(2),
    days: z.union([z.literal(7), z.literal(30)]),
    watched: z.boolean(),
  })
  .strict();
function parse(schema, data) {
  let result = schema.safeParse(data);
  valid(result.success, "请检查账号、数量、预算、日期和所选方向");
  return result.data;
}
export function allocate(total, count) {
  valid(
    Number.isSafeInteger(total) &&
      total >= 0 &&
      Number.isInteger(count) &&
      count > 0 &&
      count <= 8,
    "预算或数量无效",
  );
  return Array.from(
    { length: count },
    (_, i) => Math.floor(total / count) + (i < total % count ? 1 : 0),
  );
}
function productHint(d, q) {
  const hits = d.products.filter(
    (g) =>
      !g.off &&
      (q.includes(g.name) ||
        (g.name.length > 3 && q.includes(g.name.slice(-4)))),
  );
  return hits.length === 1 ? hits[0] : null;
}
function interpret(d, q) {
  const text = q.normalize("NFKC").replace(/\s/g, "");
  const num = (v) =>
    /^\d+$/.test(v) ? Number(v) : "零一二三四五六七八九十".indexOf(v);
  const amount = text.match(
    /(?:预算|上限)(?:为|是|约|[:¥￥])*(\d+(?:\.\d{1,2})?)(?![.\d万千百])/,
  );
  const counts = channels.map((name, i) => {
    const unit = i ? "篇|条|份" : "条|个|份";
    const n = "(\\d+|[一二三四五六七八九十])";
    let match =
      text.match(
        new RegExp(
          name +
            "(?:短视频|视频|图文|笔记|各|做|出|发|制作|[:])*" +
            n +
            "(?:" +
            unit +
            ")",
        ),
      ) || text.match(new RegExp(n + "(?:" + unit + ")" + name));
    return match ? num(match[1]) : 0;
  });
  const start = Date.parse(day()),
    weekday = new Date(start).getUTCDay() || 7;
  return {
    kind:
      counts.some(Boolean) || amount || /制作|建稿|推广|策划/.test(text)
        ? "计划"
        : "问数",
    counts,
    limit: amount ? Math.round(+amount[1] * 100) : null,
    product: productHint(d, text)?.id,
    days: /30天|三十天|一个月/.test(text) ? 30 : 7,
    watched: /关注|竞品/.test(text),
    due: new Date(start + (/下周/.test(text) ? 14 - weekday : 7) * ms)
      .toISOString()
      .slice(0, 10),
  };
}
// No tool inputs are taken from comments, titles or transcripts.
function intelligence(d, { product, days, watched, platform, keyword = "" }) {
  const until = Date.now(),
    since = until - days * ms;
  const watch = new Set(
    d.watch.filter((a) => a.on).map((a) => a.platform + "/" + a.name),
  );
  const source = new Map();
  for (const s of d.sources)
    if (!source.has(s.work)) source.set(s.work, s.kind);
  const items = d.works
    .filter(
      (w) =>
        source.has(w.id) &&
        Date.parse(w.time) >= since &&
        Date.parse(w.time) <= until &&
        (!product ||
          w.product === product ||
          (!w.product && w.title.includes(find(d.products, product).name))) &&
        (!platform || w.platform === platform) &&
        (!watched || watch.has(w.platform + "/" + w.author)) &&
        (!keyword || (w.title + w.author).includes(keyword)),
    )
    .map((w) => ({
      id: w.id,
      platform: w.platform,
      title: w.title,
      author: w.author,
      time: w.time,
      source: source.get(w.id),
      value: w.interactions24h,
      ...baseline(w),
    }))
    .sort(
      (a, b) =>
        (b.ratio ?? -1) - (a.ratio ?? -1) ||
        Date.parse(b.time) - Date.parse(a.time),
    );
  return {
    at: new Date(until).toISOString(),
    days,
    watched,
    platform,
    keyword,
    total: items.length,
    items: items.slice(0, 12),
    contrasts: channels.flatMap((platform) =>
      items
        .filter(
          (w) => w.platform === platform && w.ratio != null && w.ratio < 1,
        )
        .slice(-1),
    ),
  };
}
export function askTeam(d, u, b) {
  check(ops(u));
  contract(d, "intel", { id: "F3" });
  valid(!d.settings.paused, "团队已暂停执行");
  const q = txt(b.goal, 300),
    intent = interpret(d, q);
  if (intent.kind === "计划") return { intent };
  valid(
    /关注|竞品|表现|互动|热点|作品|查询|关键词|作者|账号|排行|对比/.test(q) &&
      !/发布|付款|发帖|批准|预算|销量|销售额|成交额|退款|订单|转化率/.test(q),
    "问数仅支持作品互动和关注账号表现。经营指标请进入运营分析",
  );
  const period = q.normalize("NFKC").match(/(\d+)\s*天/);
  valid(
    !period || [7, 30].includes(+period[1]),
    "查询周期请选择近 7 天或 30 天",
  );
  const single = channels.filter((c) => q.includes(c));
  const keyword =
    q.match(/(?:关键词|账号名)[：:]\s*([^，。？\s]+)/)?.[1] ||
    d.watch.find((a) => q.includes(a.name))?.name ||
    "";
  const report = intelligence(d, {
    ...intent,
    keyword,
    platform: single.length === 1 ? single[0] : undefined,
  });
  return {
    intent,
    report,
    product: d.products.find((g) => g.id === intent.product)?.name,
  };
}
function dependencies(d, u, r) {
  const sku = find(d.skus, r.sku),
    product = find(d.products, sku.product),
    owner = find(d.members, r.owner);
  valid(skuOK(d, sku), "请先补齐商品事实、证据与有效期");
  valid(
    !owner.disabled && ["制作", "运营", "负责人"].includes(owner.role),
    "请指定有效制作负责人",
  );
  valid(validDay(r.due) && r.due >= day(), "截止日已过，请重新制定计划");
  valid(r.limit <= budget(d).free, "总额超过品牌当前可用预算");
  const seen = new Set();
  const accounts = r.targets.map((t) => {
    const a = find(d.accounts, t.account);
    check(
      hasAccount(d, u, a.id) && hasAccount(d, owner, a.id),
      "运营或制作人没有该账号权限",
    );
    valid(
      !a.expired && channels.includes(a.platform) && !seen.has(a.platform),
      "同一平台请选择一个可用账号",
    );
    valid(
      !d.settings.pilot || d.settings.pilot === a.id,
      "账号不在当前试点范围",
    );
    seen.add(a.platform);
    return {
      id: a.id,
      name: a.name,
      platform: a.platform,
      profile: resolveProfile(d, { account: a.id, sku: sku.id }),
    };
  });
  valid(
    r.targets.reduce((n, t) => n + t.count, 0) <= 8,
    "一份任务最多 8 条内容",
  );
  const asset = d.assets.find((a) => a.id === sku.image);
  return {
    sku,
    product,
    accounts,
    asset,
    signature: hash([
      sku,
      product,
      accounts,
      asset?.sha,
      asset?.revoked,
      asset?.archived,
      asset?.until,
      asset?.right,
    ]),
  };
}
const angles = [
  "第一次使用",
  "核对规格",
  "场景演示",
  "常见误区",
  "读懂标签",
  "使用边界",
  "购买前问答",
  "一步复习",
];
function recentEvidence(d, account, sku) {
  const versions = new Map(d.versions.map((v) => [v.id, v.draft]));
  const releases = new Map(
    d.releases.map((r) => [r.id, versions.get(r.version)]),
  );
  const prior = d.publications
    .filter(
      (r) =>
        r.account === account &&
        !r.paid &&
        !r.promotion &&
        releases.get(r.release)?.sku === sku,
    )
    .sort((a, b) => Date.parse(b.time) - Date.parse(a.time));
  const series = new Map();
  for (const s of d.snapshots)
    if (s.flow === "自然" && s.window === "7d" && !s.withdrawn) {
      if (!series.has(s.publication)) series.set(s.publication, []);
      series.get(s.publication).push(s);
    }
  for (const r of prior) {
    const snap = sevenDay(series.get(r.id) || [], r.id);
    if (!(snap?.values.exposure > 0) || snap.values.clicks == null) continue;
    const h = hypothesis(releases.get(r.release), snap);
    return {
      publication: r.id,
      snapshot: snap.id,
      revision: snap.revision,
      rate: h.rate,
      suggestion: h.hypothesis,
    };
  }
}
function strategy(d, r, deps, report) {
  const { sku: s, product: g, asset, accounts } = deps;
  const rows = [];
  for (const [idx, t] of r.targets.entries()) {
    const a = accounts[idx],
      video = a.platform === channels[0];
    const ranked = report.items.filter((w) => w.platform === a.platform);
    const prior = recentEvidence(d, a.id, s.id);
    for (let i = 0; i < t.count; i++) {
      const ref = ranked.length
        ? ranked[i % ranked.length]
        : report.items[i % Math.max(1, report.items.length)];
      const contrast = report.contrasts.find(
        (w) => w.platform === a.platform && w.id !== ref?.id,
      );
      const angle = angles[i],
        name = g.name.slice(0, 32);
      const test =
        ref?.ratio != null
          ? ref.author + " 的 24h 互动为自身同期中位数 " + ref.ratio + " 倍"
          : "缺少可比基线，先用商品证据验证";
      const proof = s.proof.slice(0, 55),
        fact = s.fact.slice(0, 60);
      const ask = [
        "第一次用" + name + "，从哪开始？",
        s.name + " 怎么认？",
        "什么时候用" + name + "？",
        "这一步容易做错吗？",
        "背标里先看哪一行？",
        "哪些情况需要先核对？",
        "选" + name + "前先问什么？",
        "用一句话记住" + name,
      ][i];
      const focus = [
        "先看使用方法",
        "认准" + s.name,
        "先看适用场景",
        "常见误区，先核实用法",
        "拿起包装看说明",
        "先看限制条件",
        "购买前先看规格",
        "记住这一步",
      ][i];
      const closing = (
        a.profile.values.ending ||
        g.limit ||
        "请按包装上的说明使用"
      ).slice(0, 160);
      const opening = (a.profile.values.opening || "").slice(0, 45);
      const lead = opening ? opening + " · " : "";
      const proofOpening = video ? focus : "核对清单｜" + focus;
      rows.push({
        key: a.id + "-" + (i + 1),
        account: a.id,
        platform: a.platform,
        angle,
        ref: ref?.id,
        reason: test + "。本款依据为 " + proof,
        prior,
        contrast:
          ref?.platform === a.platform && ref.ratio > 1 ? contrast : undefined,
        counter: !ref
          ? "只有商品依据，先做小样"
          : ref.platform !== a.platform
            ? "跨平台参考，不能直接推断本端表现"
            : ref.ratio == null
              ? "同期样本不足，不判定增长"
              : ref.ratio <= 1
                ? "该作品未超过自身基线，优先验证其他切入点"
                : "高互动不代表购买意愿，先检查同账号的商品点击率",
        missing:
          !asset || !allowed(asset, { sku: s.id, platform: a.platform })
            ? "需补充该平台可用的规格原图"
            : "",
        choices: [
          {
            label: "问题切入",
            title: (video ? "" : "选购笔记｜") + ask,
            parts: [
              (lead + ask).slice(0, 160),
              (focus + " · " + fact).slice(0, 160),
              closing,
            ],
            why: "适合首次接触商品的人，先回答一个具体问题",
          },
          {
            label: "证据切入",
            title: name + " · " + angle + "｜" + focus,
            parts: [
              (lead + proofOpening).slice(0, 160),
              proof + " · " + fact,
              closing,
            ],
            why: "先展示核对依据，减少只讲结论的风险",
          },
        ],
      });
    }
  }
  return rows;
}
function compose(d, u, m, item, choice, cap) {
  const c = item.choices[choice];
  const t = {
    id: uid(),
    title: c.title,
    sku: m.spec.sku,
    created: date(),
    creator: u.name,
    status: "候选",
    works: item.ref ? [item.ref] : [],
    reason: c.why + "。" + item.reason,
    counter: item.counter,
    angle: item.angle,
  };
  d.topics.push(t);
  const result = adopt(d, u, {
    topic: t.id,
    accounts: [item.account],
    variant: "推广 · " + item.angle + " · " + c.label,
    owner: m.spec.owner,
    budget: cap,
    due: m.spec.due,
    mode: item.platform === "抖音" ? "商品演示" : "图文教程",
  });
  valid(
    result.ids.length === 1 && !result.errors.length,
    "创建失败，请核对目标账号",
  );
  const p = find(d.projects, result.ids[0]);
  p.mission = m.id;
  p.missionLimit = cap;
  p.missionItem = item.key;
  p.parts.forEach((part, i) => {
    part.text = txt(c.parts[i], 160);
  });
  // Internal ranking rationale remains on the topic, never in the public caption.
  p.body = p.parts.map((part) => part.text).join("\n");
  if (item.missing)
    p.parts.forEach((s) => {
      s.asset = null;
    });
  const issues = inspectProject(d, p);
  let run;
  if (!issues.length)
    run = routine(d, u, { action: "resumeFlow", id: p.id, rev: p.rev });
  return {
    key: item.key,
    choice,
    cap,
    project: p.id,
    revision: p.rev,
    checks: issues.length,
    job: run?.job,
    reason: issues[0]?.why || run?.reason,
  };
}
function trace(m, role, tool, actor, started, result) {
  m.log.push({
    role,
    tool,
    actor,
    at: date(),
    elapsed: Math.round(performance.now() - started),
    version,
    cost: 0,
    result,
  });
}
export function dispatch(d, u, b) {
  if (
    ![
      "missionPlan",
      "missionStart",
      "missionCancel",
      "missionExperiment",
    ].includes(b.action)
  )
    return;
  check(ops(u));
  const started = performance.now();
  if (b.action === "missionCancel" || b.action === "missionStart") {
    const m = find(d.missions, b.id);
    check(m.spec.targets.every((t) => hasAccount(d, u, t.account)));
    check(m.rev === b.rev && m.state === "待确认", "方案已处理，请刷新", 409);
    if (b.action === "missionCancel") {
      m.state = "已取消";
      m.rev++;
      trace(m, "运营总控", "取消", u.name, started, "未执行");
      return { id: m.id };
    }
  }
  valid(!d.settings.paused && !d.settings.modelsOff, "团队已暂停执行");
  if (b.action === "missionExperiment") {
    const m = find(d.missions, b.id),
      r = find(d.publications, b.publication);
    check(
      m.spec.targets.every((t) => hasAccount(d, u, t.account)) &&
        hasAccount(d, u, r.account) &&
        m.outputs.some((o) => o.project === r.project),
    );
    const s = sevenDay(d.snapshots, r.id);
    check(
      s &&
        s.id === b.snapshot &&
        s.values.exposure > 0 &&
        s.values.clicks != null,
      "数据已更新，请刷新后重试",
      409,
    );
    contract(d, "analysis", m);
    followMetrics(d, r.id, true);
    const t = d.topics.find(
      (x) =>
        x.parent === r.id &&
        x.loop &&
        !x.withdrawn &&
        x.status === "候选" &&
        x.observation?.snapshot === s.id,
    );
    valid(t, "检查商品证据或已处理的对照选题");
    if (!m.log.some((x) => x.snapshot === s.id)) {
      trace(
        m,
        "复盘助手",
        "创建单变量对照",
        u.name,
        started,
        "发布 #" + r.id + " · " + t.hypothesis,
      );
      m.log.at(-1).snapshot = s.id;
    }
    return { id: t.id };
  }
  if (b.action === "missionPlan") {
    const r = parse(input, b.spec);
    const deps = dependencies(d, u, r);
    const m = {
      id: uid(),
      by: u.id,
      created: date(),
      state: "待确认",
      rev: 1,
      spec: r,
      signature: deps.signature,
      evidence: {
        sku: deps.sku.id,
        revision: deps.sku.rev,
        proof: deps.sku.proof,
        fact: deps.sku.fact,
        asset: deps.asset?.sha,
      },
      version,
      log: [],
      outputs: [],
    };
    contract(d, "intel", { id: "F3" });
    trace(
      m,
      "运营总控",
      "拆解约束",
      u.name,
      started,
      "上限 ¥" + (r.limit / 100).toFixed(2),
    );
    const read = performance.now();
    m.report = intelligence(d, { ...r, product: deps.product.id });
    trace(m, "情报助手", "检索授权作品", u.name, read, m.report.total + " 条");
    const plan = performance.now();
    contract(d, "analysis", m);
    m.items = strategy(d, r, deps, m.report);
    trace(
      m,
      "策划助手",
      "比较商品依据与选题",
      u.name,
      plan,
      m.items.length + " 份备选",
    );
    d.missions.push(m);
    return { id: m.id };
  }
  const m = find(d.missions, b.id);
  contract(d, "analysis", m);
  contract(d, "media", m);
  const selected = parse(
    z
      .array(
        z
          .object({
            key: z.string(),
            choice: z.union([z.literal(0), z.literal(1)]),
          })
          .strict(),
      )
      .min(1)
      .max(8),
    b.selected,
  );
  const picks = new Map(selected.map((o) => [o.key, o.choice]));
  const list = m.items.filter((i) => picks.has(i.key));
  valid(list.length === selected.length, "存在重复或未知分项");
  const deps = dependencies(d, u, m.spec);
  check(
    m.signature === deps.signature &&
      m.version === version &&
      list.every(
        (item) =>
          !item.prior ||
          sevenDay(d.snapshots, item.prior.publication)?.id ===
            item.prior.snapshot,
      ),
    "商品资料、偏好或复盘依据变更，请重新预览",
    409,
  );
  const caps = allocate(m.spec.limit, list.length);
  trace(m, "运营总控", "人工确认", u.name, started, list.length + " 份");
  const composing = performance.now();
  m.outputs = list.map((row, i) =>
    compose(d, u, m, row, picks.get(row.key), caps[i]),
  );
  trace(
    m,
    "创作助手",
    "分镜与项目入队",
    u.name,
    composing,
    m.outputs.filter((o) => o.job).length + " 份进入合成",
  );
  trace(
    m,
    "审片助手",
    "建稿预检",
    u.name,
    started,
    m.outputs.filter((o) => o.checks).length + " 份需修正",
  );
  m.state = "已执行";
  m.rev++;
  return { id: m.id, ids: m.outputs.map((o) => o.project) };
}
// Bind diagnoses only to their current, non-withdrawn natural seven-day snapshot.
export function missionView(d, u) {
  if (!ops(u)) {
    d.missions = [];
    return;
  }
  const pubs = new Map(d.publications.map((r) => [r.id, r])),
    projects = new Map(d.projects.map((p) => [p.id, p]));
  if (!d.missions.length) return;
  const observations = new Map(),
    drafts = new Map((d.versions || []).map((v) => [v.id, v.draft])),
    releases = new Map(
      (d.releases || []).map((r) => [r.id, drafts.get(r.version)]),
    );
  for (const s of d.snapshots)
    if (!s.withdrawn) {
      if (!observations.has(s.publication)) observations.set(s.publication, []);
      observations.get(s.publication).push(s);
    }
  const groups = new Map(),
    byProject = new Map();
  const key = (r, p) =>
    JSON.stringify([r.account, p.platform, p.sku, !!r.promotion, !!r.paid]);
  for (const r of pubs.values()) {
    const p = releases.get(r.release) || projects.get(r.project),
      s = sevenDay(observations.get(r.id) || [], r.id);
    if (!p) continue;
    if (!byProject.has(r.project)) byProject.set(r.project, []);
    byProject.get(r.project).push(r);
    if (
      !s ||
      s.publication !== r.id ||
      s.window !== "7d" ||
      s.flow !== "自然" ||
      !s.values.exposure ||
      s.values.clicks == null
    )
      continue;
    const k = key(r, p);
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push({ r, s, rate: s.values.clicks / s.values.exposure });
  }
  const windows = new Map();
  for (const s of d.snapshots.filter((x) => !x.withdrawn)) {
    if (!windows.has(s.publication)) windows.set(s.publication, new Set());
    if (s.flow === "自然") windows.get(s.publication).add(s.window);
  }
  for (const m of d.missions) {
    let spent = 0,
      held = 0;
    for (const o of m.outputs) {
      let p = projects.get(o.project);
      if (!p) continue;
      const costs = budget(d, p);
      spent += costs.spent;
      held += costs.held;
      o.records = (byProject.get(p.id) || []).map((r) => {
        let group = groups.get(key(r, releases.get(r.release) || p)) || [],
          today = group.find((x) => x.r.id === r.id);
        let row = {
          id: r.id,
          external: r.external,
          promotion: r.promotion,
          paid: r.paid,
          windows: [...(windows.get(r.id) || [])],
        };
        if (!today) return row;
        let peers = group
          .filter(
            (x) => x !== today && Date.parse(x.r.time) < Date.parse(r.time),
          )
          .map((x) => x.rate)
          .sort((a, b) => a - b);
        let n = peers.length;
        return {
          ...row,
          source: today.s.source,
          snapshot: today.s.id,
          revision: today.s.revision,
          rate: today.rate,
          clicks: today.s.values.clicks,
          exposure: today.s.values.exposure,
          count: n,
          median:
            n >= 3
              ? (peers[Math.floor((n - 1) / 2)] + peers[Math.floor(n / 2)]) / 2
              : null,
          hypothesis: hypothesis(releases.get(r.release) || p, today.s)
            .hypothesis,
          actionable: !d.topics.some(
            (t) =>
              t.loop &&
              t.parent === r.id &&
              !t.withdrawn &&
              t.status !== "候选",
          ),
        };
      });
    }
    m.cost = { spent, held };
  }
  d.missions.sort((a, b) => b.created.localeCompare(a.created));
}
