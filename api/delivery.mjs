import { find, check, hash, valid } from "./db.mjs";
import { verify, ops, refs } from "./core.mjs";
import { resolve } from "node:path";
import fs from "node:fs";
export function delivery(d, u, job, name) {
  let j = find(d.jobs, job),
    p = find(d.projects, j.project);
  check(j.status === "完成" && j.files && Object.hasOwn(j.files, name));
  let copies = d.versions.filter((x) => x.draft.output === job);
  let v =
    copies.find((x) =>
      d.releases.some((r) => r.version === x.id && !r.withdrawn),
    ) || copies[0];
  if (name === "delivery.zip" || name === "manifest.json")
    check(
      ops(u) && v && d.releases.some((x) => x.version === v.id && !x.withdrawn),
    );
  let snapshot = v?.draft || p;
  check(snapshot.output === job);
  verify(d, snapshot);
  let path = resolve(".local/files", d.id, "jobs", j.run, "out", name);
  valid(hash(fs.readFileSync(path)) === j.files[name], "文件摘要不一致");
  return path;
}
