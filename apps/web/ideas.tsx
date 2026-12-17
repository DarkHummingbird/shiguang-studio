import React, { useState } from "react";
import { useApp, Line, Form, Empty, money } from "./ui";
import { Evidence } from "./intel";
import { Adopt } from "./main";
const specs = (d) =>
  d.skus
    .filter((s) => !d.products.find((g) => g.id === s.product)?.off)
    .map((s) => ({
      id: s.id,
      name: d.products.find((g) => g.id === s.product).name + " · " + s.name,
    }));
export function Collection({ ids, set }) {
  let { d, u, open, act, go } = useApp();
  let rows = d.works.filter((w) => ids.includes(w.id));
  return (
    <div className="bar auditbar">
      <h3>已选 {rows.length} 份参考</h3>
      <button
        disabled={!rows.length || rows.some((w) => !w.fav?.includes(u.id))}
        onClick={() =>
          open(
            "收藏集合",
            <Form
              fields={[
                ["name", "活动、商品或主题"],
                [
                  "type",
                  "可见范围",
                  "仅自己",
                  ["仅自己", "共享给团队", "移出该集合"],
                ],
              ]}
              submit="更新集合"
              onSave={async (x) => {
                if (
                  await act("shareFolder", {
                    name: x.name,
                    ids,
                    shared: x.type === "共享给团队",
                    remove: x.type === "移出该集合",
                  })
                )
                  set([]);
              }}
            />,
          )
        }
      >
        管理集合
      </button>
      <button
        disabled={rows.length < 2}
        className="pri"
        onClick={() =>
          open(
            "合并为选题",
            <Form
              fields={[
                ["title", "选题标题", rows[0]?.title],
                ["sku", "目标 SKU", "", specs(d)],
                [
                  "reason",
                  "原创角度与取舍",
                  "保留问题结构，使用本方实拍和已核实的商品事实。",
                  "area",
                ],
              ]}
              submit="保存合并选题"
              onSave={async (x) => {
                let r = await act("topic", { ...x, works: ids });
                if (r) go(3, 1);
              }}
            >
              {rows.map((w) => (
                <Line
                  key={w.id}
                  title={w.title}
                  sub={w.author + " · " + w.platform}
                />
              ))}
            </Form>,
          )
        }
      >
        合并为选题
      </button>
    </div>
  );
}
export function Board({ list }) {
  let { go, open, d, act, get, ops } = useApp();
  return (
    <div className="board">
      {["待判断", "暂缓与补充", "已采用", "已归档"].map((name, i) => {
        let items = list.filter(
          (t) =>
            (t.status === "归档"
              ? 3
              : t.status === "已采用"
                ? 2
                : t.status === "候选" && !t.blocked
                  ? 0
                  : 1) === i,
        );
        return (
          <div key={i}>
            <h3>
              {name} · {items.length}
            </h3>
            {items.map((t) => (
              <section key={t.id}>
                <p>
                  {t.sku} · {t.blocked ? "需复核" : t.status}
                </p>
                <h4>{t.title}</h4>
                <p>
                  {t.works.length} 份依据 · 已交付 {t.progress.done}/
                  {t.progress.total}
                </p>
                <button
                  onClick={() =>
                    open(
                      "选题详情",
                      <Evidence topic={t} work={get("works", t.works[0])} />,
                    )
                  }
                >
                  详情
                </button>
                {ops && i !== 3 && !t.blocked && (
                  <button
                    className="link"
                    onClick={() => open("采用并分派", <Adopt t={t} />)}
                  >
                    分派
                  </button>
                )}
                {ops && i === 3 && (
                  <button
                    onClick={() =>
                      act("topicGroup", { id: t.id, state: "候选" })
                    }
                  >
                    恢复
                  </button>
                )}
              </section>
            ))}
          </div>
        );
      })}
    </div>
  );
}
export function Thread({ t }) {
  let { d, go, ops, act, open, get } = useApp();
  let projects = d.projects.filter((p) => p.topic === t.id);
  return (
    <>
      <h3>原始依据 · {t.works.length} 份</h3>
      {t.works.map((id) => {
        let w = get("works", id);
        return w ? (
          <Line
            key={id}
            title={w.title}
            sub={
              w.platform +
              " · " +
              w.author +
              " · " +
              d.sources
                .filter((x) => x.work === id)
                .map((x) => x.kind)
                .join(" / ")
            }
          >
            <button
              onClick={() =>
                open("来源 " + w.id, <Evidence work={w} topic={t} />)
              }
            >
              打开原作资料
            </button>
          </Line>
        ) : null;
      })}
      {t.structure?.length > 0 && <p>保留结构 · {t.structure.join(" → ")}</p>}
      <h3>
        已交付 {t.progress?.done || 0} / {t.progress?.total || 0}
      </h3>
      {projects.map((p) => (
        <Line
          key={p.id}
          title={
            p.platform + " · " + p.variant + " · V" + p.v + " · " + p.status
          }
          sub={
            get("accounts", p.account).name +
            " · " +
            get("members", p.owner).name +
            " · " +
            money(p.allocatedCost) +
            " · 发布 " +
            d.publications.filter((r) => r.project === p.id).length +
            " 次"
          }
        >
          <button onClick={() => go(4, 0, p.id)}>查看项目</button>
        </Line>
      ))}
      {ops && (
        <div className="row">
          {t.works.length > 1 && !t.split && (
            <button onClick={() => act("splitTopic", { id: t.id })}>
              按依据拆分
            </button>
          )}
          {[
            t.pinned ? "取消置顶" : "置顶",
            t.status === "归档" ? "候选" : "归档",
          ].map((state) => (
            <button
              key={state}
              onClick={() => act("topicGroup", { id: t.id, state })}
            >
              {state === "候选" ? "恢复" : state}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
export function CutEditor({ w }) {
  let { act } = useApp();
  let [cuts, set] = useState<any[]>(
    w.cuts ||
      ["问题开场", "演示与证据", "行动引导"].map((kind, i) => ({
        kind,
        at: w.analysis?.frames[i]?.at ?? null,
        note: "",
        skip: false,
      })),
  );
  function patch(i, k, v) {
    set(cuts.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  }
  function move(i, k) {
    let next = [...cuts];
    next.splice(k, 0, ...next.splice(i, 1));
    set(next);
  }
  return (
    <>
      <p>
        按结构调整顺序。仅传递未排除的结构名称，画面、原话与音乐不进入草稿。无授权片段时仅作文字拆解。
      </p>
      {cuts.map((s, i) => (
        <section
          key={i}
          draggable
          onDragStart={(e) => e.dataTransfer.setData("text/plain", String(i))}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            let from = Number(e.dataTransfer.getData("text/plain"));
            if (cuts[from]) move(from, i);
          }}
        >
          <div className="bar">
            <h4>
              第 {i + 1} 段 {s.at != null ? " · " + s.at + " s" : ""}
            </h4>
            <button disabled={!i} onClick={() => move(i, i - 1)}>
              前移
            </button>
            <button onClick={() => patch(i, "skip", !s.skip)}>
              {s.skip ? "恢复" : "排除"}
            </button>
          </div>
          <label className="field">
            结构
            <input
              disabled={s.skip}
              value={s.kind}
              onChange={(e) => patch(i, "kind", e.target.value)}
            />
          </label>
          <label className="field">
            动作、景别与证明方式
            <input
              disabled={s.skip}
              value={s.note}
              onChange={(e) => patch(i, "note", e.target.value)}
            />
          </label>
          {i < cuts.length - 1 && (
            <button
              onClick={() => {
                let next = [...cuts];
                let [x, y] = next.splice(i, 2);
                next.splice(i, 0, {
                  ...x,
                  kind: x.kind + " / " + y.kind,
                  note: x.note + " " + y.note,
                });
                set(next);
              }}
            >
              与下一段合并
            </button>
          )}
        </section>
      ))}
      <button
        onClick={() =>
          set([...cuts, { kind: "补充结构", note: "", at: null, skip: false }])
        }
      >
        增加段落
      </button>{" "}
      <button
        className="pri"
        onClick={() =>
          act("segments", { id: w.id, rev: w.cutRev || 0, items: cuts })
        }
      >
        保存拆解
      </button>
    </>
  );
}
export function Spark({ i }) {
  let { d, get } = useApp();
  let series = [d.works, d.alerts.filter((x) => x.work), d.topics, d.projects][
    i
  ];
  let values = Array.from(
    { length: 7 },
    (_, n) =>
      series.filter((x) => {
        let at = x.time || x.created || get("works", x.works?.[0])?.time;
        return (
          at &&
          new Date(Date.parse(at) + 28800000).toISOString().slice(0, 10) ===
            new Date(Date.parse(d.today) - (6 - n) * 86400000)
              .toISOString()
              .slice(0, 10)
        );
      }).length,
  );
  let color = ["#5751e7", "#11ac92", "#f08a36", "#4784f7"][i];
  return (
    <svg
      className="sparkline"
      viewBox="0 0 112 40"
      role="img"
      aria-label={"近七天新增 " + values.join("、")}
    >
      <title>近七天新增 {values.join("、")}</title>
      <polyline
        fill="none"
        stroke={color}
        strokeWidth="2.4"
        points={values
          .map((x, j) =>
            [2 + j * 18, 36 - (32 * x) / Math.max(1, ...values)].join(","),
          )
          .join(" ")}
      />
    </svg>
  );
}
export function Guide({ routes }) {
  let { go, d, admin } = useApp();
  return (
    <>
      <details>
        <summary>全站地图</summary>
        {routes.map(([name, , labels], i) => (
          <div key={name}>
            <h4>{name}</h4>
            <div className="bar auditbar">
              {labels.split(" ").map((t, j) =>
                admin || t !== "审计日志" ? (
                  <button key={t} onClick={() => go(i, j)}>
                    {t}
                  </button>
                ) : null,
              )}
            </div>
          </div>
        ))}
      </details>
      {[
        ["从商品起步", "商品档案 → 核对卖点 → 直接创作", 7, 0],
        ["合并参考", "我的收藏 → 多选 → 合并为选题", 1, 2],
        ["创作与审片", "打开项目调整分镜，合成后锁版送审", 4, 0],
        ["模拟交付", "核对授权、通过版本与北京时间，确认排期", 5, 2],
        ["结果回收", "按来源、时间窗及流量类型比较", 6, 0],
        ["试用与预算", "团队上限 " + money(d.settings.limit), 4, 1],
      ].map(([name, sub, i, j]) => (
        <Line key={name} title={name} sub={sub}>
          <button onClick={() => go(i, j)}>前往</button>
        </Line>
      ))}
    </>
  );
}
