import React, { useState } from "react";
import { useApp, Form, Line } from "./ui";
export function Brands() {
  let { d, u, admin, open, act, dirty, go } = useApp();
  function change(id) {
    if (dirty && !confirm("仍有未保存修改，切换品牌将离开本页。继续吗？"))
      return;
    sessionStorage.setItem("sg-brand", id);
    history.replaceState(null, "", location.pathname);
    location.reload();
  }
  function edit(r?) {
    let members = d.members.filter((m) => !m.disabled && m.role !== "负责人");
    open(
      r ? "分配品牌访问权限" : "创建独立品牌",
      <Form
        fields={r ? [] : [["name", "品牌名称"]]}
        submit={r ? "更新品牌权限" : "确认创建品牌"}
        onSave={(x) =>
          act(r ? "brandAccess" : "brandCreate", {
            name: x.name,
            id: r?.id,
            members: members.filter((m) => x[m.id]).map((m) => m.id),
          })
        }
      >
        <p>
          工作空间负责人始终可访问。勾选其他成员后沿用原角色，账号范围在对应品牌设置。
        </p>
        {members.map((m) => (
          <label key={m.id} className="field">
            <span>
              <input
                type="checkbox"
                name={m.id}
                defaultChecked={r?.access?.includes(m.id)}
              />{" "}
              {m.name} · {m.role}
            </span>
          </label>
        ))}
      </Form>,
    );
  }
  return (
    <>
      <p>
        当前品牌 · {d.name}
        　切换仅影响本标签页。商品、素材、任务、预算和发布记录按品牌隔离。
      </p>
      {d.brands.map((r) => (
        <Line
          key={r.id}
          title={r.name + (r.id === u.workspace ? " · 默认品牌" : "")}
          sub={
            r.counts
              ? "商品 " +
                r.counts.goods +
                "　待审核 " +
                r.counts.pending +
                "　已发布 " +
                r.counts.published
              : r.role
          }
        >
          {r.access && r.id !== u.workspace && (
            <button onClick={() => edit(r)}>成员授权</button>
          )}
          {r.id === d.id ? (
            <span className="tag green">当前</span>
          ) : (
            <button className="pri" onClick={() => change(r.id)}>
              切换品牌
            </button>
          )}
        </Line>
      ))}
      <footer>
        {admin && u.workspace === d.id && (
          <button className="pri" onClick={() => edit()}>
            新建品牌
          </button>
        )}
        <button onClick={() => go(9, 4)}>品牌与权限</button>
      </footer>
    </>
  );
}
const labels = {
  tone: "表达语气",
  opening: "开场文案",
  ending: "结尾引导",
  avoid: "禁用表达（逗号分隔）",
  size: "字号",
  y: "字幕纵向位置 %",
};
function fields(v) {
  return Object.entries(labels).map(([k, n]) => [
    k,
    n,
    v?.[k] ?? "",
    ["size", "y"].includes(k) ? "number" : "text",
    { required: false, placeholder: "留空继承上层" },
  ]);
}
export function Profiles() {
  let { d, admin, act } = useApp(),
    [scope, set] = useState("品牌"),
    [target, pick] = useState("");
  let list =
      scope === "品牌" ? [d] : scope === "账号" ? d.accounts : d.products,
    id = list.find((x) => x.id === target)?.id || list[0]?.id;
  let v = {
    ...d.settings.profiles?.find((x) => x.scope === scope && x.id === id)
      ?.values,
  };
  if (scope === "品牌") v.tone = d.settings.tone;
  return admin ? (
    <section>
      <h3>创作偏好</h3>
      <p>
        品牌 → 账号 → 商品 →
        单次任务，逐字段继承。保存只影响新稿，旧稿可在项目内预览并重新应用。
      </p>
      <div className="bar auditbar">
        <select
          aria-label="偏好层级"
          value={scope}
          onChange={(e) => {
            set(e.target.value);
            pick("");
          }}
        >
          {["品牌", "账号", "商品"].map((s) => (
            <option key={s}>{s}</option>
          ))}
        </select>
        <select
          aria-label="偏好对象"
          value={id || ""}
          onChange={(e) => pick(e.target.value)}
        >
          {list.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </div>
      {id ? (
        <Form
          key={scope + id + d.settings.prefRev}
          fields={[
            [
              "mode",
              "新稿默认模式 · 按平台适配",
              v.mode || "",
              [
                { id: "", name: "继承上层或平台默认" },
                "商品演示",
                "参考改编",
                "达人体验",
                "剧情带货",
                "双人广告",
                "视频笔记",
                "图文教程",
              ],
              { required: false },
            ],
            ...fields(v),
          ]}
          submit="保存层级偏好"
          onSave={(values) =>
            act("setProfile", {
              values,
              scope,
              id,
              rev: d.settings.prefRev || 0,
            })
          }
        />
      ) : (
        <p>请先建立{scope}</p>
      )}
    </section>
  ) : null;
}
export function TaskStyle({ p }) {
  let { open, act, dirty, maker, d, admin } = useApp();
  const product = p.fact.product,
    saved =
      d.settings.profiles?.find((x) => x.scope === "商品" && x.id === product)
        ?.values || {};
  function preview(values) {
    return act("previewProfile", { id: p.id, values }, true).then((x) => {
      if (x)
        open(
          "核对偏好变更",
          <>
            {Object.entries(labels).map(([k, n]) => (
              <Line
                key={k}
                title={n + " · " + x.origins[k]}
                sub={
                  (p.profile?.values[k] || "—") + " → " + (x.values[k] || "—")
                }
              />
            ))}
            <p>
              更新未锁定片段的排版并清除旧合成。文案偏好供下次模拟策划使用。
            </p>
            <button
              className="pri"
              onClick={() =>
                act("taskProfile", {
                  id: p.id,
                  rev: p.rev,
                  prefRev: x.rev,
                  values,
                })
              }
            >
              确认应用偏好
            </button>
          </>,
        );
    });
  }
  return (
    <details>
      <summary>创作偏好 · {p.tone}</summary>
      <p>本稿模式 · {p.mode}</p>
      {admin && p.mode && (
        <button
          onClick={() =>
            open(
              "保存为商品偏好",
              <>
                <p>
                  将此商品的新稿默认模式设为「{p.mode}
                  」。保留其他字段和已有稿件，跨平台时按目标账号适配。
                </p>
                <button
                  className="pri"
                  onClick={() =>
                    act("setProfile", {
                      scope: "商品",
                      id: product,
                      values: { ...saved, mode: p.mode },
                      rev: d.settings.prefRev || 0,
                    })
                  }
                >
                  确认保存商品模式
                </button>
              </>,
            )
          }
        >
          保存为商品偏好
        </button>
      )}
      {p.profile &&
        Object.entries(labels).map(([k, n]) => (
          <p key={k}>
            {n} · {p.profile.values[k] || "—"}　{p.profile.origins[k]}
          </p>
        ))}
      {maker && !p.file && ["制作中", "已退回"].includes(p.status) && (
        <button
          disabled={dirty}
          onClick={() =>
            open(
              "仅覆盖本次任务",
              <Form
                fields={fields(p.profile?.override)}
                submit="预览继承结果"
                onSave={preview}
              />,
            )
          }
        >
          调整本次偏好
        </button>
      )}
    </details>
  );
}
