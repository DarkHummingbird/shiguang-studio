import React, { useState } from "react";
import { useApp, Line } from "./ui";
export function Catalog() {
  let { act, d, open } = useApp(),
    [csv, set] = useState(""),
    [r, report] = useState<any>(),
    [choices, choose] = useState<number[]>([]),
    [busy, lock] = useState(false);
  const template =
    'brand,code,sku,name,price,priceUntil,category,audience,limit,spec,fact,proof,until,color,pack,barcode\n"' +
    d.name.replaceAll('"', '""') +
    '",EX-01,EX-01-A,样例毛巾,29,2028-12-31,家居,家庭,遵循水洗标,单条装,纯棉,水洗标,2028-12-31,米白,纸盒,00123';
  function reset(s) {
    set(s);
    report(null);
    choose([]);
  }
  let names = {
    name: "商品名",
    price: "售价",
    priceUntil: "价格有效期",
    category: "品类",
    audience: "人群",
    limit: "限制",
    spec: "规格",
    fact: "卖点",
    proof: "证据",
    until: "证据有效期",
    color: "颜色",
    pack: "包装",
    barcode: "条码",
  };
  return (
    <>
      <p>
        仅限 {d.name}。按商品编号和 SKU 匹配。售价单位为元，日期采用
        YYYY-MM-DD。颜色、包装和条码可留空。每批最多 500 行。
      </p>
      <a
        download="商品导入.csv"
        href={
          "data:text/csv;charset=utf-8," +
          encodeURIComponent("\uFEFF" + template)
        }
      >
        下载商品模板
      </a>
      <fieldset disabled={busy}>
        <input
          type="file"
          accept=".csv"
          onChange={async (e) => {
            let f = e.target.files?.[0];
            if (f) reset(await f.text());
          }}
        />
        <textarea
          aria-label="商品 CSV"
          value={csv}
          onChange={(e) => reset(e.target.value)}
        />
        <button
          disabled={!csv}
          onClick={async () => {
            lock(true);
            choose([]);
            report(await act("catalog", { csv }, true));
            lock(false);
          }}
        >
          预览商品
        </button>
        {r && (
          <>
            <h3>
              新增商品 {r.newProducts} · 新增规格 {r.newSkus}
            </h3>
            {r.errors.map((e) => (
              <Line key={e.line} title={"第 " + e.line + " 行"} sub={e.error} />
            ))}
            {r.changes.length > 0 && (
              <p>
                勾选需要覆盖的字段。未选项保留原值。商品字段影响所有款式，变更会触发草稿复核及暂停相关排期。
              </p>
            )}
            {r.changes.map((x, i) => (
              <label key={i} className="field">
                <span>
                  <input
                    type="checkbox"
                    checked={choices.includes(i)}
                    onChange={(e) =>
                      choose(
                        e.target.checked
                          ? [...choices, i]
                          : choices.filter((k) => k !== i),
                      )
                    }
                  />
                  第 {x.line} 行 · {x.sku} · {names[x.key]}　{x.old ?? "空"} →{" "}
                  {x.value}
                </span>
              </label>
            ))}
            <button
              className="pri"
              disabled={
                !!r.errors.length ||
                !(r.newProducts + r.newSkus + choices.length)
              }
              onClick={async () => {
                lock(true);
                let saved = await act("catalog", {
                  csv,
                  digest: r.digest,
                  save: true,
                  overwrite: choices,
                });
                lock(false);
                if (saved)
                  open(
                    "商品导入完成",
                    <p>
                      本次更新 {saved.edited} 个规格，包含新增 {saved.newSkus}{" "}
                      个。
                    </p>,
                  );
              }}
            >
              核实证据并导入
            </button>
          </>
        )}
      </fieldset>
    </>
  );
}
