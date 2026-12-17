import { assign } from "./teamwork.mjs";
import { goal } from "./attribution.mjs";
import { find, day, date, uid, hash, valid, check } from "./db.mjs";
import { ops, admin, txt, integer, refs, skuOK, allowed } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { budget } from "./production.mjs";
import { publishing } from "./publishing.mjs";
import { invalidate } from "./intel.mjs";
import { z } from "zod";

export const validDay = (s) =>
  typeof s === "string" &&
  /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
function pause(d, p, reason) {
  for (let slot of d.schedules.filter(
    (s) => s.project === p.id && ["待确认", "已排期"].includes(s.status),
  )) {
    slot.status = "已暂停";
    slot.reason = reason;
    slot.next = null;
    d.alerts.push({
      id: uid(),
      time: date(),
      text: reason + " · 排期暂停 · " + p.title,
      project: p.id,
    });
  }
}
export function itemChange(d, u, b) {
  if (
    ![
      "manageProduct",
      "newSku",
      "projectSetup",
      "moveSlot",
      "receiptCredit",
      "addMember",
      "closeDraft",
      "topicGroup",
      "splitTopic",
      "shareFolder",
      "segments",
      "viewAlert",
      "updateAccount",
    ].includes(b.action)
  )
    return;
  if (b.action === "viewAlert") {
    for (let a of d.alerts.filter(
      (x) => (!b.id || b.id === x.id) && (!x.to || x.to === u.id),
    )) {
      a.readers ??= [];
      if (!a.readers.includes(u.id)) a.readers.push(u.id);
    }
    return {};
  }
  if (b.action === "segments") {
    check(ops(u) || u.role === "制作");
    let w = find(d.works, b.id);
    check((w.cutRev || 0) === b.rev, "拆解已更新，请重新打开", 409);
    const items = z
      .array(
        z.object({
          kind: z.string().trim().min(1).max(60),
          note: z.string().trim().max(240),
          skip: z.boolean(),
          at: z.number().nonnegative().nullable(),
        }),
      )
      .min(1)
      .max(30)
      .safeParse(b.items);
    valid(items.success, "请检查段落及结构");
    let video = w.analysis && d.assets.find((x) => x.id === w.analysis.id);
    if (video)
      valid(
        allowed(video, { platform: w.platform, sku: null }, "分析"),
        "视频授权已失效",
      );
    valid(
      items.data.every((t) => t.at === null || (video && t.at < video.seconds)),
      "无可核对的时间码",
    );
    w.cuts = items.data;
    w.cutRev = b.rev + 1;
    w.cutBy = u.name;
    return { id: w.id };
  }
  check(ops(u));
  switch (b.action) {
    case "topicGroup": {
      let t = find(d.topics, b.id);
      valid(["归档", "候选", "置顶", "取消置顶"].includes(b.state), "无效状态");
      if (b.state.endsWith("置顶")) t.pinned = b.state === "置顶";
      else {
        valid(
          !d.projects.some(
            (p) => p.topic === t.id && !p.closed && p.status !== "已通过",
          ),
          "请先处理未完成分支",
        );
        t.status = b.state;
        t.resume = null;
      }
      return { id: t.id };
    }
    case "splitTopic": {
      let t = find(d.topics, b.id);
      valid(t.works.length >= 2 && !t.split, "无需重复拆分");
      let items = t.works.map((work) => ({
        id: uid(),
        title: find(d.works, work).title,
        sku: t.sku,
        works: [work],
        reason: t.reason,
        origin: t.id,
        status: "候选",
      }));
      t.split = items.map((x) => x.id);
      d.topics.push(...items);
      return { ids: t.split };
    }
    case "shareFolder": {
      valid(
        Array.isArray(b.ids) && b.ids.length && b.ids.length <= 100,
        "请选择收藏作品",
      );
      for (let id of new Set(b.ids)) {
        let w = find(d.works, id);
        valid(w.fav?.includes(u.id), "请选择自己的收藏");
        w.folders ??= [];
        let name = txt(b.name, 40);
        w.folders = w.folders.filter(
          (f) => f.owner !== u.id || f.name !== name,
        );
        if (!b.remove)
          w.folders.push({ owner: u.id, name, shared: b.shared === true });
      }
      return {};
    }
    case "manageProduct": {
      let g = find(d.products, b.id);
      check((g.rev || 0) === b.rev, "商品已更新，请重新打开", 409);
      let reason = b.off ? "商品下架" : "商品资料变更";
      valid(validDay(b.priceUntil), "请检查价格有效期");
      Object.assign(g, {
        off: b.off === true,
        category: txt(b.category),
        audience: txt(b.audience),
        price: integer(b.price),
        priceUntil: b.priceUntil,
        limit: txt(b.limit),
        rev: b.rev + 1,
        by: u.name,
      });
      for (let s of d.skus.filter((s) => s.product === g.id)) {
        s.rev++;
        for (let mapping of Object.values(s.shop || {})) {
          mapping.status = g.off ? "下架" : "在售";
          mapping.price = g.price;
          mapping.updated = date();
        }
        for (let p of d.projects.filter((p) => p.sku === s.id)) {
          if (p.status !== "已通过") invalidate(p, reason);
          pause(d, p, reason);
        }
      }
      return { id: g.id };
    }
    case "newSku": {
      let g = find(d.products, b.id),
        id = txt(b.code, 60);
      valid(
        /^[a-zA-Z0-9_-]+$/.test(id) && !d.skus.some((s) => s.id === id),
        "规格编号重复或无效",
      );
      valid(validDay(b.until), "请核对证据期限");
      d.skus.push({
        id,
        product: g.id,
        name: txt(b.name),
        fact: txt(b.fact),
        proof: txt(b.proof),
        until: b.until,
        rev: 1,
        approved: u.name,
      });
      return { id };
    }
    case "projectSetup":
    case "closeDraft": {
      let p = find(d.projects, b.id);
      check(hasAccount(d, u, p.account));
      check(b.rev === p.rev, "草稿已更新", 409);
      valid(["制作中", "已退回"].includes(p.status), "版本已锁定");
      if (b.action === "closeDraft") {
        valid(
          !d.jobs.some(
            (j) =>
              j.project === p.id &&
              ["执行中", "排队", "待核对"].includes(j.status),
          ),
          "有未完成任务",
        );
        p.status = "已取消";
        p.closed = { at: date(), reason: txt(b.reason), by: u.name };
        let t = find(d.topics, p.topic);
        if (!d.projects.some((x) => x.topic === t.id && !x.closed))
          t.status = "候选";
      } else {
        let owner = find(d.members, b.owner),
          totals = budget(d, p);
        valid(
          hasAccount(d, owner, p.account) &&
            ["负责人", "运营", "制作"].includes(owner.role),
          "请核对制作人权限",
        );
        valid(
          integer(b.target, 600) > 0 &&
            validDay(b.due) &&
            integer(b.budget) >= totals.spent + totals.held &&
            b.budget <= d.settings.limit,
          "请核对截止日及预算，不能低于已用和预占或超过团队上限",
        );
        valid(
          p.missionLimit == null || b.budget <= p.missionLimit,
          "不能超过该推广任务分配的单稿上限",
        );
        let previous = p.owner,
          roster = p.collaborators || [];
        Object.assign(p, {
          owner: owner.id,
          due: b.due,
          budget: b.budget,
          kpi: goal(d, b.kpiId),
          goal: goal(d, b.kpiId)?.name || txt(b.goal),
          threshold:
            !b.kpiId && b.goal !== "商品点击率"
              ? null
              : b.threshold === undefined
                ? p.threshold
                : b.threshold === "" || b.threshold === null
                  ? null
                  : integer(
                      Math.round(Number(b.threshold) * 100),
                      b.kpiId ? 1e12 : 10000,
                    ),
          target: integer(b.target, 600),
        });
        if (
          previous !== p.owner ||
          JSON.stringify(roster) !== JSON.stringify(b.collaborators ?? roster)
        )
          assign(
            d,
            p,
            u,
            b.collaborators ?? roster,
            previous === p.owner
              ? [previous, ...roster]
              : roster.filter((id) => id !== p.owner),
          );
      }
      p.rev++;
      return { id: p.id, rev: p.rev };
    }
    case "moveSlot": {
      let s = find(d.schedules, b.id);
      check(hasAccount(d, u, s.account));
      valid(
        !s.batchLocked &&
          ["待确认", "已排期"].includes(s.status) &&
          s.due === b.due,
        "仅可调整当前未执行的单项排期",
      );
      valid(b.when !== "立即", "改期需指定时间");
      s.status = "已取消";
      s.next = null;
      let r = publishing(d, u, {
        id: s.project,
        action: "schedule",
        release: s.release,
        when: b.when,
        paid: s.paid,
        behavior: s.behavior,
      });
      let next = find(d.schedules, r.id);
      next.previous = s.id;
      s.replacedBy = next.id;
      s.reason = "已改期，等待重新确认";
      return r;
    }
    case "receiptCredit": {
      check(admin(u));
      let j = find(d.jobs, b.id);
      valid(
        j.status === "完成" &&
          j.cost > 0 &&
          !d.allocations.some((a) => a.job === j.id),
        "需选已结算且未分摊的任务",
      );
      let amount = integer(b.amount, j.cost);
      valid(amount > 0, "请输入正数金额");
      let key = txt(b.receipt);
      valid(!d.ledger.some((l) => l.receipt === key), "回执号已登记");
      j.gross ??= j.cost;
      j.cost -= amount;
      d.ledger.push({
        id: uid(),
        job: j.id,
        type: "退款-" + key,
        amount: -amount,
        currency: "CNY",
        receipt: key,
        reason: txt(b.reason),
        by: u.name,
        at: date(),
      });
      return { id: j.id };
    }
    case "updateAccount": {
      let a = find(d.watch, b.id);
      a.group = txt(b.group);
      a.priority = b.priority === true;
      // 修改分组时保留关注状态。
      return { id: a.id };
    }
    case "addMember": {
      check(admin(u));
      valid(["制作", "运营", "审核人", "只读"].includes(b.role), "请选择角色");
      let name = txt(b.name, 28);
      valid(!d.members.some((m) => m.name === name), "成员已存在");
      return { id: uid(), name, role: b.role };
    }
  }
}
export function bindChanges(d, b) {
  if (!["rights", "evidence", "grant"].includes(b.action)) return;
  for (let p of d.projects) {
    if (b.action === "evidence" && p.sku === b.id) pause(d, p, "商品证据变化");
    if (
      b.action === "rights" &&
      refs(p).includes(b.id) &&
      find(d.assets, b.id).revoked
    )
      pause(d, p, "素材撤权");
    if (
      b.action === "grant" &&
      p.account === b.id &&
      d.schedules.some(
        (s) =>
          s.project === p.id &&
          s.confirmedBy &&
          !hasAccount(d, find(d.members, s.confirmedBy), b.id),
      )
    )
      pause(d, p, "账号成员权限变化");
  }
}
export function extendView(d, u) {
  for (let w of d.works) {
    w.folders = w.folders?.filter((x) => x.owner === u.id || x.shared);
    if (w.fav) w.fav = w.fav.filter((id) => id === u.id);
  }
  for (let t of d.topics) {
    let projects = d.projects.filter((p) => p.topic === t.id && !p.closed);
    t.progress = {
      total: projects.length,
      done: projects.filter((p) => p.status === "已通过").length,
    };
  }
}
