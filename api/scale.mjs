import { words, layers, validateTracks } from "./trackcheck.mjs";
import { z } from "zod";
import { uid, find, valid, date, check, hash } from "./db.mjs";
import { ops, make, admin, adopt, allowed, verify, txt } from "./core.mjs";
import { hasAccount } from "./permissions.mjs";
import { production, budget } from "./production.mjs";
import { publishing } from "./publishing.mjs";
const percent = z.number().int().min(0).max(200);
const zoom = z.number().min(100).max(180);
const timeline = z.object({
  music: z.string(),
  words: words.optional(),
  layers: layers.optional(),
  gain: percent,
  mix: percent,
  offset: z.number().int().min(-5000).max(5000),
  cover: z.number().int().nonnegative(),
  keys: z
    .array(
      z.object({
        id: z.string(),
        start: zoom,
        end: zoom,
        trim: z.number().int().min(0).max(60000),
        fade: z.boolean(),
      }),
    )
    .max(20),
});
function can(d, u, p) {
  check(hasAccount(d, u, p.account) && make(u, p));
}
function schedule(d, u, row) {
  let { id } = publishing(d, u, {
    ...row,
    action: "schedule",
    behavior: "成功",
  });
  row.slot = id;
  find(d.schedules, id).batchLocked = true;
}
export function scale(d, u, b) {
  switch (b.action) {
    case "timeline": {
      let p = find(d.projects, b.id);
      can(d, u, p);
      check(p.rev === b.rev, "草稿已更新，请刷新", 409);
      valid(
        p.format === "视频" &&
          !p.file &&
          ["制作中", "已退回"].includes(p.status),
        "请选择可编辑分镜",
      );
      let r = timeline.safeParse(b.tracks);
      valid(r.success, "请核对时间、音量及缩放");
      let a = r.data;
      valid(
        a.cover < p.parts.reduce((n, s) => n + s.ms, 0) &&
          a.keys.length === p.parts.length &&
          p.parts.every((s) => a.keys.some((x) => s.id === x.id)),
        "封面超时或镜头已变更",
      );
      if (a.music) {
        let m = find(d.assets, a.music);
        valid(m.type === "audio" && allowed(m, p), "配乐未授权");
      }
      validateTracks(d, p, a);
      p.tracks = a;
      p.rev++;
      p.output = null;
      p.saved = date();
      return { rev: p.rev };
    }
    case "series": {
      check(ops(u));
      let p = find(d.projects, b.id);
      can(d, u, p);
      let angles = [
        ...new Set(
          txt(b.angles, 500)
            .split(/[，,\n]/)
            .map((x) => x.trim())
            .filter(Boolean),
        ),
      ];
      valid(
        angles.length >= 1 &&
          angles.length <= 8 &&
          Array.isArray(b.accounts) &&
          b.accounts.length &&
          angles.length * b.accounts.length <= 24,
        "每批最多 8 个角度、24 份稿件",
      );
      for (let a of b.accounts) check(hasAccount(d, u, a));
      let ids = [],
        errors = [];
      for (let variant of angles) {
        let x = adopt(d, u, {
          ...p,
          kpiId: p.kpi?.id,
          threshold: p.threshold == null ? null : p.threshold / 100,
          accounts: b.accounts,
          variant,
          angle: variant,
          owner: b.owner,
          title: variant + " · " + find(d.topics, p.topic).title,
        });
        ids.push(...x.ids);
        errors.push(...x.errors);
      }
      return { ids, errors };
    }
    case "continueSeries": {
      check(ops(u));
      valid(
        Array.isArray(b.ids) && b.ids.length > 0 && b.ids.length <= 24,
        "请选择 1–24 个项目",
      );
      let rows = [];
      for (let id of new Set(b.ids)) {
        let p = find(d.projects, id);
        can(d, u, p);
        let row = { id };
        rows.push(row);
        try {
          verify(d, p);
          valid(
            !p.file && !p.output && ["制作中", "已退回"].includes(p.status),
            "已有成品或版本锁定",
          );
          valid(
            !p.parts.some(
              (s) =>
                s.kind.includes("实拍") &&
                (!s.asset || find(d.assets, s.asset).type !== "video"),
            ),
            "请补充实拍证据",
          );
          valid(
            p.parts.every((s) => s.asset) &&
              !d.jobs.some(
                (j) =>
                  j.project === id &&
                  j.kind === "候选" &&
                  ["执行中", "排队", "待核对"].includes(j.status),
              ),
            "请先完成人工选版",
          );
          valid(budget(d, p).free >= 0 && budget(d).free >= 0, "预算不足");
          let job = production(d, u, { action: "render", id, rev: p.rev });
          row.job = job.id;
        } catch (e) {
          if (e.status !== 422) throw e;
          row.reason = e.message;
        }
      }
      return { rows };
    }
    case "matrix": {
      check(ops(u));
      valid(
        Array.isArray(b.rows) && b.rows.length >= 1 && b.rows.length <= 20,
        "请勾选 1–20 条排期",
      );
      let owner = find(d.members, b.owner);
      check(ops(owner) && !owner.disabled);
      let m = { id: uid(), owner: owner.id, at: date(), rows: [], by: u.name };
      for (let x of b.rows) {
        let p = find(d.projects, x.id);
        check(hasAccount(d, u, p.account) && hasAccount(d, owner, p.account));
        valid(
          p.release &&
            x.release === p.release &&
            p.status === "已通过" &&
            !m.rows.some((r) => r.account === p.account),
          "每账号请选择一个当前通过版",
        );
        let row = {
          account: p.account,
          id: p.id,
          release: p.release,
          version: p.v,
          when: txt(x.when),
          history: [],
        };
        try {
          schedule(d, u, row);
        } catch (e) {
          if (e.status !== 422) throw e;
          row.reason = e.message;
        }
        m.rows.push(row);
      }
      m.digest = hash(m.rows.map((r) => [r.id, r.release, r.when, r.slot]));
      d.matrices.push(m);
      return { id: m.id, digest: m.digest };
    }
    case "approveMatrix": {
      check(admin(u));
      let m = find(d.matrices, b.id);
      valid(!m.approved && m.digest === b.digest, "请核对最新批次");
      for (let r of m.rows) {
        if (!r.slot) continue;
        let s = find(d.schedules, r.slot);
        if (s.status !== "待确认") continue;
        try {
          publishing(d, u, {
            action: "confirmSlot",
            id: s.id,
            digest: s.digest,
          });
        } catch (e) {
          if (e.status !== 422) throw e;
          s.status = "已暂停";
          s.reason = e.message;
          s.next = null;
        }
      }
      m.approved = { at: date(), by: u.name };
      return { id: m.id };
    }
    case "repairSlot": {
      check(admin(u));
      let m = find(d.matrices, b.id),
        r = find(m.rows, b.project);
      valid(
        m.approved &&
          r.release === b.release &&
          (!r.slot ||
            ["失败", "已暂停", "已取消"].includes(
              find(d.schedules, r.slot).status,
            )),
        "只可补发已确认批次的受阻项",
      );
      r.history.push({ slot: r.slot, reason: r.reason, when: r.when });
      r.when = txt(b.when);
      delete r.reason;
      schedule(d, u, r);
      let s = find(d.schedules, r.slot);
      return publishing(d, u, {
        action: "confirmSlot",
        id: s.id,
        digest: s.digest,
      });
    }
  }
}
