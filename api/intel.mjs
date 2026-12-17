import { analyseMedia } from "./assist.mjs";
import { applyProfile } from "./workspace.mjs";
import { uid, day, date, find, check, valid } from "./db.mjs";
import { ops, admin, txt, skuOK, allowed, refs, integer } from "./core.mjs";
import { sync, links, baseline } from "./providers.mjs";
import { execFileSync } from "node:child_process";
import { matureRows, scoreFor, weeks } from "./outcomes.mjs";
export function enrich(d) {
  const rows = matureRows(d);
  d.weeklyResults = weeks(rows);
  for (let w of d.works) {
    Object.assign(w, baseline(w));
    if (
      w.analysis &&
      !allowed(
        find(d.assets, w.analysis.id),
        { platform: w.platform, sku: null },
        "分析",
      )
    )
      delete w.analysis;
  }
  for (let t of d.topics) {
    let w = d.works.find((w) => w.id === t.works[0]),
      s = d.skus.find((x) => x.id === t.sku);
    t.blocked = !!t.withdrawn || !s || !skuOK(d, s);
    let src = d.sources.filter((x) => t.works.includes(x.work)).length;
    t.historyScore = scoreFor(rows, t, w);
    t.hasSource = src > 0;
    const scores = [
      t.blocked ? 0 : w?.product === s.product ? 98 : 75,
      w ? Math.min(100, (w.ratio || 0) * 22 + src * 8) : 0,
      s?.image &&
      allowed(find(d.assets, s.image), {
        sku: s.id,
        platform: w?.platform || "抖音",
      })
        ? 90
        : 45,
      t.historyScore?.value ?? null,
      w
        ? Math.max(
            0,
            100 - ((Date.parse(day()) - Date.parse(w.time)) / 86400000) * 3,
          )
        : 75,
    ];
    t.scores = scores.map((v) =>
      v === null ? null : Math.min(100, Math.round(v)),
    );
    let policy = d.settings.policy?.[t.sku];
    t.weights = policy?.until >= day() ? policy.weights : [30, 25, 20, 15, 10];
    t.coverage = t.weights.reduce(
      (a, n, i) => a + (t.scores[i] === null ? 0 : n),
      0,
    );
    t.score = Math.round(
      t.scores.reduce((a, x, i) => a + (x || 0) * t.weights[i], 0) / t.coverage,
    );
  }
}
export function intelligence(d, u, b) {
  let id = b.id;
  if (b.action === "feed") {
    check(admin(u));
    sync(d, find(d.feeds, id), b.op);
    return {};
  }
  if (b.action === "favourite") {
    let w = find(d.works, id);
    w.fav ??= [];
    w.fav = w.fav.includes(u.id)
      ? w.fav.filter((k) => k !== u.id)
      : [...w.fav, u.id];
    return {};
  }
  if (
    ![
      "links",
      "follow",
      "account",
      "product",
      "evidence",
      "rights",
      "respec",
      "recheck",
      "decision",
      "topic",
      "analyse",
    ].includes(b.action)
  )
    return null;
  check(ops(u) || (b.action === "analyse" && u.role === "制作"));
  switch (b.action) {
    case "links":
      return { items: links(d, txt(b.text, 20000), !!b.save) };
    case "follow": {
      let a = find(d.watch, id);
      a.on = !!b.on;
      a.group = txt(b.group);
      return {};
    }
    case "account": {
      check(admin(u));
      valid(["抖音", "小红书"].includes(b.platform), "平台无效");
      d.accounts.push({
        id: uid(),
        platform: b.platform,
        name: b.platform + " · " + txt(b.name),
        members: d.members
          .filter(
            (m) => !m.disabled && !d.settings.newMemberIds?.includes(m.id),
          )
          .map((m) => m.id),
      });
      return {};
    }
    case "product": {
      valid(!d.products.some((g) => g.code === txt(b.code)), "商品编号已存在");
      let product = uid(),
        sku = uid();
      d.products.push({
        id: product,
        name: txt(b.name),
        code: txt(b.code),
        limit: txt(b.limit),
        price: integer(+b.price),
      });
      d.skus.push({
        id: sku,
        product,
        name: txt(b.spec),
        fact: txt(b.fact),
        proof: txt(b.proof),
        until: txt(b.until),
        approved: u.name,
        rev: 1,
      });
      return { id: sku };
    }
    case "evidence": {
      let s = find(d.skus, id);
      if (b.image) {
        let a = find(d.assets, b.image);
        valid(a.type === "image" && a.sku === id, "原图必须精确绑定当前款");
        s.image = a.id;
      }
      Object.assign(s, {
        fact: txt(b.fact),
        proof: txt(b.proof),
        until: txt(b.until),
        revoked: !!b.revoked,
        approved: u.name,
        rev: s.rev + 1,
      });
      for (let p of d.projects.filter(
        (p) => p.sku === id && p.status !== "已通过",
      ))
        invalidate(p, "卖点证据变更");
      return {};
    }
    case "rights": {
      let a = find(d.assets, id);
      valid(!a.archived, "请先恢复回收站记录");
      a.revoked = !a.revoked;
      if (a.revoked)
        for (let p of d.projects.filter(
          (p) => refs(p).includes(id) && p.status !== "已通过",
        ))
          invalidate(p, "素材撤权");
      return {};
    }
    case "respec": {
      let p = find(d.projects, id),
        s = find(d.skus, b.sku);
      check(p.rev === b.rev, "请刷新", 409);
      valid(
        !p.closed && p.status !== "已通过" && s.product === p.fact.product,
        "不能修改已批准版本或跨商品换款",
      );
      valid(!p.parts.some((s) => s.locked), "请先解锁片段再换款");
      invalidate(p, "规格已修改");
      p.sku = s.id;
      applyProfile(d, p, p.profile?.override);
      p.fact = structuredClone(s);
      p.file = null;
      p.voice = null;
      delete p.tracks;
      for (let part of p.parts) {
        part.asset = s.image;
        part.rev++;
      }
      return {};
    }
    case "recheck": {
      let p = find(d.projects, id),
        s = find(d.skus, p.sku);
      check(p.rev === b.rev, "请刷新", 409);
      valid(p.recheck && skuOK(d, s), "请先补齐证据");
      p.fact = structuredClone(s);
      p.recheck = null;
      p.rev++;
      return {};
    }
    case "decision": {
      let t = find(d.topics, id);
      valid(
        ["稍后", "跳过", "候选", "待补资料", "纠正"].includes(b.state),
        "无效操作",
      );
      check(t.status !== "已采用", "该选题已被采用，请查看已有项目", 409);
      if (b.state === "稍后")
        valid(b.resume > day(), "请选择明天或更晚的提醒日期");
      if (b.state === "纠正") {
        valid(
          !d.projects.some((p) => p.topic === id && !p.closed),
          "已有项目，请在项目内换款或新建选题",
        );
        t.previous = t.sku;
        t.sku = find(d.skus, b.sku).id;
      }
      t.status = b.state === "纠正" ? "候选" : b.state;
      t.by = u.name;
      t.memo = b.memo?.trim() ? txt(b.memo, 200) : "";
      t.resume =
        b.state === "跳过"
          ? new Date(Date.parse(day()) + 7 * 86400000)
              .toISOString()
              .slice(0, 10)
          : b.state === "稍后"
            ? txt(b.resume)
            : null;
      return {};
    }
    case "topic": {
      let s = find(d.skus, b.sku),
        works = [...new Set(b.works || [])];
      works.forEach((id) => find(d.works, id));
      valid(works.length <= 40, "每题最多 40 份参考");
      let t = {
        id: uid(),
        created: date(),
        creator: u.name,
        structure: works
          .flatMap((id) =>
            (find(d.works, id).cuts || [])
              .filter((c) => !c.skip)
              .map((c) => c.kind),
          )
          .slice(0, 20),
        sku: s.id,
        title: txt(b.title),
        works,
        reason: txt(b.reason, 2000),
        status: "候选",
      };
      if (b.parent) {
        let r = find(d.publications, b.parent),
          v = find(d.versions, find(d.releases, r.release).version);
        valid(s.id === v.draft.sku, "对照需保留原款式");
        t.parent = r.id;
        t.hypothesis = t.reason;
        t.control = {
          account: r.account,
          version: v.id,
          ms: v.draft.parts.reduce((n, x) => n + x.ms, 0),
        };
      }
      d.topics.push(t);
      return { id: t.id };
    }
    case "analyse": {
      let w = find(d.works, id),
        a = find(d.assets, b.asset);
      valid(
        a.type === "video" &&
          a.seconds > 0 &&
          allowed(a, { sku: null, platform: w.platform }, "分析"),
        "需授权可分析的参考视频",
      );
      let frames = Array.from({ length: 3 }, (_, i) => {
        let at = +((a.seconds * i) / 3).toFixed(2);
        let rgb = execFileSync(
          "ffmpeg",
          [
            "-v",
            "error",
            "-ss",
            String(at),
            "-i",
            ".local/files/" + d.id + "/" + a.file,
            "-frames:v",
            "1",
            "-vf",
            "scale=1:1",
            "-pix_fmt",
            "rgb24",
            "-f",
            "rawvideo",
            "-",
          ],
          { timeout: 15000 },
        );
        valid(rgb.length === 3, "帧采样失败");
        return {
          at,
          rgb: rgb.toString("hex"),
          brightness: Math.round((rgb[0] + rgb[1] + rgb[2]) / 3),
        };
      });
      if (w.analysis?.id !== a.id) {
        w.cuts = w.cuts?.map((x) => ({ ...x, at: null }));
        w.cutRev = (w.cutRev || 0) + 1;
      }
      w.analysis = {
        ...(w.analysis?.id === a.id ? w.analysis : {}),
        id: a.id,
        frames,
        ...analyseMedia(d, a, w),
      };
      return {};
    }
    default:
      return null;
  }
}
export function invalidate(p, reason) {
  if (p.closed) return;
  if (p.status === "待审核") {
    p.status = "已退回";
    p.v++;
  }
  p.recheck = reason + " · 请核对文案、全部镜头和封面";
  p.rev++;
  p.output = null;
  p.file = null;
}
