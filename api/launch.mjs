import { check, date, uid, valid } from "./db.mjs";
import { admin, txt } from "./core.mjs";
import { budget } from "./production.mjs";
export function readiness(d) {
  let totals = budget(d);
  let receipts = d.receipts.filter(
    (r) =>
      r.status === "complete" &&
      !d.publications.some((p) => p.request === r.request),
  ).length;
  let missing = d.projects.filter(
    (p) =>
      !d.members.some((m) => m.id === p.owner && !m.disabled) ||
      !d.accounts.some((a) => a.id === p.account),
  ).length;
  let jobs = d.jobs.filter(
    (j) =>
      j.status === "待核对" || (j.status === "执行中" && j.lease < Date.now()),
  ).length;
  let open = d.schedules.filter((s) => s.status === "待核对").length;
  let duplicate = d.ledger.filter(
    (l) =>
      l.type === "结算" &&
      (d.jobs.find((j) => j.id === l.job)?.gross ??
        d.jobs.find((j) => j.id === l.job)?.cost) !== l.amount,
  ).length;
  return {
    totals,
    receipts,
    missing,
    jobs,
    open,
    duplicate,
    ok:
      totals.free >= 0 &&
      !(receipts + missing + jobs + open + duplicate) &&
      d.settings.mode === "fixture",
  };
}
export function launch(d, u, b) {
  if (b.action !== "rollout") return;
  check(admin(u));
  let stage = ["内部演练", "单品牌模拟", "双品牌模拟"],
    previous = d.rollouts.at(-1);
  valid(stage.includes(b.stage) || b.stage === "暂停", "选择有效阶段");
  let audit = readiness(d);
  if (b.stage !== "暂停") {
    valid(audit.ok, "存在待核对状态，请先复核");
    let last = d.settings.paused ? "暂停" : previous?.stage;
    valid(stage.indexOf(b.stage) <= stage.indexOf(last) + 1, "请按顺序放量");
  } else {
    for (let s of d.schedules.filter((x) =>
      ["已排期", "待确认"].includes(x.status),
    )) {
      s.status = "已暂停";
      s.reason = "团队暂停，请重新排期";
      s.next = null;
    }
  }
  d.settings.paused = b.stage === "暂停";
  let row = {
    id: String(d.rollouts.length + 1),
    stage: b.stage,
    by: u.name,
    reason: txt(b.reason),
    at: date(),
    audit,
  };
  d.rollouts.push(row);
  return { id: row.id };
}
export function guard(d, b) {
  if (d.settings.paused)
    valid(
      ![
        "model",
        "candidate",
        "render",
        "again",
        "continueSeries",
        "moveSlot",
        "schedule",
        "matrix",
        "approveMatrix",
        "confirmSlot",
        "repairSlot",
        "publish",
        "ruleNow",
        "ruleToggle",
        "feed",
        "industry",
      ].includes(b.action),
      "团队自动执行已暂停",
    );
}
