import { notify, editors } from "./teamwork.mjs";
import { check, valid, uid, date, find, day } from "./db.mjs";
import { admin, ops, make, txt, see } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
export function followup(d, u, b) {
  if (
    !["issue", "resolveIssue", "withdrawApproval", "handlePost"].includes(
      b.action,
    )
  )
    return;
  let p = find(d.projects, b.id);
  check(hasAccount(d, u, p.account) && see(u, p) && u.role !== "只读");
  check(p.rev === b.rev, "请刷新项目核对版本", 409);
  let at = date(),
    by = u.name;
  if (b.action === "issue") {
    let to = find(d.members, b.to);
    valid(
      !to.disabled &&
        hasAccount(d, to, p.account) &&
        see(to, p) &&
        to.role !== "只读",
      "成员不可访问本项目",
    );
    let x = {
      id: uid(),
      to: to.id,
      note: txt(b.note, 800),
      where: txt(b.where),
      v: p.v,
      by,
      at,
    };
    p.issues ??= [];
    p.issues.push(x);
    d.alerts.push({
      id: uid(),
      to: to.id,
      project: p.id,
      text: by + " 提及你 · " + x.where + " · " + x.note,
      time: at,
    });
    return { id: x.id };
  }
  if (b.action === "resolveIssue") {
    let x = find(p.issues, b.issue);
    check(make(u, p) || x.to === u.id);
    valid(!x.solution, "已经解决");
    x.solution = { by, at, text: txt(b.text, 800) };
    notify(
      d,
      p,
      u,
      [d.members.find((m) => m.name === x.by)?.id, p.reviewer],
      "批注已回应",
      x.where + " · " + x.solution.text,
    );
    return { id: x.id };
  }
  if (b.action === "handlePost") {
    check(ops(u));
    let pub = find(d.publications, b.post);
    valid(
      pub.project === p.id && pub.follow && !pub.follow.result,
      "无需重复处理",
    );
    pub.follow.result = { by, at, text: txt(b.text, 800) };
    return { id: pub.id };
  }
  check(admin(u) || u.role === "审核人");
  let release = find(d.releases, b.release);
  valid(
    p.release === release.id && p.status === "已通过" && !release.withdrawn,
    "批准版已变化",
  );
  let reason = txt(b.reason);
  release.withdrawn = { by, at, reason };
  notify(d, p, u, [...editors(p), p.planner], "批准已撤回", reason);
  for (let s of d.schedules.filter(
    (x) => x.release === release.id && ["待确认", "已排期"].includes(x.status),
  )) {
    s.status = "已暂停";
    s.next = null;
    s.reason = "批准撤回 · " + reason;
  }
  for (let pub of d.publications.filter((x) => x.release === release.id))
    pub.follow = { by, at, reason };
  for (let t of d.scripts.filter((t) => t.version === release.version)) {
    t.withdrawn = true;
    for (let g of d.grants.filter((g) => g.script === t.id)) g.revoked = at;
  }
  p.notes ??= [];
  p.notes.push({ v: p.v, note: reason, by, at });
  p.comment = reason;
  p.release = null;
  p.status = "已退回";
  p.rev++;
  p.v++;
  p.output = null;
  p.file = null;
  return { id: p.id };
}
export function deadline(d) {
  for (let p of d.projects) {
    if (
      p.closed ||
      p.status === "已通过" ||
      Date.parse(p.due) > Date.parse(day()) + 86400000
    )
      continue;
    let late = p.due < day(),
      to = late
        ? d.members.find((m) => admin(m))?.id
        : (p.status === "待审核" && p.reviewer) || p.owner,
      key = [p.id, p.due, late, to].join("/");
    if (!to || d.alerts.some((a) => a.deadline === key)) continue;
    d.alerts.push({
      id: uid(),
      deadline: key,
      project: p.id,
      to,
      time: date(),
      text: (late ? "逾期" : "即将到期") + " · " + p.title + " · " + p.due,
    });
  }
  d.settings.deadlineChecked = day();
}
