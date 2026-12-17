import { pulse } from "../api/runtime.mjs";
import { businessTeams } from "../api/workspace.mjs";
import {
  tx,
  load,
  pool,
  hash,
  date,
  uid,
  names,
  event,
  valid,
} from "../api/db.mjs";
import { gzipSync, gunzipSync } from "node:zlib";
import {
  existsSync,
  readFileSync,
  writeFileSync,
  renameSync,
  mkdirSync,
} from "node:fs";
import { resolve, dirname } from "node:path";
import { pathToFileURL } from "node:url";
const root = resolve(".local/backups"),
  objects = resolve(root, "objects");
export function media(d) {
  const files = d.assets.map((a) => [a.file, a.sha]);
  for (let j of d.jobs)
    for (let [n, h] of Object.entries(j.files || {}))
      files.push(["jobs/" + j.run + "/out/" + n, h]);
  for (let [n, h] of files)
    valid(
      /^[\w-]+\.[\w]+$|^jobs\/[\w-]+\/out\/[\w-]+\.[\w]+$/.test(n) &&
        /^[a-f0-9]{64}$/.test(h),
      "备份路径无效",
    );
  return files;
}
function store(path, bytes) {
  let tmp = path + "." + uid();
  writeFileSync(tmp, bytes, { mode: 0o600, flag: "wx" });
  renameSync(tmp, path);
}
export async function snapshot(team) {
  valid(/^[a-z0-9]+$/.test(team), "空间编号无效");
  mkdirSync(objects, { recursive: true, mode: 0o700 });
  let bundle = await tx(async (c) => {
    await c.query("set transaction isolation level repeatable read");
    let d = await load(c, team);
    let commands = (
      await c.query(
        "select actor,id,digest,result from commands where team=$1",
        [team],
      )
    ).rows;
    let events = (
      await c.query(
        "select actor,action,object,at,detail from events where team=$1 order by seq",
        [team],
      )
    ).rows;
    return { version: 1, at: date(), d, commands, events };
  });
  let files = media(bundle.d);
  for (let [n, h] of files) {
    let obj = resolve(objects, h);
    let buf = readFileSync(resolve(".local/files", team, n));
    valid(hash(buf) === h, "源文件校验失败");
    if (!existsSync(obj) || hash(readFileSync(obj)) !== h) store(obj, buf);
  }
  let data = gzipSync(JSON.stringify(bundle)),
    digest = hash(data);
  store(resolve(root, digest + ".gz"), data);
  await event({ team, name: "本地备份" }, "快照完成", digest, {
    files: files.length,
    at: bundle.at,
  });
  return { digest, at: bundle.at, files: files.length };
}
export async function restore(digest, target) {
  valid(
    /^[a-f0-9]{64}$/.test(digest) && /^restore[a-z0-9]+$/.test(target),
    "只允许还原到新的 restore 空间",
  );
  let bytes = readFileSync(resolve(root, digest + ".gz"));
  valid(hash(bytes) === digest, "快照摘要不符");
  let { d, version, commands, events } = JSON.parse(gunzipSync(bytes));
  valid(version === 1 && d.settings.mode === "fixture", "版本或环境不匹配");
  let dir = resolve(".local/files", target),
    keyfile = resolve(".local", target + ".json");
  valid(
    !existsSync(dir) &&
      !existsSync(keyfile) &&
      !(await pool.query("select 1 from teams where id=$1", [target])).rowCount,
    "恢复空间必须为空",
  );
  let files = media(d);
  for (let [, h] of files)
    valid(hash(readFileSync(resolve(objects, h))) === h, "媒体摘要不符");
  mkdirSync(dir, { mode: 0o700 });
  for (let [n, h] of files) {
    let f = resolve(dir, n);
    mkdirSync(dirname(f), { recursive: true, mode: 0o700 });
    store(f, readFileSync(resolve(objects, h)));
  }
  let keys = {};
  await tx(async (c) => {
    for (const row of d.settings.profiles || [])
      if (row.scope === "品牌" && row.id === d.id) row.id = target;
    await c.query("insert into teams values($1,$2,$3)", [
      target,
      d.name + " · 恢复副本",
      { ...d.settings, paused: true, restored: digest },
    ]);
    for (let m of d.members) {
      let k = uid();
      if (!m.disabled) keys[m.name] = k;
      await c.query(
        "insert into members(team,id,name,role,secret,disabled) values($1,$2,$3,$4,$5,$6)",
        [target, m.id, m.name, m.role, hash(k), !!m.disabled],
      );
    }
    for (let g of d.grants) g.revoked ??= date();
    for (let t of names)
      if (d[t]?.length)
        await c.query(
          "insert into " +
            t +
            "(team,id,data) select $1,x->>'id',x from jsonb_array_elements($2::jsonb) x",
          [target, JSON.stringify(d[t])],
        );
    for (let x of commands)
      await c.query("insert into commands values($1,$2,$3,$4,$5)", [
        target,
        x.actor,
        x.id,
        x.digest,
        x.result,
      ]);
    for (let x of events)
      await c.query(
        "insert into events(team,actor,action,object,at,detail) values($1,$2,$3,$4,$5,$6)",
        [target, x.actor, x.action, x.object, x.at, x.detail],
      );
    await event(
      { team: target, name: "本地恢复" },
      "隔离还原",
      digest,
      { files: files.length },
      c,
    );
    store(keyfile, JSON.stringify({ [target]: keys }));
  });
  return { target, files: files.length, events: events.length };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  process.umask(0o077);
  try {
    let [op, arg, target] = process.argv.slice(2);
    if (op === "restore") console.log(await restore(arg, target));
    else if (op === "snapshot") console.log(await snapshot(arg));
    else if (op === "watch") {
      for (;;) {
        for (let team of await businessTeams()) {
          try {
            await snapshot(team);
          } catch {
            console.error("快照失败", team);
            await event({ team, name: "本地备份" }, "快照失败").catch(() => {});
          }
        }
        pulse("backup");
        await new Promise((r) => setTimeout(r, 1800000));
      }
    } else throw Error("请选择 snapshot 或 restore");
  } finally {
    await pool.end();
  }
}
