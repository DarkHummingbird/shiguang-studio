import { uid, check, valid, find, date } from "./db.mjs";
import { hasAccount } from "./permissions.mjs";
import { ops, admin, see, txt } from "./core.mjs";

export function notify(
  d,
  p,
  actor,
  recipients,
  kind,
  detail = "",
  version = p.v,
) {
  let at = date();
  for (let id of new Set(recipients)) {
    let member = d.members.find((m) => m.id === id);
    if (
      !member ||
      id === actor.id ||
      !hasAccount(d, member, p.account) ||
      !see(member, p)
    )
      continue;
    d.alerts.push({
      id: uid(),
      to: id,
      project: p.id,
      kind,
      time: at,
      version,
      text: [kind, p.title, p.platform + " V" + version, actor.name, detail]
        .filter(Boolean)
        .join(" · "),
    });
  }
}
export function editors(p) {
  return [p.owner, ...(p.collaborators || [])];
}
export function reviewPool(d, p, author) {
  return d.members
    .filter(
      (m) =>
        hasAccount(d, m, p.account) &&
        ["负责人", "审核人"].includes(m.role) &&
        (!d.settings.dual || m.id !== author),
    )
    .map((m) => m.id);
}
export function assign(d, p, u, ids = [], previous = []) {
  valid(
    Array.isArray(ids) && ids.length <= d.members.length,
    "请选择项目协作者",
  );
  let members = [...new Set(ids)].filter((id) => id !== p.owner);
  for (let id of members) {
    let m = find(d.members, id);
    valid(
      hasAccount(d, m, p.account) &&
        ["制作", "运营", "负责人"].includes(m.role),
      "协作者未获账号权限，请重新选择",
    );
  }
  p.collaborators = members;
  notify(
    d,
    p,
    u,
    editors(p).filter((id) => !previous.includes(id)),
    "制作分派",
    "截止 " + p.due,
  );
}
export function submitReview(d, p, u, b) {
  valid(!p.issues?.some((x) => !x.solution), "请先回应未解决的批注再送审");
  let choices = reviewPool(d, p, u.id);
  valid(choices.length, "没有可审核成员，请负责人分配审核人及账号权限");
  valid(
    !b.reviewer || choices.includes(b.reviewer),
    "审核人不可用，请重新分配",
  );
  p.reviewer = b.reviewer || null;
  p.reviewMemo = b.reviewMemo?.trim() ? txt(b.reviewMemo, 300) : "";
  notify(
    d,
    p,
    u,
    p.reviewer ? [p.reviewer] : choices,
    "待你审核",
    p.reviewMemo || "截止 " + p.due,
  );
}
export function reviewGate(d, p, u, v, b) {
  check(!p.reviewer || p.reviewer === u.id, "请由指定审核人处理，负责人可改派");
  if (p.reviewer && b.action === "approve") {
    let required = [
      "商品与规格",
      "卖点与证明",
      "素材授权",
      "音画或图文",
      "引导与平台",
      "发布账号",
    ];
    valid(
      required.every((x) => b.checks?.includes?.(x) && Array.isArray(b.checks)),
      "请逐项完成审核清单",
    );
    v.checks = { items: required, actor: u.id, at: date() };
  }
}
export function teamAction(d, u, b) {
  if (b.action !== "reassignReview") return;
  check(admin(u));
  let p = find(d.projects, b.id);
  check(p.rev === b.rev, "项目已更新，请刷新", 409);
  valid(p.status === "待审核", "仅可改派待审核版本");
  let v = find(d.versions, p.version);
  valid(
    reviewPool(d, p, v.by).includes(b.reviewer) && p.reviewer !== b.reviewer,
    "请选择另一位可用审核人",
  );
  (v.transfers ??= []).push({
    from: p.reviewer,
    to: b.reviewer,
    by: u.id,
    at: date(),
    reason: txt(b.reason),
  });
  notify(d, p, u, [p.reviewer], "审核已改派", b.reason);
  p.reviewer = b.reviewer;
  p.rev++;
  notify(d, p, u, [p.reviewer], "待你审核", b.reason);
  return { id: p.id, rev: p.rev };
}
export function membershipView(d, u) {
  for (let a of d.accounts) {
    if (ops(u) || u.role === "制作" || u.role === "审核人") {
      a.available = d.members
        .filter((m) => hasAccount(d, m, a.id) && m.role !== "只读")
        .map((m) => m.id);
    }
  }
}
export function alertsView(d, u) {
  d.alerts.sort((a, b) => b.time.localeCompare(a.time));
  for (let a of d.alerts)
    a.readers = (a.readers || []).filter((id) => id === u.id);
}
