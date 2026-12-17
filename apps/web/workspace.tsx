import React, { useState } from "react";
import { useApp, Form, Line } from "./ui";
import { ChevronsUpDown } from "lucide-react";

export function BrandName() {
  const { d, open } = useApp();
  const label = (
    <>
      <span className="ava a1">{d.name[0]}</span>
      <span className="brandName" title={d.name}>
        {d.name}
      </span>
    </>
  );
  return d.brands.length > 1 ? (
    <button
      className="org"
      aria-label="品牌管理"
      title="切换品牌"
      onClick={() => open("品牌管理", <Brands />)}
    >
      {label}
      <ChevronsUpDown />
    </button>
  ) : (
    <div className="org singleBrand" aria-label="当前品牌">
      {label}
    </div>
  );
}

function EditBrand({ brand }: any) {
  const { d, open, act } = useApp();
  const members = d.members.filter((m) => !m.disabled && m.role !== "负责人");
  return (
    <Form
      fields={
        brand
          ? []
          : [
              [
                "name",
                "品牌名称",
                "",
                "text",
                { maxLength: 45, placeholder: "例如 清禾家居" },
              ],
            ]
      }
      submit={brand ? "保存品牌成员" : "确认添加品牌"}
      onSave={async (x) => {
        const result = await act(brand ? "brandAccess" : "brandCreate", {
          name: x.name,
          id: brand?.id,
          members: members.filter((m) => x[m.id]).map((m) => m.id),
        });
        if (result)
          open("品牌管理", <Brands added={brand ? undefined : result.id} />);
      }}
    >
      {!brand && (
        <p>
          新品牌的商品、素材和运营账号单独管理。为当前品牌增加抖音或小红书账号，请选择「添加运营账号」。
        </p>
      )}
      {members.length > 0 && (
        <>
          <h4 className="brandPrompt">谁能进入这个品牌？</h4>
          <p>
            团队负责人始终可以进入。其他成员沿用团队角色，具体账号可在该品牌的「品牌成员管理」中设置。
          </p>
          {members.map((m) => (
            <label className="brandPerson" key={m.id}>
              <input
                type="checkbox"
                name={m.id}
                defaultChecked={brand?.access?.includes(m.id)}
              />
              {m.name} · {m.role}
            </label>
          ))}
        </>
      )}
    </Form>
  );
}
export function BrandActions({ inDrawer = false }) {
  const { d, u, admin, open } = useApp();
  return (
    <>
      {!inDrawer && d.brands.length > 1 && (
        <button onClick={() => open("品牌管理", <Brands />)}>品牌管理</button>
      )}
      {admin && u.workspace === d.id && (
        <button onClick={() => open("添加品牌", <EditBrand />)}>
          添加品牌
        </button>
      )}
    </>
  );
}

function Brands({ added }: any) {
  const { d, u, admin, open, dirty, go } = useApp();
  function change(id) {
    if (dirty && !confirm("仍有未保存修改，切换品牌将离开本页。继续吗？"))
      return;
    sessionStorage.setItem("sg-brand", id);
    history.replaceState(null, "", location.pathname);
    location.reload();
  }
  const others = d.brands.filter((r) => r.id !== d.id);

  return (
    <>
      <div className="brandCurrent">
        <small>当前品牌</small>
        <h3>{d.name}</h3>
        <p>
          {admin ? "运营账号" : "我能访问的运营账号"} · {d.accounts.length}
        </p>
        {d.accounts.slice(0, 4).map((a) => (
          <div key={a.id}>{a.name}</div>
        ))}
        {!d.accounts.length && (
          <p>
            {admin
              ? "可以为这个品牌添加多个抖音和小红书账号。"
              : "暂无可访问的运营账号，请联系负责人。"}
          </p>
        )}
        <div className="row">
          <button onClick={() => go(9)}>
            {d.accounts.length > 4 ? "查看全部运营账号" : "团队与账号"}
          </button>
          {admin && <button onClick={() => go(9, 4)}>品牌成员管理</button>}
        </div>
      </div>
      <div className="head">
        <h3>其他品牌</h3>
        <BrandActions inDrawer />
      </div>
      <p>
        切换只影响当前标签页。每个品牌单独管理商品、素材、任务、预算和发布记录。
      </p>
      {[...others]
        .sort((a, b) => Number(b.id === added) - Number(a.id === added))
        .map((r) => (
          <Line
            key={r.id}
            title={r.name + (r.id === u.workspace ? " · 默认品牌" : "")}
            sub={
              r.id === added
                ? "已添加，切换后就可以设置运营账号"
                : r.counts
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
              <button
                onClick={() =>
                  open("管理成员 · " + r.name, <EditBrand brand={r} />)
                }
              >
                管理成员
              </button>
            )}
            <button className="pri" onClick={() => change(r.id)}>
              切换品牌
            </button>
          </Line>
        ))}
      {admin && d.id !== u.workspace && (
        <p>需要添加品牌或调整品牌成员时，请先切换到默认品牌。</p>
      )}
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
