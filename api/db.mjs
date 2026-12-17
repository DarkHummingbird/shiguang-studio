import pg from "pg";
import { resolve } from "node:path";
import { createHash, randomUUID } from "node:crypto";
export const pool = new pg.Pool({
  host: resolve(".local/pg"),
  port: 55467,
  user: "shiguang",
  database: "postgres",
  options: "-c timezone=Asia/Shanghai",
});
export const hash = (x) =>
    createHash("sha256")
      .update(
        typeof x === "string" || Buffer.isBuffer(x) ? x : JSON.stringify(x),
      )
      .digest("hex"),
  uid = randomUUID;
export const names =
  "accounts products skus works sources topics projects assets versions releases publications snapshots watch feeds alerts jobs ledger batches connections lookups evaluations scripts sheets schedules receipts experiments allocations matrices rules runs policies weeks grants rollouts journeys dialogues missions".split(
    " ",
  );
export function check(ok, message = "无权访问", status = 403) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
export const valid = (ok, msg) => check(ok, msg, 422);
export const find = (arr, id) => {
  let x = arr.find((v) => v.id === id);
  check(x);
  return x;
};
export async function event(u, action, object = "", detail = {}, c = pool) {
  await c.query(
    "insert into events(team,actor,action,object,detail) values($1,$2,$3,$4,$5)",
    [u.team, u.name, action, object, { role: u.role, ...detail }],
  );
}
export async function tx(fn) {
  const c = await pool.connect();
  try {
    await c.query("begin");
    const r = await fn(c);
    await c.query("commit");
    return r;
  } catch (e) {
    await c.query("rollback");
    throw e;
  } finally {
    c.release();
  }
}
export async function load(c, team, lock = false, thin = false) {
  let t = (
    await c.query(
      "select * from teams where id=$1" + (lock ? " for update" : ""),
      [team],
    )
  ).rows[0];
  check(t);
  t.members = (
    await c.query(
      "select id,name,role,disabled from members where team=$1 order by id",
      [team],
    )
  ).rows;
  const rows = await c.query(
    names
      .filter((k) => !thin || !["works", "sources"].includes(k))
      .map((n) => "select '" + n + "' k, data from " + n + " where team=$1")
      .join(" union all "),
    [team],
  );
  const collator = new Intl.Collator("en", { numeric: true });
  rows.rows.sort((a, b) => collator.compare(a.data.id, b.data.id));
  for (let n of names) t[n] = [];
  for (let { k, data } of rows.rows) t[k].push(data);
  return t;
}
export async function update(team, fn, thin = false) {
  return tx(async (c) => {
    const d = await load(c, team, true, thin),
      before = new Map(
        names.map((k) => [
          k,
          new Map(d[k].map((x) => [x.id, JSON.stringify(x)])),
        ]),
      );
    const r = await fn(d, c);
    for (let k of names) {
      const changes = d[k].filter(
        (x) => before.get(k).get(x.id) !== JSON.stringify(x),
      );
      if (changes.length)
        await c.query(
          "insert into " +
            k +
            "(team,id,data) select $1,x->>'id',x from jsonb_array_elements($2::jsonb) x on conflict(team,id) do update set data=excluded.data",
          [team, JSON.stringify(changes)],
        );
    }
    await c.query("update teams set settings=$2 where id=$1", [
      team,
      d.settings,
    ]);
    return r;
  });
}
export const date = () => new Date().toISOString(),
  day = () => new Date(Date.now() + 28800000).toISOString().slice(0, 10);
