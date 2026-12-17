// Browser-only fixture store. No credentials or production connections.
import { names, check, date, day } from "../api/primitives.mjs";
export * from "../api/primitives.mjs";
export const uid = () => crypto.randomUUID();
export let state;
export function empty(id, name, settings) {
  return {
    id,
    name,
    settings,
    members: [],
    ...Object.fromEntries(names.map((k) => [k, []])),
  };
}
// Deterministic fingerprints for preview revisions, not authentication.
export function hash(v) {
  if (v instanceof Blob) return v.fingerprint || "blob-" + v.size;
  const raw = typeof v === "string" ? v : (JSON.stringify(v) ?? "");
  let a = 2166136261,
    b = 0x9e3779b9;
  for (let i = 0; i < raw.length; i++) {
    a = Math.imul(a ^ raw.charCodeAt(i), 16777619);
    b = Math.imul(b + raw.charCodeAt(i), 0x85ebca6b);
  }
  return [a, b, a ^ b, Math.imul(a, b)]
    .map((x) => (x >>> 0).toString(16).padStart(8, "0"))
    .join("");
}
export const load = async (_, id) => structuredClone(state.teams[id]);
export const tx = (fn) => fn(pool);
export const update = (id, fn) => fn(state.teams[id], pool);
export async function event(u, action, object = "", detail = {}) {
  state.events.unshift({
    seq: ++state.seq,
    team: u.team,
    actor: u.name,
    action,
    object,
    detail: { role: u.role, ...detail },
    at: date(),
  });
  state.events.length = Math.min(state.events.length, 600);
}
export function due(d) {
  const now = Date.now();
  return (
    !d.settings.paused &&
    (d.settings.deadlineChecked !== day() ||
      (d.settings.industryNext && d.settings.industryNext <= now) ||
      (d.settings.routine?.on &&
        (!d.settings.reportNext || d.settings.reportNext <= now)) ||
      d.topics.some((t) => t.resume && t.resume <= day()) ||
      [
        ...d.schedules,
        ...d.publications,
        ...d.feeds,
        ...d.lookups,
        ...d.rules,
      ].some((v) => !v.paused && v.on !== false && v.next && v.next <= now))
  );
}
// Match only the fixed metadata queries used by routes, workspace and scheduler.
// A new query must add an explicit handler instead of returning a false success.
function rows(q, [a, b, c, e, f]) {
  let teams = Object.values(state.teams),
    d = state.teams[a],
    m = d?.members.find((m) => m.id === b),
    children = teams.filter((t) => t.parent === a),
    family = [d, ...children];
  const enabled = (t, id) => t?.members.find((m) => m.id === id && !m.disabled);
  const key = [a, b, c].join("/");
  if (q.startsWith("set transaction") || q.startsWith("delete from sessions"))
    return [];
  if (q.startsWith("select seq from events"))
    return state.events
      .filter(
        (x) =>
          x.team === a &&
          !["attention", "快照完成", "拒绝访问"].includes(x.action),
      )
      .slice(0, 1);
  if (q.startsWith("select action,at")) return [];
  if (q.includes(" from events "))
    return state.events
      .filter((x) => x.team === a)
      .slice(0, q.includes("limit") ? 120 : 600);
  if (q.startsWith("select * from commands"))
    return state.commands[key] ? [state.commands[key]] : [];
  if (q.startsWith("insert into commands")) {
    state.commands[key] = { digest: e, result: structuredClone(f) };
    if (Object.keys(state.commands).length > 250)
      delete state.commands[Object.keys(state.commands)[0]];
    return [];
  }
  if (q.startsWith("select team,data from grants"))
    return teams.flatMap((t) =>
      t.grants
        .filter(
          (g) =>
            g.target === a && !g.revoked && g.until >= b && (!c || g.id === c),
        )
        .map((data) => ({ team: t.id, data })),
    );
  if (q.startsWith("select t.id,t.name"))
    return family
      .filter((t) => enabled(t, b))
      .map((t) => ({ id: t.id, name: t.name, role: enabled(t, b).role }));
  if (q.startsWith("select m.team,m.role")) {
    let t = children.find((t) => t.id === b),
      user = enabled(t, c);
    return user ? [{ team: b, name: user.name, role: user.role }] : [];
  }
  if (q.startsWith("select m.team,m.id"))
    return children.flatMap((t) =>
      t.members
        .filter((m) => !m.disabled)
        .map((m) => ({ id: m.id, team: t.id })),
    );
  if (q.startsWith("select (select count"))
    return [
      {
        pending: d.projects.filter((p) => p.status === "待审核").length,
        published: d.publications.length,
        goods: d.products.length,
      },
    ];
  if (q.startsWith("select 1 from teams where name"))
    return teams.filter((t) => (t.id === b || t.parent === b) && t.name === a);
  if (
    q.startsWith("select 1 from teams where id") ||
    q.startsWith("select id from teams where id=$1")
  )
    return d ? [d] : [];
  if (q.startsWith("insert into teams")) {
    state.teams[a] = empty(a, b, c);
    return [];
  }
  if (q.startsWith("insert into workspace_brands")) {
    state.teams[b].parent = a;
    return [];
  }
  if (
    q.startsWith("insert into feeds") ||
    q.startsWith("insert into connections")
  ) {
    d[q.split(" ")[2].split("(")[0]].push(c);
    return [];
  }
  if (q.startsWith("select id from members"))
    return d.members.filter((m) => !m.disabled);
  if (q.startsWith("select 1 from projects"))
    return d.projects.filter(
      (p) =>
        (p.owner === b && ["制作中", "已退回", "待审核"].includes(p.status)) ||
        (p.reviewer === b && p.status === "待审核"),
    );
  if (q.startsWith("update members set disabled")) {
    m.disabled = true;
    return [m];
  }
  if (q.startsWith("update schedules")) {
    for (let s of d.schedules)
      if (s.confirmedBy === b && ["已排期", "待确认"].includes(s.status))
        Object.assign(s, {
          status: "已暂停",
          next: null,
          reason: "品牌权限被移除",
        });
    return [];
  }
  if (q.startsWith("insert into members")) {
    if (m) Object.assign(m, { disabled: false, name: c, role: e });
    else d.members.push({ id: b, name: c, role: e });
    if (f) state.codes[a + "/" + b] = f;
    return [b];
  }
  if (q.startsWith("update members set secret")) {
    if (state.codes[a + "/" + b] === c) return [];
    state.codes[a + "/" + b] = c;
    return [b];
  }
  if (q.startsWith("select 1 from workspace_brands b join"))
    return children.filter((t) => enabled(t, b));
  if (q.startsWith("select 1 from workspace_brands"))
    return family.filter(
      (t) => t.id === b && (!c || family.some((x) => x.id === c)),
    );
  if (q.startsWith("select brand from workspace_brands"))
    return teams
      .filter((t) => a.includes(t.parent))
      .map((t) => ({ brand: t.id }));
  if (q.startsWith("select id as team"))
    return teams.filter(due).map((t) => ({ team: t.id }));
  throw Error("在线体验暂未覆盖该操作 · " + q.slice(0, 36));
}
export const pool = {
  async query(q, args = []) {
    let r = rows(q, args);
    return { rows: r, rowCount: r.length };
  },
};

