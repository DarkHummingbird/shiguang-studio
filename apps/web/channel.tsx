import { ReviewReport } from "./mission";
import React, { useState, useEffect } from "react";
import { useApp, Form, Line, Empty, money } from "./ui";
import { canReview, Approval, ReviewInfo } from "./teamwork";
import { Output } from "./studio";
const cn = (v) =>
  new Date(v).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
function Authorization() {
  const { d, act, open, admin } = useApp();
  return (
    <section>
      <div className="head">
        平台授权<span className="tag">仅本地模拟</span>
      </div>
      <p>只控制模拟排期与回收。修改授权后，未执行的排期将暂停，需重新确认。</p>
      {d.accounts.map((a) => {
        let auth = a.authorization,
          ok = auth?.enabled && auth.until >= d.today;
        return (
          <Line
            key={a.id}
            title={a.name}
            sub={
              ok
                ? "已模拟授权 · 有效至 " + auth.until
                : auth?.enabled
                  ? "已过期"
                  : "未授权"
            }
          >
            {admin && (
              <>
                <button
                  onClick={() =>
                    open(
                      "模拟授权 · " + a.name,
                      <Form
                        fields={[["until", "授权截止日", "2028-12-31", "date"]]}
                        submit="确认模拟授权"
                        onSave={(v) =>
                          act("authorize", { ...v, id: a.id, enabled: true })
                        }
                      >
                        授权仅在当前工作空间生效，不会访问外部平台。
                      </Form>,
                    )
                  }
                >
                  {ok ? "重新授权" : "模拟授权"}
                </button>
                {ok && (
                  <button
                    onClick={() =>
                      act("authorize", {
                        id: a.id,
                        enabled: false,
                        until: auth.until,
                      })
                    }
                  >
                    撤销授权
                  </button>
                )}
              </>
            )}
          </Line>
        );
      })}
    </section>
  );
}
function Plan({ p }: any) {
  let { go, act, get } = useApp(),
    [timed, set] = useState(false);
  return (
    <>
      <p>
        {get("accounts", p.account).name} · {p.title} · V{p.v}
      </p>
      <div className="seg">
        {["立即", "指定时间"].map((k, i) => (
          <button
            className={timed === !!i ? "on" : ""}
            key={k}
            onClick={() => set(!!i)}
          >
            {k}
          </button>
        ))}
      </div>
      <Form
        fields={[
          ...(timed
            ? [["when", "计划时间（北京）", "", "datetime-local"]]
            : []),
          ["behavior", "模拟回执", "成功", ["成功", "超时后成功", "明确失败"]],
          ["promotion", "活动类型", "常规", ["常规", "促销"]],
          ["traffic", "流量条件", "仅自然", ["仅自然", "含投流"]],
        ]}
        submit="创建待确认排期"
        onSave={async (a) => {
          let r = await act("schedule", {
            id: p.id,
            release: p.release,
            when: a.when || "立即",
            behavior: a.behavior,
            promotion: a.promotion,
            paid: a.traffic === "含投流",
          });
          if (r) go(5, 2);
        }}
      >
        <p>创建后需人工再次确认，不会向外部平台发帖。</p>
      </Form>
    </>
  );
}
export function ScheduleButton({ p }: any) {
  let { open, ops, get, go, d } = useApp(),
    a = get("accounts", p.account);
  if (!ops || p.status !== "已通过") return null;
  return a.authorization?.enabled && a.authorization.until >= d.today ? (
    <button onClick={() => open("安排模拟发布", <Plan p={p} />)}>
      安排模拟发布
    </button>
  ) : (
    <button onClick={() => go(9, 5)}>查看平台授权</button>
  );
}
import { Month } from "./operations";
function Slots() {
  let { d, get, act, open, refresh, go } = useApp(),
    [account, set] = useState(""),
    [date, choose] = useState("");
  useEffect(() => {
    if (!d.schedules.some((s) => s.next)) return;
    let timer = setInterval(refresh, 5000);
    return () => clearInterval(timer);
  }, [d]);
  const target = location.hash.split("/")[3];
  let rows = d.schedules
    .filter(
      (s) =>
        (!target || target === s.id) &&
        (!account || s.account === account) &&
        (!date || new Date(s.due + 28800000).toISOString().startsWith(date)),
    )
    .sort((a, b) => b.due - a.due);
  return (
    <>
      <section>
        <div className="head">
          发布日历 · 北京时间
          <button onClick={() => go(9, 5)}>平台授权设置</button>
        </div>
        <div className="row">
          <input
            type="date"
            value={date}
            onChange={(e) => choose(e.target.value)}
          />
          <select value={account} onChange={(e) => set(e.target.value)}>
            <option value="">全部账号</option>
            {d.accounts.map((a) => (
              <option value={a.id} key={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          <button onClick={() => refresh()}>刷新排期</button>
        </div>
        <div className="note">
          本地排期演练 ·
          仅人工确认的排期会执行。请求超时会在一分钟后查原回执，禁止重复发起。
        </div>
        {target ? (
          <button onClick={() => go(5, 2)}>查看全部排期</button>
        ) : (
          (account || date) && (
            <button
              onClick={() => {
                set("");
                choose("");
              }}
            >
              重置筛选
            </button>
          )
        )}
        <Month rows={rows} />
        {!rows.length && (
          <Empty>
            {date || account || target
              ? "没有匹配的排期"
              : "从下方已通过的项目创建排期"}
          </Empty>
        )}
        {rows.map((s) => (
          <Line
            key={s.id}
            title={s.title + " · V" + s.version}
            sub={
              <>
                {cn(s.due)} · {get("accounts", s.account).name} ·{" "}
                {s.paid ? "含投流" : "自然"}
                <br />
                请求 {s.request.slice(0, 8)} ·{" "}
                {s.external || s.reason || s.behavior}
              </>
            }
          >
            <span
              className={"tag " + (s.status === "已发布" ? "green" : "gold")}
            >
              {s.status}
            </span>
            {s.status === "待确认" && s.batchLocked && (
              <button onClick={() => go(5, 4)}>核对批次</button>
            )}
            {s.status === "待确认" && !s.batchLocked && (
              <button
                className="pri"
                onClick={() =>
                  open(
                    "核对模拟发布",
                    <Form
                      submit="确认模拟发布"
                      onSave={() =>
                        act("confirmSlot", { id: s.id, digest: s.digest })
                      }
                    >
                      <h3>{s.title}</h3>
                      <p>
                        {get("accounts", s.account).name} · {cn(s.due)}
                      </p>
                      <p>
                        锁定 V{s.version} · {s.digest.slice(0, 20)}
                      </p>
                      <Output
                        p={
                          get("versions", get("releases", s.release).version)
                            .draft
                        }
                      />
                    </Form>,
                  )
                }
              >
                核对排期
              </button>
            )}
            {["待确认", "已排期"].includes(s.status) && (
              <button onClick={() => act("cancelSlot", { id: s.id })}>
                取消排期
              </button>
            )}
            {s.status === "待核对" && (
              <button onClick={() => act("querySlot", { id: s.id })}>
                查询原回执
              </button>
            )}
            {s.status === "已发布" && (
              <button onClick={() => go(6, 2)}>回收表现</button>
            )}
            {["失败", "已暂停"].includes(s.status) && (
              <button onClick={() => go(4, 0, s.project)}>返回项目</button>
            )}
          </Line>
        ))}
      </section>
      <section>
        <h3>可排期成品</h3>
        {d.projects
          .filter((p) => p.status === "已通过")
          .map((p) => (
            <Line key={p.id} title={p.title} sub={p.platform + " · V" + p.v}>
              <ScheduleButton p={p} />
            </Line>
          ))}
      </section>
    </>
  );
}
function Collection() {
  let { d, get, ops, act, open, refresh, go } = useApp();
  let rows = d.publications.filter((p) => p.environment === "fixture");
  return (
    <>
      <section>
        <div className="head">
          自动回收 · 模拟平台<button onClick={() => refresh()}>刷新快照</button>
        </div>
        <p>
          发布满 2 小时、24 小时、7
          天后自动回收。快进只影响当前模拟记录。各窗口展示累计值，金额为人民币。
        </p>
        {!rows.length && <Empty>模拟发布成功后会在此显示</Empty>}
      </section>
      {rows.map((p) => {
        let snaps = d.snapshots
          .filter((x) => x.publication === p.id && x.source === "模拟平台")
          .sort((a, b) => a.revision - b.revision);
        return (
          <section key={p.id}>
            <Line
              title={"#" + p.id + " · " + get("accounts", p.account).name}
              sub={
                p.external +
                " · " +
                cn(p.time) +
                " · " +
                (p.problem ||
                  (p.next ? "下次 " + cn(p.next) : "全部窗口已回收"))
              }
            >
              <button onClick={() => go(4, 0, p.project)}>追溯</button>
              {ops &&
                p.next &&
                ["2h", "24h", "7d"].map((window) => (
                  <button
                    key={window}
                    onClick={() => act("fastForward", { id: p.id, window })}
                  >
                    快进 {window}
                  </button>
                ))}
            </Line>
            {!!snaps.length && (
              <div className="table">
                <table>
                  <thead>
                    <tr>
                      {[
                        "窗口",
                        "流量",
                        "版本",
                        "播放 / 阅读",
                        "曝光",
                        "点击",
                        "订单",
                        "退款单",
                        "成交额",
                        "投流费",
                        "操作",
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {snaps.map((x) => {
                      let v = x.values;
                      return (
                        <tr key={x.id}>
                          {[
                            x.window,
                            x.flow,
                            "r" + x.revision,
                            v.views,
                            v.exposure,
                            v.clicks,
                            v.orders,
                            v.refunds,
                            money(v.revenue),
                            money(v.adCost),
                          ].map((value, i) => (
                            <td key={i}>{value}</td>
                          ))}
                          <td>
                            {x.reason && <small>{x.reason}　</small>}
                            {ops && !snaps.some((z) => z.previous === x.id) && (
                              <button
                                className="link"
                                onClick={() =>
                                  open(
                                    "更正平台数据",
                                    <Form
                                      fields={[
                                        ["reason", "更正原因"],
                                        ...[
                                          "clicks",
                                          "orders",
                                          "refunds",
                                          "revenue",
                                          "adCost",
                                        ].map((k, i) => [
                                          k,
                                          [
                                            "点击",
                                            "订单",
                                            "退款订单",
                                            "成交额（分）",
                                            "投流费（分）",
                                          ][i],
                                          v[k],
                                          "number",
                                          { min: 0 },
                                        ]),
                                      ]}
                                      submit="保存新修订"
                                      onSave={({ reason, ...values }) =>
                                        act("correct", {
                                          id: x.id,
                                          reason,
                                          values,
                                        })
                                      }
                                    />,
                                  )
                                }
                              >
                                更正
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </>
  );
}
function NewExperiment() {
  let { d, act, get } = useApp();
  return (
    <Form
      fields={[
        ["hypothesis", "单变量假设", "提前商品出场能提高商品点击率"],
        ["window", "观察窗口", "7d", ["2h", "24h", "7d"]],
        ["source", "来源", "模拟平台", ["模拟平台", "CSV", "人工"]],
        ["flow", "流量", "自然", ["自然", "投流", "混合"]],
      ]}
      submit="建立对照"
      onSave={(v) =>
        act("experiment", {
          ...v,
          a: d.publications
            .filter((p) => v["group" + p.id] === "A")
            .map((p) => p.id),
          b: d.publications
            .filter((p) => v["group" + p.id] === "B")
            .map((p) => p.id),
        })
      }
    >
      {d.publications.map((p) => (
        <Line
          key={p.id}
          title={"#" + p.id + " · " + get("accounts", p.account).name}
          sub={p.external}
        >
          <select name={"group" + p.id}>
            <option>不参与</option>
            <option>A</option>
            <option>B</option>
          </select>
        </Line>
      ))}
    </Form>
  );
}
function Experiments() {
  let { d, ops, act, open } = useApp();
  return (
    <>
      <section>
        <div className="head">
          对照实验 · 商品点击率
          {ops && (
            <button
              className="pri"
              onClick={() => open("选择实验组", <NewExperiment />)}
            >
              创建实验
            </button>
          )}
        </div>
        <p>
          按组汇总点击与曝光后计算。单组不足 5
          条仅作观察，口径不同不合并，不自动调权。
        </p>
      </section>
      {d.experiments.map((e) => (
        <section key={e.id}>
          <div className="head">
            {e.hypothesis}
            {ops && (
              <button onClick={() => act("recompute", { id: e.id })}>
                重新评估
              </button>
            )}
          </div>
          <p>
            {e.source} · {e.window} · {e.flow}　A 组 #{e.a.join("、#")}　B 组 #
            {e.b.join("、#")}
          </p>
          {[...e.history].reverse().map((x) => (
            <Line
              key={x.at}
              title={x.status}
              sub={cn(x.at) + " · " + x.reasons.join("、")}
            >
              {x.sets.map((s, i) => (
                <div key={i}>
                  <b>
                    {i ? "B" : "A"} 组 ·{" "}
                    {s.rate == null ? "—" : (s.rate * 100).toFixed(2) + "%"}
                  </b>
                  <p>
                    {s.rows.length} / {s.count} 个样本 · {s.clicks} /{" "}
                    {s.exposure}
                  </p>
                </div>
              ))}
            </Line>
          ))}
        </section>
      ))}
    </>
  );
}
function Costs() {
  let { d, act, ops, open, get } = useApp();
  return (
    <section>
      <h3>跨项目成本分摊</h3>
      <p>
        分摊不产生新支出。基于同一选题的两个项目分配，按分取整，余数留给另一项目。
      </p>
      {d.projects.map((p) => (
        <Line
          key={p.id}
          title={p.title + " · " + p.platform}
          sub={"分摊后成本 " + money(p.allocatedCost)}
        />
      ))}
      {d.jobs
        .filter((j) => j.cost > 0)
        .map((j) => {
          let p = get("projects", j.project),
            others = d.projects.filter(
              (o) => o.topic === p.topic && o.id !== p.id,
            ),
            a = d.allocations.find((a) => a.job === j.id);
          return (
            <Line
              key={j.id}
              title={(j.model || j.kind) + " · " + money(j.cost)}
              sub={p.title + " · " + p.platform}
            >
              {a
                ? a.items.map((x) => (
                    <span className="tag" key={x.project}>
                      {get("projects", x.project).platform} {money(x.amount)}
                    </span>
                  ))
                : ops &&
                  !!others.length && (
                    <button
                      onClick={() =>
                        open(
                          "分摊制作成本",
                          <Form
                            fields={[
                              [
                                "other",
                                "共同使用项目",
                                others[0].id,
                                others.map((o) => ({
                                  id: o.id,
                                  name: o.platform + " · " + o.title,
                                })),
                              ],
                              [
                                "percent",
                                "本项目比例（%）",
                                50,
                                "number",
                                { min: 1, max: 99 },
                              ],
                            ]}
                            submit="确认分摊"
                            onSave={(a) => act("allocate", { ...a, job: j.id })}
                          />,
                        )
                      }
                    >
                      分摊费用
                    </button>
                  )}
            </Line>
          );
        })}
    </section>
  );
}
function Mobile() {
  let { d, act, open, reviewer } = useApp(),
    items = d.projects.filter((p) => p.status === "待审核");
  return (
    <>
      {!items.length && <Empty>暂无待审作品</Empty>}
      {items.map((p) => (
        <section key={p.id}>
          <h3>{p.title}</h3>
          <p>
            {p.platform} · V{p.v} · {p.sku} · {p.fact.fact}
          </p>
          <p>
            {p.fact.proof} · {p.fact.until}
          </p>
          <ReviewReport p={p} />
          <ReviewInfo p={p} />
          <Output p={p} />
          <p>{p.body}</p>
          {p.notes?.map((n) => (
            <p key={n.v}>{n.note}</p>
          ))}
          {reviewer && canReview(p, d.user) && (
            <div className="row">
              <button
                onClick={() =>
                  open(
                    "定位批注",
                    <Form
                      fields={[
                        ["pos", "秒数或页码"],
                        ["reason", "修改意见", "", "area"],
                      ]}
                      submit="确认退回"
                      onSave={(a) =>
                        act("reject", {
                          id: p.id,
                          rev: p.rev,
                          note: a.pos + " · " + a.reason,
                        })
                      }
                    />,
                  )
                }
              >
                定位退回
              </button>
              <Approval p={p} mobile />
            </div>
          )}
        </section>
      ))}
    </>
  );
}
export const channelPages = {
  "5/2": Slots,
  "5/3": Mobile,
  "6/2": Collection,
  "6/3": Experiments,
  "6/4": Costs,
  "9/5": Authorization,
};
export function Channel() {
  let { i, j } = useApp(),
    Page = channelPages[i + "/" + j];
  return <Page />;
}
