import { feeds } from "./flow.mjs";
import { pool, check, valid, uid, find, event } from "./db.mjs";
import { mkdirSync } from "node:fs";
import { admin, ops, make, txt } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { initialize } from "./gateway.mjs";
export async function selectBrand(u, brand) {
  u.workspace = u.team;
  if (!brand || brand === u.team) return;
  check(typeof brand === "string");
  let v = (
    await pool.query(
      "select m.team,m.role,m.name from workspace_brands b join members m on m.team=b.brand where b.workspace=$1 and b.brand=$2 and m.id=$3 and not m.disabled",
      [u.team, brand, u.id],
    )
  ).rows[0];
  check(v, "无此品牌权限，请返回默认品牌");
  Object.assign(u, v);
}
export async function workspaceView(u, d) {
  let root = u.workspace;
  let rows = (
    await pool.query(
      `select t.id,t.name,m.role from teams t join members m on m.team=t.id and m.id=$2 where (t.id=$1 or t.id in (select brand from workspace_brands where workspace=$1)) and not m.disabled order by (t.id=$1) desc,t.name`,
      [root, u.id],
    )
  ).rows;
  d.brands = rows;
  if (admin(u) && root === d.id) {
    let access = (
      await pool.query(
        `select m.team,m.id from workspace_brands b join members m on b.brand=m.team where b.workspace=$1 and not m.disabled`,
        [root],
      )
    ).rows;
    for (let r of rows) {
      r.access = access.filter((x) => x.team === r.id).map((x) => x.id);
      r.counts = (
        await pool.query(
          "select (select count(*) from projects where team=$1 and data->>'status'='待审核') pending,(select count(*) from publications where team=$1) published,(select count(*) from products where team=$1) goods",
          [r.id],
        )
      ).rows[0];
    }
  }
  if (!admin(u))
    d.settings.profiles = (d.settings.profiles || []).filter(
      (x) => x.scope !== "账号" || hasAccount(d, u, x.id),
    );
}
export async function businessTeams(space) {
  let roots = space
    ? [space]
    : [
        "demo",
        "blank",
        ...(
          await pool.query(
            "select id from teams where id like 'org%' and settings->>'operational'='true'",
          )
        ).rows.map((r) => r.id),
      ];
  return new Set([
    ...roots,
    ...(
      await pool.query(
        "select brand from workspace_brands where workspace=any($1::text[])",
        [roots],
      )
    ).rows.map((r) => r.brand),
  ]);
}
async function membership(d, c, team, b, u) {
  let list = new Set(b.members);
  list.add(u.id);
  for (let m of d.members)
    if (!m.disabled && m.role === "负责人") list.add(m.id);
  for (let id of list) valid(!find(d.members, id).disabled, "成员已停用");
  let old = (
    await c.query("select id from members where team=$1 and not disabled", [
      team,
    ])
  ).rows;
  for (let m of old)
    if (!list.has(m.id)) {
      let open = await c.query(
        "select 1 from projects where team=$1 and ((data->>'owner'=$2 and data->>'status' in ('制作中','已退回','待审核')) or (data->>'reviewer'=$2 and data->>'status'='待审核')) limit 1",
        [team, m.id],
      );
      valid(!open.rowCount, "请先移交该成员在此品牌的未完成项目");
      await c.query(
        "update members set disabled=true where team=$1 and id=$2",
        [team, m.id],
      );
      await c.query(
        `update schedules set data=data||'{"status":"已暂停","next":null,"reason":"品牌权限被移除"}'::jsonb where team=$1 and data->>'confirmedBy'=$2 and data->>'status' in ('已排期','待确认')`,
        [team, m.id],
      );
    }
  for (let id of list) {
    let m = find(d.members, id);
    await c.query(
      "insert into members(team,id,name,role,secret,disabled) values($1,$2,$3,$4,null,false) on conflict(team,id) do update set disabled=false,role=excluded.role,name=excluded.name",
      [team, id, m.name, m.role],
    );
  }
  await event({ ...u, team }, "品牌授权", team, { members: [...list] }, c);
}
export async function workspace(d, u, b, c) {
  if (!["brandCreate", "brandAccess"].includes(b.action)) return;
  check(admin(u) && u.workspace === d.id);
  valid(Array.isArray(b.members), "请选择成员");
  let id = b.id;
  if (b.action === "brandCreate") {
    let name = txt(b.name, 45);
    valid(
      !(
        await c.query(
          "select 1 from teams where name=$1 and (id=$2 or id in (select brand from workspace_brands where workspace=$2))",
          [name, d.id],
        )
      ).rowCount,
      "品牌名称已存在",
    );
    id = "br" + uid().replaceAll("-", "");
    await c.query("insert into teams values($1,$2,$3)", [
      id,
      name,
      {
        mode: "fixture",
        born: new Date().toISOString(),
        dual: d.settings.dual,
        limit: d.settings.limit,
      },
    ]);
    await c.query("insert into workspace_brands values($1,$2)", [d.id, id]);
    for (const f of feeds())
      await c.query("insert into feeds(team,id,data) values($1,$2,$3)", [
        id,
        f.id,
        f,
      ]);
    let fresh = { connections: [] };
    initialize(fresh);
    for (let x of fresh.connections)
      await c.query("insert into connections(team,id,data) values($1,$2,$3)", [
        id,
        x.id,
        x,
      ]);
    mkdirSync(".local/files/" + id, { recursive: true, mode: 0o700 });
  } else {
    check(
      (
        await c.query(
          "select 1 from workspace_brands where workspace=$1 and brand=$2",
          [d.id, id],
        )
      ).rowCount,
    );
    await c.query("select id from teams where id=$1 for update", [id]);
  }
  await membership(d, c, id, b, u);
  return { id };
}
const defaults = {
  mode: "",
  tone: "清楚、克制",
  opening: "",
  ending: "",
  size: 20,
  y: 76,
  avoid: "",
};
function clean(x) {
  valid(x && typeof x === "object", "请检查偏好");
  let out = {};
  for (let k of Object.keys(defaults)) {
    if (x[k] == null || x[k] === "") continue;
    if (k === "mode")
      valid(
        [
          "商品演示",
          "参考改编",
          "达人体验",
          "剧情带货",
          "双人广告",
          "视频笔记",
          "图文教程",
        ].includes(x.mode),
        "请选择创作模式",
      );
    if (k === "size" || k === "y") {
      let n = Number(x[k]);
      valid(
        Number.isInteger(n) &&
          (k === "size" ? n >= 12 && n <= 32 : n >= 10 && n <= 90),
        "请检查字幕设置",
      );
      out[k] = n;
    } else out[k] = txt(x[k], 100);
  }
  return out;
}
export function resolveProfile(d, p, override = {}) {
  let values = { ...defaults },
    origins = Object.fromEntries(Object.keys(defaults).map((k) => [k, "默认"]));
  let product = find(d.skus, p.sku).product,
    profiles = d.settings.profiles || [];
  for (let [scope, id] of [
    ["品牌", d.id],
    ["账号", p.account],
    ["商品", product],
    ["任务", p.id],
  ]) {
    let row =
      scope === "任务"
        ? clean(override)
        : profiles.find((r) => r.scope === scope && r.id === id)?.values || {};
    if (scope === "品牌" && d.settings.tone)
      row = { ...row, tone: d.settings.tone };
    for (let [k, v] of Object.entries(row)) {
      values[k] = v;
      origins[k] = scope;
    }
  }
  return {
    values,
    origins,
    override: clean(override),
    rev: d.settings.prefRev || 0,
  };
}
export function applyProfile(d, p, override) {
  let pref = resolveProfile(d, p, override);
  p.profile = pref;
  p.tone = pref.values.tone;
  for (let s of p.parts)
    if (!s.locked) {
      if (s.size !== pref.values.size || s.y !== pref.values.y) s.rev++;
      s.size = pref.values.size;
      s.y = pref.values.y;
    }
}
export function preferences(d, u, b) {
  if (!["setProfile", "taskProfile", "previewProfile"].includes(b.action))
    return;
  if (b.action === "setProfile") {
    check(admin(u));
    check((d.settings.prefRev || 0) === b.rev, "偏好已更新，请刷新", 409);
    let { id, scope } = b;
    valid(["品牌", "账号", "商品"].includes(scope), "偏好层级无效");
    if (scope === "品牌") check(id === d.id);
    else find(scope === "账号" ? d.accounts : d.products, id);
    let values = clean(b.values);
    d.settings.profiles = (d.settings.profiles || []).filter(
      (r) => r.scope !== scope || r.id !== id,
    );
    d.settings.profiles.push({ scope, id, values, by: u.name });
    if (scope === "品牌") d.settings.tone = values.tone || "";
    d.settings.prefRev = b.rev + 1;
    return { id };
  }
  let p = find(d.projects, b.id);
  check(hasAccount(d, u, p.account) && make(u, p));
  if (b.action === "previewProfile") return resolveProfile(d, p, b.values);
  valid(["制作中", "已退回"].includes(p.status) && !p.file, "请选择可编辑分镜");
  check(
    p.rev === b.rev && b.prefRev === (d.settings.prefRev || 0),
    "草稿或偏好已更新",
    409,
  );
  applyProfile(d, p, b.values);
  p.rev++;
  p.output = null;
  return { id: p.id };
}
