import { tx, pool, uid, valid, hash, date, event } from "../api/db.mjs";
import { initialize } from "../api/gateway.mjs";
import { feeds } from "../api/flow.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";
export async function provision(name, owner, isolated = false) {
  valid(
    name?.trim() && name.length <= 50 && owner?.trim() && owner.length <= 28,
    "请提供团队名称和负责人姓名",
  );
  const team =
      (isolated === true ? "empty" : "org") + uid().replaceAll("-", ""),
    login = uid(),
    path = ".local/" + team + ".json";
  await tx(async (c) => {
    await c.query("insert into teams values($1,$2,$3)", [
      team,
      name.trim(),
      {
        limit: 50000,
        dual: false,
        mode: "fixture",
        born: date(),
        operational: isolated !== true,
      },
    ]);
    await c.query(
      "insert into members(team,id,name,role,secret) values($1,$2,$3,$4,$5)",
      [team, "U0", owner.trim(), "负责人", hash(login)],
    );
    let fresh = { connections: [] };
    initialize(fresh);
    for (let [table, rows] of [
      ["feeds", feeds()],
      ["connections", fresh.connections],
    ])
      for (let x of rows)
        await c.query(
          "insert into " + table + "(team,id,data) values($1,$2,$3)",
          [team, x.id, x],
        );
    await event({ team, name: owner }, "创建空白团队", team, {}, c);
    mkdirSync(".local/files/" + team, { recursive: true, mode: 0o700 });
    writeFileSync(path, JSON.stringify({ [team]: { [owner.trim()]: login } }), {
      flag: "wx",
      mode: 0o600,
    });
  });
  return { team, path };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  try {
    console.log(await provision(process.argv[2], process.argv[3]));
  } finally {
    await pool.end();
  }