const dbName = "shiguang-studio-pages-1";
let db,
  chain = Promise.resolve();
export function open() {
  return new Promise((ok, fail) => {
    let r = indexedDB.open(dbName, 1);
    r.onupgradeneeded = () => r.result.createObjectStore("workspace");
    r.onerror = () => fail(r.error);
    r.onsuccess = () => {
      db = r.result;
      ok();
    };
  });
}
async function storage(write) {
  if (!db) return;
  return new Promise((ok, fail) => {
    const tx = db.transaction("workspace", write ? "readwrite" : "readonly"),
      table = tx.objectStore("workspace");
    const req = write ? table.put(state, "current") : table.get("current");
    tx.oncomplete = () => ok(req.result);
    tx.onabort = () =>
      fail(Error("浏览器存储空间不足，请减少上传文件或恢复示例数据"));
  });
}
export function init() {
  state = { teams: {}, files: {}, events: [], commands: {}, codes: {}, seq: 0 };
}
export function run(write, fn) {
  async function op() {
    const saved = await storage(false);
    if (db) state = saved;
    const old = !db && write ? structuredClone(state) : null;
    try {
      const result = await fn();
      if (write) await storage(true);
      return result;
    } catch (e) {
      if (write) state = saved || old;
      throw e;
    }
  }
  let task = () =>
    navigator.locks ? navigator.locks.request(dbName, op) : op();
  let pending = chain.then(task, task);
  chain = pending.catch(() => {});
  return pending;
}
export async function reset() {
  if (!confirm("只清除此浏览器的拾光体验数据，恢复初始项目？")) return;
  await run(true, () => {
    state = null;
  });
  sessionStorage.removeItem("sg-brand");
  sessionStorage.removeItem("sg-user");
  location.replace(location.pathname);
}
