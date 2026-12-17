// Local preflight. No claim is made about audio or pixels.
import { day } from "./db.mjs";
const amount =
  /(\d+(?:\.\d+)?)\s*(毫升|公升|升|千克|公斤|克|ml|kg|g|l)(?![a-z])/gi;
function quantities(text) {
  return Array.from(
    String(text || "")
      .normalize("NFKC")
      .matchAll(amount),
    (m) => {
      const u = m[2].toLowerCase(),
        weight = ["kg", "g", "克", "千克", "公斤"].includes(u);
      return {
        text: m[0],
        index: m.index,
        kind: weight ? "重量" : "容量",
        value: Math.round(
          +m[1] * (["ml", "g", "毫升", "克"].includes(u) ? 1 : 1000) * 1000,
        ),
      };
    },
  );
}
function fields(p) {
  let rows = [
      ["标题", p.title],
      ["正文", p.body],
    ],
    ms = 0;
  if (p.file) return rows;
  for (const [i, s] of (p.parts || []).entries()) {
    rows.push([
      p.format === "图文"
        ? "第 " + (i + 1) + " 页"
        : "第 " + (i + 1) + " 镜 · " + ms / 1000 + "s",
      s.text,
    ]);
    ms += s.ms || 0;
  }
  let words = p.tracks?.words || [];
  if (words.length) rows.push(["逐词字幕", words.map((x) => x.text).join("")]);
  for (const [i, l] of (p.tracks?.layers || []).entries())
    rows.push([
      "图层 " + (i + 1) + " · " + (l.start || 0) / 1000 + "s",
      l.text,
    ]);
  return rows;
}
export function inspectCopy(p, s) {
  const issues = [],
    add = (where, quote, why, fix) => issues.push({ where, quote, why, fix });
  const spec = quantities(s.name),
    reference = spec.length ? spec : quantities(s.fact);
  const banned = (p.profile?.values.avoid || "")
    .split(/[,，、]/)
    .map((v) => v.trim())
    .filter(Boolean);
  for (const [where, raw] of fields(p)) {
    if (!raw) continue;
    const line = raw.normalize("NFKC").replace(/[\s\u200B-\u200D\uFEFF]/g, "");
    const warn = (why, fix) => add(where, raw, why, fix);
    for (const term of banned) {
      const word = term.normalize("NFKC").replace(/\s/g, "");
      if (word && line.includes(word))
        warn("请移除偏好中禁用的表达 · " + term, "按品牌规范改写该句");
    }
    const claims = line.replace(
      /(?:不承诺|无法保证|不保证|不能保证|并非)(?:百分(?:之)?百|100%|绝对有效)/g,
      "",
    );
    if (
      /包治|绝对有效|(?:百分(?:之)?百|100%)(?:有效|见效|去除|保证|安全|成功|无害|去污|消除|改善)|百分百(?!棉)/.test(
        claims,
      )
    )
      warn("请删除未经核实的绝对化承诺", "改用已核实的商品事实");
    for (const n of quantities(line)) {
      const refs = reference.filter((v) => v.kind === n.kind);
      if (!refs.length) continue;
      const prefix = line.slice(0, n.index);
      if (
        !/(净含量|净重|规格|容量|每瓶|每袋|每盒|包装|标准装|旅行装|本品)(?:为|是|约|有|含|[:·]){0,3}$/.test(
          prefix,
        )
      )
        continue;
      if (refs.length === 1 && refs[0].value !== n.value)
        warn(
          "净含量或规格不符 · " + n.text,
          "请按 " + s.name + " 核对，依据为 " + refs[0].text + " · " + s.proof,
        );
    }
  }
  return issues;
}
export function inspectProject(d, p) {
  const s = d.skus.find((s) => s.id === p.sku);
  if (!s) return [{ where: "商品", why: "找不到规格", fix: "请重新绑定商品" }];
  const issues = inspectCopy(p, s);
  if (
    !s.proof ||
    !s.fact ||
    s.revoked ||
    s.until < day() ||
    p.fact?.rev !== s.rev ||
    p.recheck ||
    d.products.find((g) => g.id === s.product)?.off
  )
    issues.unshift({
      where: "商品证据",
      quote: s.name,
      why: "证据缺失、已变更或过期",
      fix: "复核规格与卖点证明",
    });
  if (p.tracks?.stale && !p.file)
    issues.push({ where: "字幕", why: "分镜已变更", fix: "重新校时并保存" });
  const files = [
    ["成片", p.file],
    ["配音", p.voice],
    ["音乐", p.tracks?.music],
    ...p.parts.map((part, i) => [
      p.format === "图文" ? "第 " + (i + 1) + " 页" : "第 " + (i + 1) + " 镜",
      part.asset,
    ]),
    ...(p.tracks?.layers || []).map((l, i) => ["图层 " + (i + 1), l.asset]),
  ];
  for (const [where, id] of files) {
    if (!id) continue;
    let a = d.assets.find((a) => a.id === id);
    if (
      !a ||
      a.revoked ||
      a.archived ||
      a.until < day() ||
      !["自有", "已授权"].includes(a.right) ||
      (a.sku && a.sku !== p.sku) ||
      !["全部", p.platform].includes(a.platform)
    )
      issues.push({
        where,
        quote: a?.name || id,
        why: "素材授权、规格或平台不匹配",
        fix: "请换用有效素材",
      });
  }
  return issues;
}
