import { discover, followMetrics } from "./flow.mjs";
import { uid, check, valid, day, find, date, hash } from "./db.mjs";
import { admin, integer, txt, ops, skuOK } from "./core.mjs";
import { budget } from "./production.mjs";
import { baseline } from "./providers.mjs";
import { experimentResult } from "./publishing.mjs";
import { limitView } from "./permissions.mjs";
import { enrich } from "./intel.mjs";
import { z } from "zod";
const rule = z.object({
  name: z.string().trim().min(1).max(60),
  trigger: z.enum(["竞品异常", "晨间简报", "素材到期", "发布后回收", "周复盘"]),
  keyword: z.string().max(80),
  platform: z.enum(["全部", "抖音", "小红书"]),
  minimum: z.number().int().nonnegative(),
  task: z.enum([
    "站内通知",
    "模拟文本分析",
    "整理候选选题",
    "生成待确认周计划",
    "复盘并生成对照",
  ]),
  cap: z.number().int().nonnegative(),
  quiet: z.number().int().min(0).max(23),
  resume: z.number().int().min(0).max(23),
  stop: z.number().int().min(1).max(5000),
  to: z.string(),
  until: z.string().regex(/^\d{4}-\d\d-\d\d$/),
});
function matches(d, r, now) {
  let local = new Date(now + 28800000),
    today = local.toISOString().slice(0, 10),
    rows = [];
  if (r.trigger === "素材到期")
    rows = d.assets
      .filter(
        (a) =>
          !a.revoked &&
          !a.archived &&
          a.until <=
            new Date(now + 3 * 864e5 + 288e5).toISOString().slice(0, 10),
      )
      .map((a) => ({
        id: a.id + a.until,
        title: a.name + " · " + a.until,
        platform: a.platform,
      }));
  else if (r.trigger === "发布后回收")
    rows = d.snapshots
      .filter((s) => !s.withdrawn)
      .map((s) => ({
        id: s.id,
        publication: s.publication,
        window: s.window,
        flow: s.flow,
        title: "发布 " + s.publication + " · " + s.window + " · " + s.flow,
        platform: find(d.accounts, find(d.publications, s.publication).account)
          .platform,
      }));
  else if (r.trigger === "周复盘" || r.trigger === "晨间简报") {
    let weekly = r.trigger === "周复盘";
    if (weekly)
      local.setUTCDate(local.getUTCDate() - ((local.getUTCDay() + 6) % 7));
    rows = [
      {
        id: weekly ? local.toISOString().slice(0, 10) : today,
        title:
          r.trigger +
          " · " +
          d.projects.length +
          " 项目，" +
          d.publications.length +
          " 发布，" +
          d.snapshots.length +
          " 份快照",
        platform: "全部",
      },
    ];
  } else
    rows = d.works
      .filter(
        (w) =>
          w.interactions24h >= r.minimum &&
          baseline(w).ratio >= 2 &&
          d.watch.some(
            (a) => a.on && a.name === w.author && a.platform === w.platform,
          ),
      )
      .map((w) => ({
        id: w.id,
        work: w.id,
        title: w.title + " · 同期 " + baseline(w).ratio + " 倍",
        platform: w.platform,
      }));
  return rows.filter(
    (x) =>
      (r.task !== "复盘并生成对照" ||
        (x.flow === "自然" && x.window === "7d")) &&
      (r.platform === "全部" ||
        x.platform === "全部" ||
        r.platform === x.platform) &&
      (!r.keyword ||
        r.keyword
          .split(/[，,]/)
          .some((k) => k.trim() && x.title.includes(k.trim()))),
  );
}
const price = (r) => (r.task === "模拟文本分析" ? 5 : 0);
function run(d, r, now) {
  let local = new Date(now + 288e5),
    h = local.getUTCHours(),
    today = local.toISOString().slice(0, 10);
  r.next = now + 3600000;
  if (r.until < today) {
    r.on = false;
    r.reason = "到期停用";
    return;
  }
  if (
    r.quiet <= r.resume
      ? h >= r.quiet && h < r.resume
      : h >= r.quiet || h < r.resume
  )
    return;
  if (r.trigger === "晨间简报" && h < 8) return;
  let spent = d.runs
    .filter((x) => x.rule === r.id && x.day === today)
    .reduce((n, x) => n + x.cost, 0);
  let seen = new Set(
    d.runs.filter((x) => x.rule === r.id).map((x) => x.target),
  );
  const notify = (text) =>
    d.alerts.push({ id: uid(), time: date(), to: r.to, text });
  let cost = price(r);
  for (let x of matches(d, r, now)) {
    if (seen.has(x.id)) continue;
    if (
      seen.size >= r.stop ||
      spent + cost > r.cap ||
      cost > budget(d).free ||
      (cost && d.settings.modelsOff)
    ) {
      r.reason = seen.size >= r.stop ? "达到停止数量" : "额度不足或模型已关闭";
      r.on = false;
      notify(r.name + " · " + r.reason + "，已暂停");
      break;
    }
    let text =
      r.name +
      " · " +
      x.title +
      (cost
        ? " · " +
          (x.work
            ? "高于同期，建议对比开场和商品展示时机"
            : "请核对授权及数据变化")
        : "");
    let member = d.members.find((m) => m.id === r.to && !m.disabled);
    if (!member) {
      r.reason = "接收人已停用";
      r.on = false;
      break;
    }
    if (r.task === "整理候选选题") {
      if (d.settings.routine?.on === false) {
        r.reason = "每日运营已暂停";
        r.on = false;
        break;
      }
      text +=
        " · 新增 " + discover(d, [find(d.works, x.work)], now) + " 条候选";
    }
    if (r.task === "复盘并生成对照") {
      if (x.window !== "7d" || x.flow !== "自然") continue;
      if (
        !d.settings.routine?.on ||
        !d.settings.routine.review ||
        !admin(member)
      ) {
        r.reason = "请启用每日复盘并指定负责人";
        r.on = false;
        break;
      }
      followMetrics(d, x.publication);
      text += d.topics.some(
        (t) => t.loop && !t.withdrawn && t.parent === x.publication,
      )
        ? " · 已核对实验建议"
        : " · 待补充有效指标";
    }
    if (r.task === "生成待确认周计划") {
      if (!ops(member)) {
        r.reason = "计划接收人权限已变更";
        r.on = false;
        break;
      }
      try {
        let result = automate(d, member, {
          action: "weekly",
          capacity: 7,
          start: today,
          owner: member.id,
        });
        text += " · " + find(d.weeks, result.id).entries.length + " 条待确认";
      } catch (e) {
        if (e.status !== 422) throw e;
        r.reason = e.message;
        return;
      }
    }
    d.runs.push({
      id: uid(),
      rule: r.id,
      version: r.version,
      target: x.id,
      day: today,
      at: date(),
      text,
      cost,
    });
    seen.add(x.id);
    spent += cost;
    notify(text);
    if (seen.size >= r.stop) {
      r.on = false;
      r.reason = "达到停止数量";
      break;
    }
  }
  r.last = date();
}
export function ruleTick(d, now = Date.now()) {
  for (let r of d.rules) if (r.on && r.next <= now) run(d, r, now);
}
const base = [30, 25, 20, 15, 10];
function strategy(d, u, b) {
  let before = d.settings.policy?.[b.sku] || {
    weights: base,
    until: "2099-12-31",
  };
  let id = uid(),
    entry = {
      id,
      sku: b.sku,
      at: date(),
      by: u.name,
      before,
      reason: txt(b.reason),
    };
  find(d.skus, b.sku);
  if (b.action === "rollback") {
    let old = find(d.policies, b.id);
    valid(
      old.sku === b.sku && before.id === old.id && !old.rollback,
      "只能回退当前生效版本",
    );
    entry.rollback = old.id;
    entry.after = { ...old.before, id };
  } else {
    let seen = new Set(),
      identity = new Set(),
      direction = 0;
    let evidence = d.experiments
      .filter((e) =>
        [...e.a, ...e.b].every(
          (i) =>
            find(
              d.versions,
              find(d.releases, find(d.publications, i).release).version,
            ).draft.sku === b.sku,
        ),
      )
      .sort(
        (a, b) =>
          (a.created || a.history[0].at).localeCompare(
            b.created || b.history[0].at,
          ) || a.id.localeCompare(b.id),
      )
      .slice(-2);
    valid(
      evidence.length === 2 &&
        evidence.map((x) => x.id).join(",") === b.rounds?.join(","),
      "请复核同款最近两轮实验",
    );
    valid(
      !d.policies.some(
        (p) => p.rounds?.map((r) => r.id).join(",") === b.rounds.join(","),
      ),
      "此两轮结果已应用，请等待新实验",
    );
    entry.rounds = evidence.map((e) => {
      let r = experimentResult(d, e);
      valid(
        r.status === "待人工复核" && r.sets.every((g) => g.rate !== null),
        "每组至少 5 条成熟可比作品",
      );
      let sign = Math.sign(r.sets[1].rate - r.sets[0].rate);
      valid(
        sign && (!direction || sign === direction),
        "两轮方向不一致或无差异",
      );
      direction = sign;
      for (let x of [...e.a, ...e.b]) {
        let p = find(d.publications, x),
          v = find(d.versions, find(d.releases, p.release).version).draft;
        valid(!seen.has(x), "两轮样本重复");
        seen.add(x);
        identity.add(
          JSON.stringify([
            p.account,
            p.paid ||
              d.snapshots.some(
                (s) =>
                  s.publication === x &&
                  !s.withdrawn &&
                  (s.flow !== "自然" || s.values.adCost > 0),
              ),
            Math.floor(
              new Date(
                Date.parse(p.time.length === 16 ? p.time + "+08:00" : p.time) +
                  288e5,
              ).getUTCHours() / 6,
            ),
            v.format,
            v.file
              ? find(d.assets, v.file).seconds
              : v.parts.reduce((n, s) => n + s.ms, 0) / 1000,
            e.source,
            e.window,
            e.flow,
            e.hypothesis,
          ]),
        );
      }
      return {
        id: e.id,
        hypothesis: e.hypothesis,
        source: e.source,
        a: e.a,
        b: e.b,
        result: r,
      };
    });
    valid(identity.size === 1, "两轮假设或口径不一致");
    let shift = integer(b.shift, 10) * (b.factor === "商品匹配" ? 1 : -1);
    valid(
      shift !== 0 &&
        ["商品匹配", "外部信号"].includes(b.factor) &&
        /^\d{4}-\d\d-\d\d$/.test(b.until) &&
        b.until >= day(),
      "调整范围或有效期错误",
    );
    let weights = [...(before.until >= day() ? before.weights : base)];
    weights[0] += shift;
    weights[1] -= shift;
    valid(Math.min(...weights) >= 5, "权重超出范围");
    entry.after = { weights, id, until: b.until };
  }
  d.settings.policy ??= {};
  d.settings.policy[b.sku] = entry.after;
  d.policies.push(entry);
  return { id };
}
export function automate(d, u, b) {
  if (b.action === "weekly") {
    check(ops(u));
    let capacity = integer(b.capacity, 30);
    valid(
      capacity &&
        /^\d{4}-\d\d-\d\d$/.test(b.start) &&
        Number.isFinite(Date.parse(b.start)),
      "请核对周期及产能",
    );
    let owner = find(d.members, b.owner);
    valid(!owner.disabled, "负责人已停用");
    valid(["运营", "负责人", "制作"].includes(owner.role), "负责人无制作权限");
    let copy = structuredClone(d);
    limitView(copy, u);
    enrich(copy);
    let entries = copy.topics
      .filter((t) => t.hasSource && !t.blocked && t.status === "候选")
      .sort(
        (a, b) =>
          Number(!!b.pinned) - Number(!!a.pinned) ||
          b.score - a.score ||
          a.id.localeCompare(b.id),
      )
      .slice(0, capacity)
      .map((t, i) => ({
        topic: t.id,
        title: t.title,
        score: t.score,
        weights: t.weights,
        day: new Date(
          Date.parse(b.start) + Math.floor((i * 7) / capacity) * 864e5,
        )
          .toISOString()
          .slice(0, 10),
      }));
    valid(entries.length, "暂无可编排的候选");
    let row = {
      id: uid(),
      entries,
      start: b.start,
      capacity,
      owner: b.owner,
      at: date(),
    };
    d.weeks.push(row);
    return { id: row.id };
  }
  if (
    ![
      "rulePreview",
      "ruleSave",
      "ruleToggle",
      "ruleNow",
      "industry",
      "strategy",
      "rollback",
    ].includes(b.action)
  )
    return;
  check(admin(u));
  if (["strategy", "rollback"].includes(b.action)) return strategy(d, u, b);
  if (b.action === "industry") {
    let choices = ["家清", "美妆", "食品", "数码"];
    valid(
      Array.isArray(b.items) && b.items.every((x) => choices.includes(x)),
      "请选择样例行业",
    );
    d.settings.industries = [...new Set(b.items)];
    d.settings.industryNext = b.items.length ? Date.now() + 86400000 : null;
    for (let name of d.settings.industries)
      for (let [i, platform] of ["抖音", "小红书"].entries()) {
        let id = "industry" + name + i + day();
        if (d.works.some((w) => w.id === id)) continue;
        let title =
          {
            家清: "衣物护理",
            美妆: "通勤底妆",
            食品: "早餐搭配",
            数码: "出行充电",
          }[name] +
          " · " +
          day();
        d.works.push({
          id,
          title,
          industry: name,
          platform,
          author: name + "观察",
          interactions24h: 320 + i * 105,
          history: [100, 120, 115, 130, 145],
          time: date(),
          img: i,
          original: "https://fixture.invalid/" + encodeURIComponent(id),
        });
        d.sources.push({ id: uid(), kind: "行业订阅", work: id, time: date() });
      }
    return {};
  }
  if (["ruleToggle", "ruleNow"].includes(b.action)) {
    let r = find(d.rules, b.id);
    if (b.action === "ruleNow") {
      valid(r.on, "请先启用");
      run(d, r, Date.now());
    } else {
      r.history.push({ at: date(), by: u.name, version: r.version, on: r.on });
      r.version++;
      r.on = !r.on;
      r.next = Date.now();
      delete r.reason;
    }
    return { id: r.id };
  }
  let parsed = rule.safeParse(b.config);
  valid(parsed.success, "规则配置不完整");
  let x = parsed.data;
  valid(!find(d.members, x.to).disabled, "接收人已停用");
  if (x.task === "整理候选选题")
    valid(x.trigger === "竞品异常", "整理候选请选择竞品异常");
  if (x.task === "生成待确认周计划")
    valid(
      x.trigger === "周复盘" && ops(find(d.members, x.to)),
      "请用周复盘触发并指定运营或负责人",
    );
  if (x.task === "复盘并生成对照") {
    valid(
      x.trigger === "发布后回收" && admin(find(d.members, x.to)),
      "请用发布后回收触发并指定负责人",
    );
  }
  valid(x.until >= day(), "规则已过期");
  let rows = matches(d, x, Date.now()),
    digest = hash([x, rows.map((x) => x.id).sort()]);
  if (b.action === "rulePreview")
    return {
      count: rows.length,
      cost: price(x) * rows.length,
      examples: rows.slice(0, 3),
      digest,
    };
  valid(b.digest === digest, "样本或规则已变化，请重新预演");
  let r = b.id ? find(d.rules, b.id) : { id: uid(), history: [], version: 0 };
  if (b.id) {
    let { history, ...prior } = r;
    r.history.push(prior);
  } else d.rules.push(r);
  Object.assign(r, x, {
    at: date(),
    by: u.name,
    on: false,
    version: r.version + 1,
    reason: "待启用",
  });
  return { id: r.id };
}
