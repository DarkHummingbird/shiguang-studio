import { valid, hash } from "./db.mjs";
import { statSync, writeFileSync } from "node:fs";
import { z } from "zod";
const inputs = {
  intel: z.object({ id: z.enum(["F0", "F1", "F2", "F3"]) }),
  analysis: z.object({ id: z.string().min(1) }),
  media: z.object({ id: z.string().min(1) }),
  publication: z.object({
    request: z.string().min(1),
    account: z.string().min(1),
    release: z.string().min(1),
    digest: z.string().min(1),
    confirmedBy: z.string().min(1),
  }),
  metrics: z.object({
    external: z.string().min(1),
    window: z.enum(["2h", "24h", "7d"]),
  }),
  billing: z.object({
    id: z.string().min(1),
    cost: z.number().int().nonnegative(),
  }),
};
export function contract(d, port, input) {
  valid(
    d.settings.mode === "fixture" &&
      Object.hasOwn(inputs, port) &&
      (!d.settings.ports ||
        !Object.hasOwn(d.settings.ports, port) ||
        d.settings.ports[port] === "fixture"),
    "当前环境禁止执行",
  );
  let data = inputs[port].safeParse(input);
  valid(data.success, "模拟接口输入无效 · " + port);
  return {
    port,
    version: 1,
    mode: "fixture",
    request: hash([d.id, port, data.data]),
  };
}
export function ports(d) {
  return Object.keys(inputs).map((port) => ({
    port,
    mode:
      d.settings.mode === "fixture" &&
      [undefined, "fixture"].includes(d.settings.ports?.[port])
        ? "fixture"
        : "disabled",
    version: 1,
  }));
}
let last = 0;
export function pulse(name) {
  if (!process.env.SG_RUN || process.env.TEST_SPACE || Date.now() - last < 5000)
    return;
  writeFileSync(".local/pulse-" + name, process.env.SG_RUN, { mode: 0o600 });
  last = Date.now();
}
import { readFileSync } from "node:fs";
export function health() {
  return Object.entries({ scheduler: 60, queue: 620, backup: 2400 }).map(
    ([name, max]) => {
      let age = null;
      try {
        let path = ".local/pulse-" + name;
        if (readFileSync(path, "utf8") === process.env.SG_RUN)
          age = Math.floor((Date.now() - statSync(path).mtimeMs) / 1000);
      } catch {}
      return { name, age, ok: age != null && age <= max };
    },
  );
}
export function origin(config, workspace) {
  if (!config) return null;
  const url = new URL(config);
  valid(
    url.protocol === "https:" &&
      url.origin === config &&
      /^org[a-f0-9]{32}$/.test(workspace || ""),
    "代理需要 HTTPS 来源和独立团队",
  );
  return url;
}
