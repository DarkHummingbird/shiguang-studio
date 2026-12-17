import { register } from "../api/routes.mjs";
import { selectBrand } from "../api/workspace.mjs";
import { work } from "../workers/queue.mjs";
import { tick } from "../workers/scheduler.mjs";
import { state, check, open, run, reset, due } from "./store.mjs";
import { urlOf, pathOf, prepare } from "./platform.mjs";
import { label } from "./media.mjs";
import { seed } from "./seed.mjs";

const handlers = [];
function route(pattern, ...fns) {
  handlers.push({ path: pattern.slice(5).split("/"), fn: fns.at(-1) });
}
register({ get: route, post: route }, () => {});
const people = () =>
  ["demo", "blank"].flatMap((id) =>
    state.teams[id].members
      .filter((m) => !m.disabled)
      .map((m) => ({
        key: id + "/" + m.id,
        label: state.teams[id].name + " · " + m.name + " / " + m.role,
      })),
  );
function user() {
  const [team, id] = (sessionStorage.getItem("sg-user") ?? "demo/U0").split(
    "/",
  );
  let m = state.teams[team]?.members.find((m) => m.id === id && !m.disabled);
  check(m, "请选择体验身份", 401);
  return { ...m, team };
}
const params = (url) =>
  Object.fromEntries(new URLSearchParams(url.split("?")[1]));
