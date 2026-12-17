import { available, Collaborators } from "./teamwork";
import React, { useState } from "react";
import { useApp, Form, Line, money, Empty } from "./ui";
export function Members() {
  let { admin, act, open, d } = useApp();
  let members = d.members.filter((m) => !m.disabled && m.role !== "负责人");
  return admin ? (
    <>
      <button
        disabled={!members.length}
        onClick={() =>
          open(
            "轮换成员登录码",
            <Form
              fields={[["id", "成员", members[0]?.id, members]]}
              submit="使旧码和已有会话失效"
              onSave={async (x) => {
                let login = crypto.randomUUID();
                if (await act("rotateLogin", { ...x, login }))
                  open(
                    "请安全保存新登录码",
                    <>
                      <p>仅本次显示</p>
                      <code>{login}</code>
                    </>,
                  );
              }}
            />,
          )
        }
      >
        轮换登录码
      </button>
      <button
        onClick={() =>
          open(
            "新建本地成员",
            <Form
              fields={[
                ["name", "姓名"],
                ["role", "角色", "只读", ["只读", "制作", "运营", "审核人"]],
              ]}
              submit="创建成员"
              onSave={async (x) => {
                let login = crypto.randomUUID();
                if (await act("addMember", { ...x, login }))
                  open(
                    "请安全保存登录码",
                    <>
                      <p>{x.name} · 仅在创建时显示，勿公开分享</p>
                      <code>{login}</code>
                    </>,
                  );
              }}
            />,
          )
        }
      >
        添加成员
      </button>
    </>
  ) : null;
}
export function ProductTools({ g }) {
  let { ops, open, act } = useApp();
  return (
    <>
      <p>
        {g.off
          ? "已下架 · 暂停采用与发布"
          : g.priceUntil
            ? "价格有效至 " + g.priceUntil
            : ""}{" "}
        {g.category}　{g.audience}
      </p>
      {ops && (
        <div className="row">
          <button
            onClick={() =>
              open(
                "商品资料与上下架",
                <Form
                  fields={[
                    [
                      "status",
                      "状态",
                      g.off ? "下架" : "上架",
                      ["上架", "下架"],
                    ],
                    ["price", "售价（元）", g.price, "number", { min: 0 }],
                    [
                      "priceUntil",
                      "价格有效期",
                      g.priceUntil || "2028-12-31",
                      "date",
                    ],
                    ["category", "品类", g.category],
                    ["audience", "适用人群", g.audience],
                    ["limit", "限制", g.limit],
                  ]}
                  submit="确认变更"
                  onSave={(x) =>
                    act("manageProduct", {
                      ...x,
                      price: +x.price,
                      id: g.id,
                      rev: g.rev || 0,
                      off: x.status === "下架",
                    })
                  }
                >
                  <p>保存后各规格需要复核，相关排期会暂停。历史版本保留。</p>
                </Form>,
              )
            }
          >
            编辑商品
          </button>
          <button
            onClick={() =>
              open(
                "添加规格 · " + g.name,
                <Form
                  fields={[
                    ["code", "SKU 编号"],
                    ["name", "规格名称"],
                    ["fact", "核实卖点"],
                    ["proof", "证明资料"],
                    ["until", "证据有效期", "2028-12-31", "date"],
                  ]}
                  submit="保存规格"
                  onSave={(x) => act("newSku", { ...x, id: g.id })}
                />,
              )
            }
          >
            新增 SKU
          </button>
        </div>
      )}
    </>
  );
}
import { goalField } from "./attribution";
export function ProjectTools({ p }) {
  let { d, open, act, dirty } = useApp(),
    ref = { id: p.id, rev: p.rev };
  return (
    <div className="row">
      <button
        disabled={dirty}
        onClick={() =>
          open(
            "项目设置",
            <Form
              fields={[
                [
                  "owner",
                  "负责人",
                  p.owner,
                  available(d, p, ["负责人", "运营", "制作"]),
                ],
                ["due", "截止日期", p.due, "date"],
                ["goal", "主指标", p.goal || "商品点击率"],
                goalField(d, p),
                [
                  "threshold",
                  "达标阈值（按所选单位）",
                  p.threshold == null ? "" : p.threshold / 100,
                  "number",
                  { min: 0, step: 0.01, required: false },
                ],
                [
                  "target",
                  "目标时长（秒）",
                  p.target || 30,
                  "number",
                  { min: 1, max: 600 },
                ],
                [
                  "budget",
                  "项目预算（元）",
                  p.budget / 100,
                  "number",
                  { min: 0, step: 0.01 },
                ],
              ]}
              submit="保存项目设置"
              onSave={(x) =>
                act("projectSetup", {
                  ...ref,
                  ...x,
                  collaborators: [x.collaborators || []].flat(),
                  budget: Math.round(+x.budget * 100),
                  target: +x.target,
                })
              }
            >
              <Collaborators p={p} />
            </Form>,
          )
        }
      >
        调整分派与预算
      </button>
      <button
        disabled={dirty}
        onClick={() =>
          open(
            "取消制作并保留历史",
            <Form
              fields={[["reason", "取消原因"]]}
              submit="确认取消制作"
              onSave={(x) => act("closeDraft", { ...ref, ...x })}
            />,
          )
        }
      >
        取消制作
      </button>
    </div>
  );
}
export function Credit({ j }) {
  let { d, admin, act, open } = useApp();
  if (!admin) return null;
  return (
    <>
      {j.gross != null && <small>累计已退 {money(j.gross - j.cost)}</small>}
      {j.status === "完成" &&
        j.cost > 0 &&
        !d.allocations.some((x) => x.job === j.id) && (
          <button
            onClick={() =>
              open(
                "登记本地退款回执",
                <Form
                  fields={[
                    ["receipt", "唯一回执号"],
                    [
                      "amount",
                      "退款（元）",
                      j.cost / 100,
                      "number",
                      { min: 0.01, max: j.cost / 100, step: 0.01 },
                    ],
                    ["reason", "原因"],
                  ]}
                  submit="登记退款"
                  onSave={(x) =>
                    act("receiptCredit", {
                      ...x,
                      id: j.id,
                      amount: Math.round(+x.amount * 100),
                    })
                  }
                >
                  <p>仅冲减本地统计，不会发起支付或退款。</p>
                </Form>,
              )
            }
          >
            登记退款
          </button>
        )}
    </>
  );
}
const cn = (t) => new Date(t + 28800000).toISOString().slice(0, 16);
export function Month({ rows }) {
  let { d, ops, act, open, get, go } = useApp(),
    [base, set] = useState(d.today),
    [month, toggle] = useState(false);
  let anchor = new Date(base + "T00:00:00Z"),
    day = 86400000;
  if (month) anchor.setUTCDate(1);
  let first = anchor.getTime() - ((anchor.getUTCDay() + 6) % 7) * day;
  function jump(n) {
    if (month) anchor.setUTCMonth(anchor.getUTCMonth() + n);
    else anchor.setUTCDate(anchor.getUTCDate() + 7 * n);
    set(anchor.toISOString().slice(0, 10));
  }
  function can(s) {
    return ops && !s.batchLocked && ["待确认", "已排期"].includes(s.status);
  }
  function change(s, to = cn(s.due).slice(0, 10)) {
    if (!can(s)) return go(4, 0, s.project);
    open(
      "调整排期 · 北京时间",
      <Form
        fields={[
          ["when", "新时间", to + cn(s.due).slice(10), "datetime-local"],
        ]}
        submit="保存改期"
        onSave={async (x) => {
          if (await act("moveSlot", { id: s.id, due: s.due, when: x.when }))
            set(x.when.slice(0, 10));
        }}
      >
        <p>
          {s.title} · {get("accounts", s.account).name}
        </p>
        <p>旧排期取消，新排期需重新确认。冲突时保留原排期。</p>
      </Form>,
    );
  }
  return (
    <>
      <div className="bar auditbar">
        <strong>{base.slice(0, 7)}</strong>
        <button onClick={() => jump(-1)}>上一{month ? "月" : "周"}</button>
        <button onClick={() => set(d.today)}>今天</button>
        <button onClick={() => jump(1)}>下一{month ? "月" : "周"}</button>
        <button onClick={() => toggle(!month)}>
          {month ? "周视图" : "月视图"}
        </button>
      </div>
      <div className="slotgrid">
        {Array.from({ length: month ? 42 : 7 }, (_, k) => {
          let iso = new Date(first + day * k).toISOString().slice(0, 10);
          return (
            <div
              key={iso}
              data-date={iso}
              className={iso === d.today ? "now" : ""}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                let s = rows.find(
                  (s) => s.id === e.dataTransfer.getData("text/plain"),
                );
                if (s && can(s)) change(s, iso);
              }}
            >
              <small>
                周{"一二三四五六日"[k % 7]} {iso.slice(5)}
              </small>
              {rows
                .filter(
                  (s) => cn(s.due).startsWith(iso) && s.status !== "已取消",
                )
                .map((s) => (
                  <button
                    key={s.id}
                    title={get("accounts", s.account).name + " · " + s.title}
                    draggable={can(s)}
                    onDragStart={(e) =>
                      e.dataTransfer.setData("text/plain", s.id)
                    }
                    onClick={() => change(s)}
                  >
                    {cn(s.due).slice(11)} {s.status}
                    <br />
                    {s.title}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
      <p>点击或拖动未执行的单项排期可改期。矩阵批次请在账号矩阵核对。</p>
    </>
  );
}
export function Summary() {
  let { get, d, go, open } = useApp(),
    [win, w] = useState("24h"),
    [flow, f] = useState("自然"),
    [source, a] = useState("全部来源"),
    [group, g] = useState("账号");
  let groups = new Map<string, any[]>(),
    priority = ["模拟平台", "人工", "CSV"];
  for (let r of d.publications) {
    let x = d.snapshots
      .filter(
        (s) =>
          !s.withdrawn &&
          s.publication === r.id &&
          s.window === win &&
          s.flow === flow &&
          (source === "全部来源" || s.source === source),
      )
      .sort(
        (a, b) =>
          priority.indexOf(a.source) - priority.indexOf(b.source) ||
          b.revision - a.revision,
      )[0];
    if (!x) continue;
    let v = get("versions", get("releases", r.release).version).draft,
      account = get("accounts", r.account),
      key =
        group === "账号"
          ? account.platform + " · " + account.name + " #" + account.id
          : group === "SKU"
            ? v.sku
            : account.platform;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push({ ...x.values, r, x, v });
  }
  function sum(arr, k) {
    let rows = arr.filter((x) => x[k] != null);
    return rows.length ? rows.reduce((n, x) => n + x[k], 0) : null;
  }
  function rate(arr, n, m) {
    let paired = arr.filter((x) => x[n] != null && x[m] != null),
      den = sum(paired, m);
    return den ? ((sum(paired, n) * 100) / den).toFixed(2) + "%" : "—";
  }
  let list = [...groups].sort(
      ([, a], [, b]) => sum(b, "views") - sum(a, "views"),
    ),
    max = Math.max(1, ...list.map(([, r]) => sum(r, "views")));
  return (
    <section>
      <div className="bar auditbar">
        <h3>效果总览</h3>
        {[
          [win, w, ["2h", "24h", "7d"]],
          [flow, f, ["自然", "投流", "混合"]],
          [source, a, ["全部来源", ...priority]],
          [group, g, ["账号", "SKU", "平台"]],
        ].map(([v, change, options]: any, i) => (
          <select
            key={i}
            aria-label={["累计窗口", "流量类型", "回收来源", "分组依据"][i]}
            value={v}
            onChange={(e) => change(e.target.value)}
          >
            {options.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ))}
      </div>
      <p>
        每条发布只计一次，按模拟平台、人工、CSV
        顺序取最新有效修订。比率仅计分子和分母均已回填的记录，缺失显示为 —。
      </p>
      {d.weeklyResults?.length > 0 && (
        <details>
          <summary>周达标作品 · 满 7 天的发布</summary>
          <p>
            按北京时间周一归组，按发布前锁定的自定义指标或自然流量商品点击率判定。含投流作品单列。仅用于模拟验收。
          </p>
          {d.weeklyResults.map((r) => (
            <Line
              key={r.key}
              title={r.key}
              sub={
                "达标 " +
                r.passed +
                " 条 · 可判断 " +
                r.eligible +
                " / " +
                r.total +
                " · 覆盖率 " +
                ((100 * r.eligible) / r.total).toFixed(1) +
                "%"
              }
            />
          ))}
        </details>
      )}
      {!list.length ? (
        <Empty>该窗口还没有有效快照</Empty>
      ) : (
        <div className="resulttable">
          <table>
            <thead>
              <tr>
                {[
                  group,
                  "作品",
                  "播放或阅读",
                  "互动率",
                  "完播率",
                  "商品点击率",
                  "订单",
                  "退款",
                  "成交额",
                  "投放",
                ].map((k) => (
                  <th key={k}>{k}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {list.map(([key, arr]) => (
                <tr key={key}>
                  <td>
                    <button
                      onClick={() =>
                        open(
                          key + " · " + win,
                          arr.map(({ r, x, v, views }) => (
                            <Line
                              key={r.id}
                              title={v.title}
                              sub={
                                "#" +
                                r.id +
                                " · " +
                                x.source +
                                " r" +
                                x.revision +
                                " · 浏览 " +
                                (views ?? "—")
                              }
                            >
                              <button onClick={() => go(4, 0, r.project)}>
                                追溯项目
                              </button>
                            </Line>
                          )),
                        )
                      }
                    >
                      {key}
                    </button>
                  </td>
                  <td>{arr.length}</td>
                  <td>
                    <meter value={sum(arr, "views") || 0} max={max} />{" "}
                    {sum(arr, "views") ?? "—"}
                  </td>
                  {[
                    rate(arr, "likes", "views"),
                    rate(arr, "completed", "views"),
                    rate(arr, "clicks", "exposure"),
                    sum(arr, "orders"),
                    sum(arr, "refunds"),
                    ...["revenue", "adCost"].map((k) =>
                      sum(arr, k) == null ? "—" : money(sum(arr, k)),
                    ),
                  ].map((x, i) => (
                    <td key={i}>{x ?? "—"}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
