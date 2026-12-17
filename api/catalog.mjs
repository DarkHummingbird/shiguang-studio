import { parse } from "csv-parse/sync";
import { check, valid, uid, hash } from "./db.mjs";
import { ops, integer, txt } from "./core.mjs";
import { validDay, bindChanges } from "./audit.mjs";
import { invalidate } from "./intel.mjs";
const product = [
    "name",
    "price",
    "priceUntil",
    "category",
    "audience",
    "limit",
  ],
  spec = ["spec", "fact", "proof", "until", "color", "pack", "barcode"];
export function catalog(d, u, b) {
  if (b.action !== "catalog") return;
  check(ops(u));
  let lines;
  try {
    lines = parse(b.csv, { trim: true, bom: true, skip_empty_lines: true });
  } catch {
    valid(false, "CSV 格式错误或列数不一致");
  }
  let head = lines.shift(),
    fields = ["brand", "code", "sku", ...product, ...spec];
  valid(
    head &&
      fields.every((k) => head.includes(k)) &&
      fields.length === head.length &&
      lines.length > 0 &&
      lines.length <= 500,
    "请使用导入模板，限 1 至 500 行",
  );
  let known = new Set(),
    groups = new Map(),
    changes = [],
    errors = [],
    newProducts = 0,
    newSkus = 0,
    revisions = [];
  for (let [i, line] of lines.entries()) {
    try {
      let row = Object.fromEntries(head.map((k, j) => [k, line[j]]));
      valid(row.brand === d.name, "品牌不匹配");
      for (let k of fields.slice(1, -3)) txt(row[k]);
      valid(/^\d+$/.test(row.price), "售价需为非负整数元");
      row.price = integer(+row.price);
      valid(validDay(row.priceUntil) && validDay(row.until), "日期无效");
      valid(
        /^[a-zA-Z0-9_-]{1,60}$/.test(row.sku) && !known.has(row.sku),
        "SKU 无效或批内重复",
      );
      valid(
        spec.every((k) => row[k].length <= 200),
        "规格资料过长",
      );
      let g = d.products.find((g) => g.code === row.code),
        s = d.skus.find((s) => s.id === row.sku);
      valid(!s || s.product === g?.id, "SKU 已属于其他商品");
      valid(!s?.revoked, "证据已撤销，请单独复核");
      let group = groups.get(row.code);
      valid(
        !group || product.every((k) => group.row[k] === row[k]),
        "同一商品跨行资料不一致",
      );
      function compare(obj, keys) {
        let patches = [];
        for (let key of keys) {
          let field = key === "spec" ? "name" : key;
          if (row[key] !== "" && row[key] !== obj?.[field]) {
            let change = {
              field,
              value: row[key],
              old: obj?.[field],
              index: -1,
            };
            if (obj) {
              change.index = changes.length;
              changes.push({
                line: i + 2,
                sku: row.sku,
                key,
                old: change.old,
                value: change.value,
              });
            }
            patches.push(change);
          }
        }
        return patches;
      }
      if (!group) {
        group = { row, g, patches: compare(g, product), items: [] };
        groups.set(row.code, group);
        if (!g) newProducts++;
      }
      group.items.push({ row, s, patches: compare(s, spec) });
      known.add(row.sku);
      if (!s) newSkus++;
      revisions.push([g?.id, g?.rev, s?.id, s?.rev]);
    } catch (e) {
      if (e.status !== 422) throw e;
      errors.push({ line: i + 2, error: e.message });
    }
  }
  let digest = hash([b.csv, revisions, changes, errors]);
  if (!b.save) return { digest, changes, errors, newProducts, newSkus };
  check(b.digest === digest, "商品资料已变化，请重新预览", 409);
  valid(!errors.length && Array.isArray(b.overwrite), "请先修正错误行");
  let overwrite = new Set(b.overwrite),
    edited = 0;
  function apply(obj, patches) {
    let edits = patches.filter((x) => x.index < 0 || overwrite.has(x.index));
    for (let x of edits) obj[x.field] = x.value;
    return edits.length > 0;
  }
  for (let { g, row, patches, items } of groups.values()) {
    if (!g) {
      g = { id: uid(), code: row.code };
      d.products.push(g);
    }
    let changed = apply(g, patches);
    if (changed) {
      g.rev = (g.rev || 0) + 1;
      g.by = u.name;
    }
    let affected = new Set(
      changed ? d.skus.filter((s) => s.product === g.id) : [],
    );
    for (let item of items) {
      let s = item.s;
      if (!s) {
        s = { id: item.row.sku, product: g.id, rev: 0 };
        d.skus.push(s);
      }
      if (apply(s, item.patches)) {
        affected.add(s);
        s.approved = u.name;
      }
    }
    for (let s of affected) {
      s.rev++;
      edited++;
      if (changed)
        for (let shop of Object.values(s.shop || {})) {
          shop.price = g.price;
          shop.status = g.off ? "下架" : "在售";
        }
      for (let p of d.projects.filter(
        (p) => p.sku === s.id && p.status !== "已通过",
      ))
        invalidate(p, "商品导入变更");
      bindChanges(d, { action: "evidence", id: s.id });
    }
  }
  return { edited, newProducts, newSkus };
}