async function invoke(path, body, key) {
  if (!state) {
    location.reload();
    throw Error("体验数据已重置");
  }
  const parts = path.split("?")[0].split("/");
  const handler = handlers.find(
    (h) =>
      h.path.length === parts.length &&
      h.path.every((v, i) => v.startsWith(":") || v === parts[i]),
  );
  check(handler, "未识别的体验操作", 404);
  let u = user(),
    query = params(path);
  await selectBrand(u, sessionStorage.getItem("sg-brand"));
  const req = { user: u, query, body, params: {}, get: () => key };
  handler.path.forEach((v, i) => {
    if (v.startsWith(":")) req.params[v.slice(1)] = parts[i];
  });
  let value, filename, mime;
  const res = {
    json(x) {
      value = filename
        ? new Blob([JSON.stringify(x, null, 2)], { type: "application/json" })
        : x;
    },
    attachment(x) {
      filename = x;
      return this;
    },
    type(x) {
      mime = x;
      return this;
    },
    send(x) {
      value = new Blob([x], {
        type: mime === "png" ? "image/png" : "application/zip",
      });
    },
    sendFile(k) {
      value = state.files[k]?.blob;
    },
  };
  await handler.fn(req, res);
  if (value instanceof Blob) return { blob: value, filename };
  return value === undefined ? null : JSON.parse(JSON.stringify(value));
}
let visible;
async function request(path, body, key = crypto.randomUUID()) {
  if (path === "login" || path === "logout") {
    if (body.key)
      check(
        people().some((m) => m.key === body.key),
        "请选择体验身份",
      );
    sessionStorage.setItem("sg-user", body.key || "out");
    visible = null;
    return {};
  }
  if (body instanceof File) body = await prepare(body);
  try {
    const result = await run(body !== undefined, () => invoke(path, body, key));
    if (path === "state") visible = result;
    return result;
  } catch (e) {
    if (!e.status) console.error(path, e);
    throw e;
  }
}
const images = new Map();
async function preload(d) {
  await Promise.all(
    d.assets
      .filter((a) => a.type === "image")
      .map(async (a) => {
        const f = state.files[pathOf(d.id, a.file)];
        if (!f || images.has(f.fingerprint)) return;
        const img = new Image();
        img.src = urlOf(f);
        await img.decode();
        images.set(f.fingerprint, img);
      }),
  );
}
const sheets = new Map();
function sheet(path, id, key) {
  if (sheets.has(path)) return sheets.get(path);
  const item = visible.sheets
    .find((s) => s.id === id)
    ?.cells.find((c) => c.id === key);
  if (!item?.valid) return;
  const file = visible.assets.find((a) => a.id === item.asset)?.file;
  const img = images.get(state.files[pathOf(visible.id, file)]?.fingerprint);
  if (!img) return;
  const raw = params(path).layout,
    l = raw ? JSON.parse(raw) : item.layout;
  const [x, y, size, pos, font, bg] = l || [50, 50, 100, 76, 19, "#fff"];
  const c = document.createElement("canvas"),
    g = c.getContext("2d");
  c.width = 900;
  c.height = 1200;
  g.fillStyle = bg;
  g.fillRect(0, 0, 900, 1200);
  const k =
      ((l ? Math.min : Math.max)(900 / img.width, 1200 / img.height) * size) /
      100,
    w = img.width * k,
    h = img.height * k;
  g.drawImage(img, ((900 - w) * x) / 100, ((1200 - h) * y) / 100, w, h);
  g.drawImage(label({ text: item.text, size: font, y: pos }, 900, 1200), 0, 0);
  let url = c.toDataURL();
  if (sheets.size >= 15) sheets.delete(sheets.keys().next().value);
  sheets.set(path, url);
  return url;
}
function resource(url) {
  const path = url.slice(5),
    [kind, id, name] = path.split("?")[0].split("/");
  if (kind === "voice") return "./app/voice.m4a";
  if (!visible) return;
  if (kind === "file") {
    const a = visible.assets.find((a) => a.id === id);
    return a && urlOf(state.files[pathOf(visible.id, a.file)]);
  }
  if (kind === "output" && !name.endsWith("zip") && !name.endsWith("json")) {
    const j = visible.jobs.find((j) => j.id === id);
    return (
      j &&
      urlOf(state.files[pathOf(visible.id, "jobs/" + j.run + "/out/" + name)])
    );
  }
  if (kind === "sheet" && name !== "download" && !params(path).export)
    return sheet(path, id, name);
  return "#sg-download/" + encodeURIComponent(path);
}
document.addEventListener("click", async (e) => {
  const a = e.target.closest('a[href^="#sg-download/"]');
  if (!a) return;
  e.preventDefault();
  try {
    const { blob, filename } = await request(
      decodeURIComponent(a.hash.slice(13)),
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = filename || "素材";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
  } catch (err) {
    alert(err.message);
  }
});
async function boot() {
  let temporary = false;
  try {
    await open();
  } catch {
    temporary = true;
  }
  await run(true, async () => {
    if (!state) {
      sessionStorage.removeItem("sg-brand");
      sessionStorage.removeItem("sg-user");
      await seed();
    }
  });
  if (temporary) alert("此浏览器未启用本地存储，刷新后将恢复初始示例。");
  globalThis.__sgPreview = {
    resource,
    people,
    reset,
    async request(...args) {
      const result = await request(...args);
      if (args[0] === "state") await preload(result);
      return result;
    },
  };
  await import("../apps/web/main.tsx");
  async function background() {
    try {
      if (!document.hidden) {
        if (!state) {
          location.reload();
          return;
        }
        const teams = Object.values(state.teams);
        const job = teams.find(
          (t) =>
            !t.settings.paused &&
            t.jobs.some(
              (j) =>
                j.status === "排队" ||
                (j.status === "执行中" && j.lease < Date.now()),
            ),
        );
        if (job)
          await run(true, async () => {
            if (state?.teams[job.id]) await work(job.id);
          });
        if (teams.some(due))
          await run(true, async () => {
            if (state) {
              await tick("demo");
              await tick("blank");
            }
          });
      }
    } catch (e) {
      console.error(e);
    } finally {
      setTimeout(background, 500);
    }
  }
  background();
}
boot().catch((e) => {
  console.error(e);
  const root = document.getElementById("root");
  root.textContent = "工作台加载失败，请刷新重试。";
  const btn = document.createElement("button");
  btn.textContent = "恢复初始数据";
  btn.onclick = reset;
  root.append(btn);
});
