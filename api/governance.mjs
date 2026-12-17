import { uid, check, valid, find, day, date, pool, load, hash } from "./db.mjs";
import { admin, ops, allowed, refs, integer, txt } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { resolve } from "node:path";
import { readFileSync } from "node:fs";
export function impact(d, a) {
  return (
    d.projects.filter((p) => refs(p).includes(a.id)).length +
    d.versions.filter((v) => refs(v.draft).includes(a.id)).length +
    d.skus.filter((s) => s.image === a.id).length +
    d.sheets.filter((s) => s.cells.some((c) => c.asset === a.id)).length +
    d.works.filter((w) => w.analysis?.id === a.id).length +
    d.grants.filter((g) => g.asset === a.id && !g.revoked && g.until >= day())
      .length
  );
}
export function governView(d, u) {
  if (!admin(u)) {
    d.rules = [];
    d.runs = [];
    d.policies = [];
    d.grants = [];
    delete d.settings.offboard;
  } else {
    const counts = new Map();
    for (let id of [
      ...d.projects.flatMap(refs),
      ...d.versions.flatMap((v) => refs(v.draft)),
      ...d.skus.map((s) => s.image),
      ...d.sheets.flatMap((s) => s.cells.map((c) => c.asset)),
      ...d.works.map((w) => w.analysis?.id),
      ...d.grants
        .filter((g) => !g.revoked && g.until >= day())
        .map((g) => g.asset),
    ])
      if (id) counts.set(id, (counts.get(id) || 0) + 1);
    for (let a of d.assets) a.references = counts.get(a.id) || 0;
  }
}
function live(a) {
  return (
    allowed(a, { platform: a.platform, sku: a.sku }) &&
    !a.project &&
    a.right === "自有"
  );
}
export async function incoming(c, team, id) {
  let rows = (
    await c.query(
      "select team,data from grants where data->>'target'=$1 and (data->>'until') >= $2 and data->>'revoked' is null and ($3::text is null or id=$3)",
      [team, day(), id || null],
    )
  ).rows;
  let result = [];
  for (let row of rows) {
    let src = await load(c, row.team),
      g = row.data,
      item = { id: g.id, source: src.name, until: g.until, type: g.type };
    if (g.type === "素材") {
      let a = find(src.assets, g.asset);
      if (!live(a)) continue;
      if (id) return { a, src };
      item.title = a.name;
    } else if (g.type === "模板") {
      let t = find(src.scripts, g.script);
      item.title = t.mode + " · " + t.platform;
      item.kinds = t.kinds;
      item.platform = t.platform;
      item.mode = t.mode;
    } else {
      item.title =
        "项目 " +
        src.projects.length +
        " · 发布 " +
        src.publications.length +
        " · 制作成本 ¥" +
        (
          (src.jobs.reduce((n, j) => n + j.cost, 0) +
            src.runs.reduce((n, r) => n + r.cost, 0)) /
          100
        ).toFixed(2);
    }
    result.push(item);
  }
  return result;
}
export function sharedRoutes(app) {
  app.get("/api/audit", async (req, res) => {
    check(admin(req.user));
    let rows = await pool.query(
      "select seq,actor,action,object,at,detail from events where team=$1 order by seq",
      [req.user.team],
    );
    res.attachment("audit.json").json(rows.rows);
  });
  app.get("/api/shared/:id", async (req, res) => {
    check(admin(req.user));
    let { a, src } = await incoming(pool, req.user.team, req.params.id);
    check(a);
    let path = resolve(".local/files", src.id, a.file);
    check(hash(readFileSync(path)) === a.sha);
    res.sendFile(path, { dotfiles: "allow" });
  });
}
export async function governance(d, u, b, c) {
  if (
    ![
      "quotas",
      "handover",
      "shareScope",
      "revokeScope",
      "importScope",
      "cleanup",
      "restoreAsset",
    ].includes(b.action)
  )
    return;
  check(admin(u));
  if (b.action === "quotas") {
    valid(
      integer(b.projects) >= d.projects.length &&
        integer(b.assets) >= d.assets.filter((a) => !a.archived).length &&
        integer(b.days, 3650) >= 1,
      "配额不得低于用量，保留期至少一天",
    );
    d.settings.quota = { projects: b.projects, assets: b.assets, days: b.days };
    return {};
  }
  if (b.action === "handover") {
    if (u.workspace === d.id)
      valid(
        !(
          await c.query(
            "select 1 from workspace_brands b join members m on m.team=b.brand where b.workspace=$1 and m.id=$2 and not m.disabled",
            [d.id, b.from],
          )
        ).rowCount,
        "请先在其他品牌移交并移除权限",
      );
    let from = find(d.members, b.from),
      to = find(d.members, b.to);
    valid(
      !from.disabled &&
        !to.disabled &&
        !admin(from) &&
        from.id !== to.id &&
        ops(to),
      "请选择非负责人移交给有效运营或负责人",
    );
    for (let p of d.projects.filter((p) => p.owner === from.id)) {
      valid(hasAccount(d, to, p.account), "接收人缺少账号权限");
      p.owner = to.id;
      p.rev++;
    }
    for (let p of d.projects) {
      if (p.planner === from.id) p.planner = to.id;
      if (p.collaborators?.includes(from.id))
        p.collaborators = p.collaborators.filter((id) => id !== from.id);
      if (p.reviewer === from.id && p.status === "待审核")
        valid(false, "请先改派待审核任务");
    }
    if (d.settings.routine?.to === from.id) d.settings.routine.to = to.id;
    for (let a of d.accounts)
      if (a.members) a.members = a.members.filter((x) => x !== from.id);
    for (let m of [...d.matrices, ...d.weeks])
      if (m.owner === from.id) m.owner = to.id;
    for (let r of d.rules)
      if (r.to === from.id) {
        r.to = to.id;
        r.version++;
      }
    for (let s of d.schedules)
      if (s.confirmedBy === from.id && s.status === "已排期") {
        s.next = null;
        s.status = "已暂停";
        s.reason = "成员移交，请重新确认";
      }
    await c.query("update members set disabled=true where team=$1 and id=$2", [
      d.id,
      from.id,
    ]);
    await c.query("delete from sessions where team=$1 and actor=$2", [
      d.id,
      from.id,
    ]);
    return { id: from.id };
  }
  if (b.action === "shareScope") {
    let target = txt(b.target);
    valid(
      target !== d.id &&
        ((
          await c.query(
            "select 1 from workspace_brands where workspace=$1 and (brand=$2 or $1=$2) and (brand=$3 or $1=$3 or exists(select 1 from workspace_brands other where other.workspace=$1 and other.brand=$3))",
            [u.workspace, target, d.id],
          )
        ).rowCount ||
          (["demo", "blank"].includes(d.id) &&
            ["demo", "blank"].includes(target)) ||
          (/^(qa|empty)/.test(d.id) && /^(qa|empty)/.test(target))) &&
        (await c.query("select 1 from teams where id=$1", [target])).rowCount,
      "请选择另一可用品牌",
    );
    valid(
      ["模板", "素材", "汇总"].includes(b.type) &&
        /^\d{4}-\d\d-\d\d$/.test(b.until) &&
        b.until >= day(),
      "请检查授权内容和有效期",
    );
    let g = {
      id: uid(),
      until: b.until,
      type: b.type,
      by: u.name,
      target,
      at: date(),
    };
    if (b.type === "素材") {
      let a = find(d.assets, b.item);
      valid(live(a) && a.until >= b.until, "仅可分享授权期内自有素材");
      g.asset = a.id;
    }
    if (b.type === "模板") {
      let t = find(d.scripts, b.item);
      valid(!t.withdrawn && !t.origin, "仅可共享自有、已批准脚本");
      g.script = t.id;
    }
    d.grants.push(g);
    return { id: g.id };
  }
  if (b.action === "revokeScope") {
    find(d.grants, b.id).revoked = date();
    return { id: b.id };
  }
  if (b.action === "importScope") {
    let shared = find(await incoming(c, d.id), b.id),
      account = find(d.accounts, b.account),
      sku = find(d.skus, b.sku);
    valid(
      shared.type === "模板" && shared.platform === account.platform,
      "模板平台不匹配",
    );
    let id = uid();
    d.scripts.push({
      id,
      account: account.id,
      sku: sku.id,
      title: shared.title,
      mode: shared.mode,
      platform: shared.platform,
      kinds: shared.kinds,
      body: shared.kinds.join(" → "),
      origin: shared.id,
    });
    return { id };
  }
  let a = find(d.assets, b.id);
  if (b.action === "cleanup") {
    valid(
      (a.revoked || a.until < day()) && !impact(d, a) && !a.archived,
      "仍有效或存在引用，请先解除引用",
    );
    a.archived = date();
  } else {
    valid(a.archived, "不在回收站");
    delete a.archived;
  }
  return { id: a.id };
}
export function enforce(d) {
  let q = d.settings.quota;
  if (q)
    valid(
      d.projects.length <= q.projects &&
        d.assets.filter((a) => !a.archived).length <= q.assets,
      "已达品牌配额",
    );
}
