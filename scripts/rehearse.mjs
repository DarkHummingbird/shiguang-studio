import { pool, uid, hash } from "../api/db.mjs";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const c = await pool.connect();
try {
  await c.query("begin");
  let schema = "qa_" + uid().replaceAll("-", "");
  await c.query("create schema " + schema);
  await c.query("set local search_path to " + schema);
  async function migrate(from, to) {
    for (let n = from; n <= to; n++)
      await c.query(
        readFileSync(
          "migrations/" + String(n).padStart(3, "0") + ".sql",
          "utf8",
        ),
      );
  }
  await migrate(1, 4);
  await c.query("insert into teams values('old','演练','{}')");
  await c.query("insert into members values('old','U0','测试','负责人',$1)", [
    hash(uid()),
  ]);
  for (let [table, id, data] of [
    ["accounts", "A", {}],
    ["products", "G", {}],
    ["skus", "S", { product: "G" }],
    ["topics", "T", {}],
    [
      "projects",
      "P",
      { account: "A", topic: "T", sku: "S", format: "视频", variant: "历史" },
    ],
    ["versions", "V", { project: "P" }],
    ["releases", "R", { version: "V" }],
    ["publications", "1", { account: "A", external: "TEST", release: "R" }],
    ["snapshots", "D", { publication: "1", values: { orders: 0 } }],
  ])
    await c.query("insert into " + table + "(team,id,data) values($1,$2,$3)", [
      "old",
      id,
      { id, ...data },
    ]);
  let verify = async () => {
    let r = await c.query(
      "select s.data from snapshots s join publications p on p.id=s.publication_id join releases r on r.id=p.release_id join versions v on v.id=r.version_id join projects x on x.id=v.project_id",
    );
    assert.equal(r.rows[0].data.values.orders, 0);
  };
  await c.query("savepoint before7");
  await migrate(5, 10);
  await migrate(1, 10);
  await verify();
  await c.query("rollback to savepoint before7");
  await verify();
  assert.equal(
    (await c.query("select to_regclass('rollouts') k")).rows[0].k,
    null,
  );
  console.log("R6 历史数据、幂等升级、回退验证均通过");
} finally {
  await c.query("rollback");
  c.release();
  await pool.end();
}
