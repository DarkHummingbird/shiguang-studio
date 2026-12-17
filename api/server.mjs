import express from "express";
import { register } from "./routes.mjs";
import { pool, uid, hash, check, event } from "./db.mjs";
import { selectBrand } from "./workspace.mjs";
import { origin, health } from "./runtime.mjs";
let restricted = process.env.SG_WORKSPACE || null;
let proxy = origin(process.env.SG_ORIGIN, restricted);
const app = express(),
  port = Number(process.env.PORT || 4317);
process.umask(0o077);
app.use((req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "Cache-Control": "private,no-store",
    "Content-Security-Policy":
      "default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'",
  });
  const local = ["localhost:" + port, "127.0.0.1:" + port].includes(
    req.headers.host,
  );
  check(local || proxy?.host === req.headers.host);
  req.secureOrigin = !local;
  if (req.secureOrigin) check(req.get("X-Forwarded-Proto") === "https");
  if (req.method === "POST") {
    check(req.get("X-Studio") === "1");
    check(
      req.secureOrigin
        ? req.get("origin") === proxy.origin
        : !req.get("origin") ||
            req.get("origin") === "http://" + req.headers.host,
    );
  }
  next();
});
app.use(express.static("dist"), express.json({ limit: "3mb" }));
app.get("/healthz", async (req, res) => {
  await pool.query("select 1");
  let ok = health().every((x) => x.ok);
  res.status(ok ? 200 : 503).json({ ok });
});
app.post("/api/login", async (req, res) => {
  let key = uid(),
    r = await pool.query(
      "insert into sessions select $1,team,id,now()+interval '12 hours' from members where secret=$2 and not disabled and ($3::text is null or team=$3) returning actor",
      [hash(key), hash(String(req.body.key).trim()), restricted],
    );
  check(r.rowCount, "登录码无效", 401);
  res
    .cookie("studio" + port, key, {
      sameSite: "strict",
      httpOnly: true,
      secure: req.secureOrigin,
    })
    .json({ ok: true });
});
app.use("/api", async (req, res, next) => {
  const token = hash(
    req.headers.cookie?.match(
      new RegExp("(?:^|; )studio" + port + "=([^;]+)"),
    )?.[1] || "",
  );
  let u = (
    await pool.query(
      "select m.team,m.id,m.name,m.role from sessions s join members m on m.team=s.team and m.id=s.actor where token=$1 and expires>now() and not m.disabled",
      [token],
    )
  ).rows[0];
  check(u && (!restricted || u.team === restricted), "请登录", 401);
  req.user = u;
  if (req.path === "/logout" && req.method === "POST") {
    await pool.query("delete from sessions where token=$1", [token]);
    return res.json({});
  }
  await selectBrand(u, req.query.brand);
  next();
});
register(app, express.raw);
app.use(async (err, req, res, next) => {
  if (err.status === 403 && req.user)
    await event(req.user, "拒绝访问", req.route?.path || req.path.slice(0, 80));
  if (!(err.status >= 400 && err.status < 600)) {
    console.error("内部错误", req.method, req.route?.path, err.code || 500);
    err.status = 500;
    err.message = "服务异常，请检查日志";
  }
  res
    .status(err.status || 500)
    .json({ error: err.status ? err.message : "服务异常，请检查日志" });
});
app.listen(port, "127.0.0.1", () =>
  console.log("拾光 http://127.0.0.1:" + port),
);
