import { askTeam, dispatch, missionView } from "./mission.mjs";
import { teamAction } from "./teamwork.mjs";
import { assistant, annotate } from "./assist.mjs";
import { track, record, dashboard, aggregate } from "./journey.mjs";
import { routine, followMetrics, discover, summary, planFor } from "./flow.mjs";
import { workspaceView, workspace, preferences } from "./workspace.mjs";
import { attribution, results } from "./attribution.mjs";
import { catalog } from "./catalog.mjs";
import { unlinkSync } from "node:fs";
import { itemChange, bindChanges, extendView, validDay } from "./audit.mjs";
import { followup } from "./followup.mjs";
import { guard, launch, readiness } from "./launch.mjs";
import { automate } from "./automation.mjs";
import {
  sharedRoutes,
  incoming,
  governance,
  governView,
  enforce,
} from "./governance.mjs";
import { scale } from "./scale.mjs";
import { publishing, channelView, publicationTasks } from "./publishing.mjs";
import { gate } from "./permissions.mjs";
import {
  growth,
  design,
  similarity,
  picture,
  packageSheet,
  sheetView,
} from "./growth.mjs";
import { gateway } from "./gateway.mjs";
import { enrich, intelligence } from "./intel.mjs";
import { production } from "./production.mjs";
import { delivery } from "./delivery.mjs";
import { ingest } from "./csv.mjs";

import {
  pool,
  update,
  load,
  tx,
  hash,
  event,
  uid,
  check,
  valid,
  find,
} from "./db.mjs";
import { execute, ops, view, admin, allowed } from "./core.mjs";
import { upload } from "./files.mjs";
import { resolve } from "node:path";
import { ports, health } from "./runtime.mjs";

