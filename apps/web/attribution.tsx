import React, { useState } from "react";
import { Form, Line, Empty, useApp, money } from "./ui";
export function goalField(d, p?) {
  return [
    "kpiId",
    "自定义主指标（优先使用）",
    p?.kpi?.id || "",
    [
      { id: "", name: "使用上方主指标" },
      ...(d.settings.kpis || []).map((k) => ({
        id: k.id,
        name:
          k.name +
          " · v" +
          k.version +
          " · " +
          k.direction +
          " · " +
          k.window +
          " · " +
          (k.op === "合计" ? d.measures[k.left] : k.op),
      })),
    ],
    { required: false },
  ];
}
const cash = (key) =>
  ["attributed", "net", "returns", "revenue", "adCost"].includes(key);
const scale = (k, x) =>
  x == null
    ? "—"
    : x.toLocaleString("zh-CN", { maximumFractionDigits: 3 }) +
      (k.op === "比率 %"
        ? "%"
        : k.op === "倍数"
          ? " 倍"
          : cash(k.left) && (!k.right || cash(k.right))
            ? " 分（" + money(x) + "）"
            : "");
const today = () => new Date(Date.now() + 28800000).toISOString().slice(0, 16);
function Book({ old }: any) {
  let { d, get, act } = useApp(),
    [n, size] = useState(old?.lines.length || 1);
  let list = d.publications.map((r) => ({
    id: r.id,
    name:
      "#" + r.id + " · " + r.external + " · " + get("accounts", r.account).name,
  }));
  let skus = d.skus.map((s) => ({
    id: s.id,
    name: get("products", s.product).name + " · " + s.name,
  }));
  function amount(key, label, v = 0) {
    return [key, label, v / 100, "number", { min: 0, step: 0.01 }];
  }
  return (
    <>
      <p>
        按北京时间登记发布后 7
        天内的订单，金额用人民币元。多商品订单请分别填写每行实付和退款，同一单号只计一次。
      </p>
      <div className="bar auditbar">
        <button disabled={n >= 50} onClick={() => size(n + 1)}>
          增加拆分行
        </button>
        <button disabled={n === 1} onClick={() => size(n - 1)}>
          移除末行
        </button>
      </div>
      <Form
        fields={[
          ["number", "订单编号", old?.number, "text", { readOnly: !!old }],
          ["time", "下单时间", old?.time || today(), "datetime-local"],
          ["flow", "流量", old?.flow || "自然", ["自然", "投流", "混合"]],
          [
            "method",
            "归因依据",
            old?.method || "订单明细",
            ["订单明细", "平台归因"],
          ],
          amount("total", "订单实付（元）", old?.total),
          amount("refund", "订单退款（元）", old?.refund),
          ...Array.from({ length: n }, (_, i) => {
            let l = old?.lines[i];
            return [
              [
                "pub" + i,
                "第 " + (i + 1) + " 行 · 关联发布",
                l?.publication || list[0]?.id,
                list,
              ],
              ["sku" + i, "成交 SKU", l?.sku || skus[0]?.id, skus],
              amount("amount" + i, "分摊实付（元）", l?.amount),
              amount("back" + i, "分摊退款（元）", l?.refund),
            ];
          }).flat(),
          ...(old ? [["reason", "修订原因"]] : []),
        ]}
        submit="核对并登记"
        onSave={(x) =>
          act("bookOrder", {
            number: x.number,
            previous: old?.id,
            reason: x.reason,
            time: x.time,
            method: x.method,
            flow: x.flow,
            total: Math.round(+x.total * 100),
            refund: Math.round(+x.refund * 100),
            lines: Array.from({ length: n }, (_, i) => ({
              publication: x["pub" + i],
              sku: x["sku" + i],
              amount: Math.round(+x["amount" + i] * 100),
              refund: Math.round(+x["back" + i] * 100),
            })),
          })
        }
      />
    </>
  );
}
export function Attribution() {
  let { d, get, go, act, admin, open } = useApp(),
    [id, select] = useState(""),
    [group, set] = useState("sku");
  let list = d.settings.kpis || [],
    k = list.find((k) => k.id === id) || list.at(-1),
    report = d.attribution.find((x) => x.id === k?.id),
    fields = Object.entries(d.measures).map(([id, name]) => ({ id, name }));
  function title(x) {
    if (group === "sku") return get("skus", x)?.name + " · " + x;
    if (group === "project") return get("projects", x)?.title;
    if (group === "account") return get("accounts", x)?.name;
    if (group === "publication") return "#" + x;
    return x;
  }
  return (
    <section>
      <div className="bar auditbar">
        <h3>经营指标与归因</h3>
        {admin && (
          <>
            <button
              onClick={() =>
                open(
                  "新增非负整数回填字段",
                  <Form
                    fields={[
                      ["name", "字段名"],
                      ["unit", "单位", "次"],
                    ]}
                    submit="保存字段"
                    onSave={(x) => act("addField", x)}
                  />,
                )
              }
            >
              新增字段
            </button>
            <button
              onClick={() =>
                open(
                  "自定义经营指标",
                  <Form
                    fields={[
                      ["name", "指标名称"],
                      ["left", "指标 A", "net", fields],
                      [
                        "op",
                        "运算",
                        "合计",
                        ["合计", "差额", "比率 %", "倍数"],
                      ],
                      ["right", "指标 B", "adCost", fields],
                      ["window", "累计窗口", "7d", ["2h", "24h", "7d"]],
                      ["flow", "流量", "自然", ["自然", "投流", "混合"]],
                      [
                        "source",
                        "快照来源",
                        "自动择源",
                        ["自动择源", "模拟平台", "人工", "CSV"],
                      ],
                      ["direction", "达标方向", "至少", ["至少", "至多"]],
                    ]}
                    submit="保存指标版本"
                    onSave={async (x) => {
                      let a = await act("defineKpi", x);
                      if (a) select(a.id);
                    }}
                  >
                    <p>
                      合计只使用 A。差额为 A 减 B，比率和倍数使用 A 除以
                      B。同名保存新版本，不改历史项目。
                    </p>
                  </Form>,
                )
              }
            >
              定义指标
            </button>
          </>
        )}
        <button
          className="pri"
          disabled={!d.publications.length}
          onClick={() => open("归因订单", <Book />)}
        >
          登记订单
        </button>
      </div>
      {!k ? (
        <p>
          选择已有字段或添加自定义回填字段，定义公式后可按款式、作品与项目追溯。金额以分计算。
        </p>
      ) : (
        <>
          <div className="bar auditbar">
            <select
              aria-label="查看经营指标"
              value={k.id}
              onChange={(e) => select(e.target.value)}
            >
              {list.map((x) => (
                <option value={x.id} key={x.id}>
                  {x.name} · v{x.version}
                </option>
              ))}
            </select>
            <select
              aria-label="指标分组"
              value={group}
              onChange={(e) => set(e.target.value)}
            >
              {Object.entries({
                sku: "成交或发布 SKU",
                account: "账号",
                project: "项目",
                publication: "发布作品",
                platform: "平台",
              }).map(([key, value]) => (
                <option key={key} value={key}>
                  {value}
                </option>
              ))}
            </select>
            <strong>合计结果 {scale(k, report.total.value)}</strong>
          </div>
          <p>
            {d.measures[k.left]} · {k.op} {d.measures[k.right]}　
            {[k.window, k.flow, k.source].join(" · ")}　{report.total.reason}
          </p>
          <p>
            按发布配对后汇总计算。自动择源优先取字段齐全的模拟平台、人工或 CSV
            同一条快照。拆单金额只计分摊份额，订单按单号去重。快照指标只归发布款式，分摊指标归成交款式。两种成交额不能相加。
          </p>
          {report.groups[group].map((x) => (
            <Line
              key={x.id}
              title={title(x.id) + "　" + scale(k, x.value)}
              sub={
                x.reason ||
                "A " +
                  x.left +
                  (k.right ? " · B " + x.right : "") +
                  " · 有效记录 " +
                  x.count
              }
            >
              <button
                onClick={() =>
                  open(
                    "归因依据",
                    x.detail.map((l, i) => {
                      let s = get("snapshots", l.snapshot);
                      return (
                        <Line
                          key={i}
                          title={
                            "#" +
                            l.publication +
                            " · V" +
                            l.version +
                            " · " +
                            l.sku
                          }
                          sub={
                            <>
                              {" "}
                              {s
                                ? s.source + " r" + s.revision + " · " + s.at
                                : "无对应快照"}
                              <br />
                              订单{" "}
                              {l.orders
                                .map(
                                  (id) =>
                                    d.settings.orderBook.find(
                                      (o) => o.id === id,
                                    )?.number,
                                )
                                .join("、") || "—"}{" "}
                              · A {l.left ?? "—"} · B {l.right ?? "—"}
                            </>
                          }
                        >
                          <button onClick={() => go(4, 0, l.project)}>
                            定位项目
                          </button>
                        </Line>
                      );
                    }),
                  )
                }
              >
                查看归因
              </button>
            </Line>
          ))}
        </>
      )}
      <details>
        <summary>订单及修订历史 · {d.settings.orderBook.length} 条</summary>
        {d.settings.orderBook.map((o) => (
          <Line
            key={o.id}
            title={
              o.number +
              " · " +
              o.method +
              " · " +
              money(o.total - o.refund) +
              (o.superseded ? " · 已替代" : "")
            }
            sub={
              <>
                {o.time} · {o.flow} · {o.by} {o.reason}
                {o.lines.map((l, i) => (
                  <span key={i}>
                    <br />#{l.publication} · {l.sku} · {money(l.amount)} · 退款{" "}
                    {money(l.refund)}
                  </span>
                ))}
              </>
            }
          >
            {!o.superseded && (
              <button onClick={() => open("修订订单", <Book old={o} />)}>
                修订订单
              </button>
            )}
          </Line>
        ))}
      </details>
    </section>
  );
}
