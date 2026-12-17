import { check, find } from "./db.mjs";
export function hasAccount(d, u, id) {
  let a = d.accounts.find((a) => a.id === id);
  return (
    !u.disabled &&
    !!a &&
    (u.role === "负责人" || !a.members || a.members.includes(u.id))
  );
}
export function gate(d, u, b) {
  const requireAccount = (id) =>
    check(hasAccount(d, u, id), "未获该账号的操作权限");
  if (["topicGroup", "splitTopic", "decision"].includes(b.action)) {
    let t = find(d.topics, b.id);
    if (t.loop) {
      requireAccount(t.control.account);
      check(
        !t.withdrawn && b.action !== "splitTopic" && b.state !== "纠正",
        "该对照的来源与规格不可变更",
        422,
      );
    }
  }
  if (["adopt"].includes(b.action) && Array.isArray(b.accounts))
    for (let id of b.accounts)
      if (d.accounts.some((a) => a.id === id)) requireAccount(id);
  if (
    [
      "model",
      "attach",
      "submit",
      "approve",
      "reject",
      "publish",
      "respec",
      "recheck",
      "save",
      "render",
      "candidate",
      "again",
      "cancel",
      "query",
      "revise",
      "shareScript",
      "moveDue",
      "variant",
      "schedule",
    ].includes(b.action)
  )
    requireAccount(find(d.projects, b.id).account);
  if (["reconcile", "applyModel"].includes(b.action))
    requireAccount(find(d.projects, find(d.jobs, b.job).project).account);
  if (b.action === "metric" || (b.action === "topic" && b.parent)) {
    let r = d.publications.find((x) => x.id === String(b.parent || b.id));
    if (r) requireAccount(r.account);
  }
  if (["confirmSlot", "querySlot", "cancelSlot"].includes(b.action))
    requireAccount(find(d.schedules, b.id).account);
  if (b.action === "correct")
    requireAccount(
      find(d.publications, find(d.snapshots, b.id).publication).account,
    );
  if (b.action === "fastForward")
    requireAccount(find(d.publications, String(b.id)).account);
  if (b.action === "allocate") {
    requireAccount(find(d.projects, find(d.jobs, b.job).project).account);
    requireAccount(find(d.projects, b.other).account);
  }
  if (b.action === "experiment" || b.action === "recompute") {
    let e = b.action === "experiment" ? b : find(d.experiments, b.id);
    for (let id of [e.a, e.b].flat())
      requireAccount(find(d.publications, id).account);
  }
  if (b.action === "withdraw")
    for (let s of d.snapshots.filter((s) => s.batch === b.batch))
      requireAccount(find(d.publications, s.publication).account);
}
export function limitView(d, u) {
  d.accounts = d.accounts.filter((a) => hasAccount(d, u, a.id));
  d.projects = d.projects.filter((p) => hasAccount(d, u, p.account));
  d.publications = d.publications.filter((r) => hasAccount(d, u, r.account));
  d.snapshots = d.snapshots.filter((s) =>
    d.publications.some((r) => r.id === s.publication),
  );
  d.batches = d.batches.filter((b) =>
    d.snapshots.some((s) => s.batch === b.id),
  );
  d.scripts = d.scripts.filter((s) => hasAccount(d, u, s.account));
  d.topics = d.topics.filter(
    (t) => !t.loop || hasAccount(d, u, t.control.account),
  );
  for (let t of d.topics)
    if (t.control && !hasAccount(d, u, t.control.account)) {
      delete t.control;
      delete t.parent;
    }
  d.alerts = d.alerts.filter((x) => !x.to || x.to === u.id);
  if (u.role !== "负责人") for (let a of d.accounts) delete a.members;
}