export function register(app, raw) {
  async function signal(c, team) {
    let r = await c.query(
      "select seq from events where team=$1 and action not in ('attention','快照完成','拒绝访问') order by seq desc limit 1",
      [team],
    );
    return hash([team, r.rows[0]?.seq || 0]);
  }
  app.get("/api/changes", async (req, res) =>
    res.json({ stamp: await signal(pool, req.user.team), actor: req.user.id }),
  );
  async function read(u) {
    return tx(async (c) => {
      await c.query("set transaction isolation level repeatable read");
      let d = view(await load(c, u.team), u);
      d.stamp = await signal(c, u.team);
      return d;
    });
  }
  app.get("/api/workspaceReport", async (req, res) => {
    let u = req.user;
    check(admin(u) && u.team === u.workspace);
    let d = {};
    await workspaceView(u, d);
    res.json(
      await tx(async (c) => {
        await c.query("set transaction isolation level repeatable read");
        let brands = [];
        for (let b of d.brands)
          if (b.role === "负责人") brands.push(dashboard(await load(c, b.id)));
        return aggregate(brands);
      }),
    );
  });
  app.post("/api/agents/interpret", async (req, res) => {
    check(ops(req.user));
    res.json(askTeam(await read(req.user), req.user, req.body));
  });
  app.get("/api/state", async (req, res) => {
    let u = req.user,
      d = await read(u);
    await workspaceView(u, d);
    missionView(d, u);
    extendView(d, u);
    results(d, u);
    if (!ops(u))
      for (let s of d.snapshots) {
        for (let k of Object.keys(s.values))
          if (k.startsWith("custom_")) delete s.values[k];
        delete s.values.adCost;
        delete s.values.revenue;
      }
    enrich(d);
    for (const t of d.topics) if (t.auto || t.loop) t.plan = planFor(d, t);
    if (!ops(u)) delete d.settings.digest;
    else if (d.settings.routine?.on) d.settings.digest = summary(d);
    if (admin(u)) d.performance = dashboard(d);
    delete d.journeys;
    d.dialogues = d.dialogues.filter(
      (e) =>
        d.projects.some((p) => p.id === e.project) &&
        u.role !== "只读" &&
        u.role !== "审核人",
    );
    sheetView(d);
    channelView(d, u);
    if (ops(u)) d.todos = publicationTasks(d);
    governView(d, u);
    if (admin(u)) {
      d.readiness = { ...readiness(d), ports: ports(d), health: health() };
      d.backup = (
        await pool.query(
          "select action,at,object from events where team=$1 and action in ('快照完成','快照失败') order by seq desc limit 1",
          [u.team],
        )
      ).rows[0];
    } else d.rollouts = [];
    if (admin(u)) d.incoming = await incoming(pool, u.team);
    if (req.query.project)
      check(d.projects.some((p) => p.id === req.query.project));
    if (admin(u))
      d.events = (
        await pool.query(
          "select * from events where team=$1 order by seq desc limit 120",
          [u.team],
        )
      ).rows;
    res.json(d);
  });
  sharedRoutes(app);
  app.get("/api/voice", (req, res) =>
    res.sendFile(resolve("fixtures/voice.m4a")),
  );
  app.get("/api/similar/:id", async (req, res) =>
    res.json(
      await similarity(await read(req.user), req.params.id, req.query.q),
    ),
  );
  app.get("/api/sheet/:id/:cell", async (req, res) => {
    let d = await read(req.user),
      { id, cell } = req.params;
    if (cell === "download")
      return res
        .attachment("approved.zip")
        .send(await packageSheet(d, req.user, id));
    let item = find(find(d.sheets, id).cells, cell);
    if (req.query.layout) {
      check(ops(req.user) && !req.query.export);
      valid(
        typeof req.query.layout === "string" && req.query.layout.length < 100,
        "图层参数错误",
      );
      try {
        item = design(d, item, JSON.parse(req.query.layout));
      } catch {
        valid(false, "图层参数无效");
      }
    }
    if (req.query.export) {
      check(ops(req.user) && item.by);
      res.attachment("product.png");
    }
    res.type("png").send(await picture(d, item));
  });
  app.get("/api/report", async (req, res) => {
    check(ops(req.user));
    res.attachment("report.json").json((await read(req.user)).snapshots);
  });
  app.get("/api/output/:job/:name", async (req, res) => {
    let { job, name } = req.params,
      path = delivery(await read(req.user), req.user, job, name);
    if (name.endsWith(".zip") || name === "manifest.json") res.attachment(name);
    res.sendFile(path, { dotfiles: "allow" });
  });
  app.get("/api/file/:id", async (req, res) => {
    let d = await read(req.user),
      a = find(d.assets, req.params.id);
    check(allowed(a, { sku: a.sku, platform: a.platform }, "分析"));
    res.sendFile(resolve(".local/files", d.id, a.file), { dotfiles: "allow" });
  });
  app.post(
    "/api/upload",
    raw({ type: "application/octet-stream", limit: "80mb" }),
    async (req, res) => {
      let u = req.user;
      check(ops(u) || u.role === "制作");
      if (req.query.until) valid(validDay(req.query.until), "日期无效");
      let a = upload(u, req.body, req.query);
      try {
        await update(u.team, async (d, c) => {
          check(!find(d.members, u.id).disabled);
          if (a.sku) find(d.skus, a.sku);
          if (req.query.tags)
            a.tags = String(req.query.tags)
              .slice(0, 180)
              .split(/[,，\s]+/)
              .filter(Boolean);
          if (req.query.group)
            a.group = String(req.query.group).trim().slice(0, 60);
          d.assets.push(a);
          enforce(d);
          await event(u, "上传", a.id, {}, c);
        });
      } catch (e) {
        unlinkSync(resolve(".local/files", u.team, a.file));
        throw e;
      }
      res.json(a);
    },
  );
  app.post("/api/command", async (req, res) => {
    let b = req.body,
      u = req.user,
      id = req.get("Idempotency-Key");
    valid(
      id && id.length <= 100 && typeof b.action === "string",
      "需要请求编号与动作",
    );
    res.json(
      await update(
        u.team,
        async (d, c) => {
          check(!find(d.members, u.id).disabled);
          gate(d, u, b);
          let args = [u.team, u.id, id],
            digest = hash(b),
            old = (
              await c.query(
                "select * from commands where team=$1 and actor=$2 and id=$3",
                args,
              )
            ).rows[0];
          if (old) {
            check(old.digest === digest, "请求编号已用于其他内容", 409);
            return old.result;
          }
          guard(d, b);
          if (b.resume != null && b.state === "稍后")
            valid(validDay(b.resume), "请检查恢复日期");
          if (b.start != null && b.action === "weekly")
            valid(validDay(b.start), "请检查起始日期");
          if (b.until != null) valid(validDay(b.until), "请核对有效期");
          if (b.due != null && typeof b.due === "string")
            valid(validDay(b.due), "截止日无效");
          if (["rotateLogin", "addMember"].includes(b.action))
            valid(
              typeof b.login === "string" &&
                /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
                  b.login,
                ),
              "请重新生成登录码",
            );
          if (b.action === "addMember")
            check(u.workspace === d.id, "请在默认品牌添加工作空间成员");
          let rotated;
          if (b.action === "rotateLogin") {
            check(admin(u) && u.workspace === d.id);
            let member = find(d.members, b.id);
            valid(
              !member.disabled && member.role !== "负责人",
              "请选择启用中的普通成员",
            );
            let changed = await c.query(
              "update members set secret=$3 where team=$1 and id=$2 and secret<>$3",
              [d.id, member.id, hash(b.login)],
            );
            valid(changed.rowCount === 1, "登录码未变化");
            await c.query("delete from sessions where team=$1 and actor=$2", [
              d.id,
              member.id,
            ]);
            rotated = { id: member.id };
          }
          let r =
            rotated ??
            (await workspace(d, u, b, c)) ??
            dispatch(d, u, b) ??
            teamAction(d, u, b) ??
            assistant(d, u, b) ??
            annotate(d, u, b) ??
            track(d, u, b) ??
            routine(d, u, b) ??
            preferences(d, u, b) ??
            attribution(d, u, b) ??
            catalog(d, u, b) ??
            itemChange(d, u, b) ??
            followup(d, u, b) ??
            launch(d, u, b) ??
            (await governance(d, u, b, c)) ??
            automate(d, u, b) ??
            scale(d, u, b) ??
            publishing(d, u, b) ??
            growth(d, u, b) ??
            gateway(d, u, b) ??
            ingest(d, u, b) ??
            production(d, u, b) ??
            intelligence(d, u, b) ??
            execute(d, u, b);
          if (
            (b.action === "links" && b.save) ||
            b.action === "industry" ||
            b.action === "readPage"
          )
            discover(
              d,
              d.works.slice(-100).filter((w) => !w.id.match(/^W\d+$/)),
            );
          if (
            ["metric", "correct", "fastForward", "withdraw", "csv"].includes(
              b.action,
            ) &&
            !(b.action === "csv" && !b.save)
          )
            followMetrics(d);
          if (b.action === "sheetDesign")
            await picture(d, find(d.sheets, r.id).cells[0]);
          record(d, u, b, r);
          bindChanges(d, b);
          if (b.action === "addMember") {
            await c.query(
              "insert into members(team,id,name,role,secret) values($1,$2,$3,$4,$5)",
              [d.id, r.id, r.name, r.role, hash(b.login)],
            );
            d.settings.newMemberIds ??= [];
            d.settings.newMemberIds.push(r.id);
            for (let a of d.accounts)
              a.members ??= d.members
                .filter((m) => !m.disabled)
                .map((m) => m.id);
          }
          enforce(d);
          await event(
            u,
            b.action,
            b.id || b.topic || r.id,
            { rev: b.rev, result: r.ids || r.id },
            c,
          );
          await c.query("insert into commands values($1,$2,$3,$4,$5)", [
            ...args,
            digest,
            r,
          ]);
          return r;
        },
        ["render", "save", "candidate"].includes(b.action),
      ),
    );
  });
}
