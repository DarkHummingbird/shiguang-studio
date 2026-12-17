import { scoped } from "./ui";
import React, { useState } from "react";
import { useApp, Form, Line, Empty, money } from "./ui";
import { Evidence } from "./intel";
export const orgPages = {
  "9/6": Rules,
  "9/7": Org,
  "3/4": Weeks,
  "6/5": Strategy,
  "8/2": Lifecycle,
  "1/4": Industries,
  "7/2": Brands,
};
export function OrgPage() {
  let { i, j, admin, ops } = useApp(),
    Page = orgPages[i + "/" + j];
  return admin || (i === 3 && ops) ? (
    <Page />
  ) : (
    <Empty>请联系品牌负责人管理授权</Empty>
  );
}
const until = "2028-12-31";
const sorted = (a) => [...a].sort((x, y) => y.at.localeCompare(x.at));
function RuleEdit({ r }: any) {
  let { act, d, open } = useApp();
  let keys = [
    ["name", "名称", "重点异常"],
    [
      "trigger",
      "触发条件",
      "竞品异常",
      ["竞品异常", "晨间简报", "素材到期", "发布后回收", "周复盘"],
    ],
    ["keyword", "关键词，逗号分隔 · 可空", "", "text", { required: false }],
    ["platform", "平台", "全部", ["全部", "抖音", "小红书"]],
    ["minimum", "竞品最低互动量 · 同期至少两倍", 100, "number"],
    [
      "task",
      "执行动作",
      "站内通知",
      [
        "站内通知",
        "模拟文本分析",
        "整理候选选题",
        "生成待确认周计划",
        "复盘并生成对照",
      ],
    ],
    ["cap", "每日预算（分）", 50, "number"],
    ["quiet", "静默开始（北京时间）", 22, "number"],
    ["resume", "静默结束（相同表示不静默）", 8, "number"],
    ["stop", "累计命中上限", 20, "number"],
    ["to", "通知成员", "", d.members.filter((x) => !x.disabled)],
    ["until", "截止日", until, "date"],
  ];
  return (
    <Form
      fields={keys.map(([k, n, v, t, o]: any) => [k, n, r?.[k] ?? v, t, o])}
      submit="历史预演"
      onSave={async (x) => {
        for (let k of ["minimum", "cap", "quiet", "resume", "stop"])
          x[k] = +x[k];
        let result = await act("rulePreview", { config: x }, true);
        if (result)
          open(
            "预演结果",
            <>
              <h2>
                {result.count} 条命中 · {money(result.cost)}
              </h2>
              <p>
                历史样本总估算，执行时跳过已处理项。模拟文本分析每条 5
                分，每日上限 {money(x.cap)}。达到限额自动暂停。
              </p>
              {result.examples.map((t) => (
                <Line key={t.id} title={t.title} />
              ))}
              <button
                className="pri"
                onClick={() =>
                  act("ruleSave", {
                    id: r?.id,
                    config: x,
                    digest: result.digest,
                  })
                }
              >
                保存为停用版本
              </button>
            </>,
          );
      }}
    />
  );
}
function Rules() {
  let { act, open, d, refresh } = useApp();
  return (
    <>
      <section>
        <div className="bar">
          <h3>自动化规则</h3>
          <button onClick={refresh}>刷新执行结果</button>
          <button
            className="pri"
            onClick={() => open("配置规则", <RuleEdit />)}
          >
            新建规则
          </button>
        </div>
        <p>每小时检查 · 首次运行处理匹配历史 · 仅执行本地分析与站内通知</p>
        {!d.rules.length && (
          <Empty>从历史预演开始，检查命中与预算后再启用。</Empty>
        )}
        {d.rules.map((r) => (
          <Line
            key={r.id}
            title={
              r.name +
              " · V" +
              r.version +
              " · " +
              (r.on ? "已启用" : r.reason || "已停用")
            }
            sub={
              r.trigger +
              " → " +
              r.task +
              " · " +
              r.quiet +
              " 时至 " +
              r.resume +
              " 时静默 · " +
              money(r.cap) +
              "/天"
            }
          >
            <button onClick={() => open("修改规则", <RuleEdit r={r} />)}>
              修改
            </button>
            <button
              onClick={() =>
                open(
                  "版本记录",
                  <>
                    {[...r.history, r].map((h) => (
                      <Line
                        key={h.version}
                        title={
                          "V" + h.version + " · " + (h.on ? "启用" : "停用")
                        }
                        sub={[h.at, h.name, h.task].join(" · ")}
                      />
                    ))}
                  </>,
                )
              }
            >
              版本
            </button>
            {r.on && (
              <button onClick={() => act("ruleNow", { id: r.id })}>
                立即检查
              </button>
            )}
            <button onClick={() => act("ruleToggle", { id: r.id })}>
              {r.on ? "停用规则" : "启用规则"}
            </button>
          </Line>
        ))}
      </section>
      <section>
        <h3>执行流水 · {money(d.runs.reduce((n, r) => n + r.cost, 0))}</h3>
        {sorted(d.runs)
          .slice(0, 80)
          .map((r) => (
            <Line
              key={r.id}
              title={r.text}
              sub={r.at + " · V" + r.version + " · " + money(r.cost)}
            />
          ))}
      </section>
    </>
  );
}
function Weeks() {
  let { d, act, get, open } = useApp();
  return (
    <div className="sgdesk">
      <section>
        <h3>按产能排一周</h3>
        <Form
          fields={[
            ["start", "首日", d.today, "date"],
            [
              "owner",
              "负责人",
              "",
              d.members.filter(
                (x) =>
                  !x.disabled && ["运营", "制作", "负责人"].includes(x.role),
              ),
            ],
            ["capacity", "可交付件数", 5, "number"],
          ]}
          submit="生成周计划"
          onSave={(x) => act("weekly", { ...x, capacity: +x.capacity })}
        />
      </section>
      <div>
        {!d.weeks.length && <Empty>将按推荐分数依次排入有效选题</Empty>}
        {sorted(d.weeks).map((w) => (
          <section key={w.id}>
            <h3>
              {w.start} · {get("members", w.owner).name} · 已排{" "}
              {w.entries.length}/{w.capacity}
            </h3>
            {w.entries.map((x) => (
              <Line
                key={x.topic}
                title={x.title}
                sub={x.day + " · 当时评分 " + x.score}
              >
                <button
                  onClick={() =>
                    open(
                      "查看依据",
                      <Evidence topic={get("topics", x.topic)} />,
                    )
                  }
                >
                  查看依据
                </button>
              </Line>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
function Strategy() {
  let { d, act, open, get } = useApp(),
    [sku, set] = useState(d.skus[0]?.id);
  if (!sku) return <Empty>请先建立商品档案</Empty>;
  let list = d.experiments
    .filter((e) =>
      [...e.a, ...e.b].every(
        (i) => get("projects", get("publications", i).project)?.sku === sku,
      ),
    )
    .sort(
      (a, b) =>
        (a.created || a.history[0].at).localeCompare(
          b.created || b.history[0].at,
        ) || a.id.localeCompare(b.id),
    )
    .slice(-2);
  let policy = d.settings.policy?.[sku];
  return (
    <>
      <section>
        <h3>推荐策略 · 人工批准</h3>
        <label className="field">
          商品规格
          <select value={sku} onChange={(e) => set(e.target.value)}>
            {d.skus.map((s) => (
              <option key={s.id} value={s.id}>
                {get("products", s.product).name} · {s.name}
              </option>
            ))}
          </select>
        </label>
        <p>商品匹配 / 外部信号 / 制作条件 / 历史表现 / 新鲜度</p>
        <h2>
          {(policy?.until >= d.today
            ? policy.weights
            : [30, 25, 20, 15, 10]
          ).join("　/　")}
        </h2>
        <p>
          最近两轮需同假设、同口径，每组至少五条成熟作品，互不重叠且方向一致。结论供判断，不能推断因果。
        </p>
        {list.map((e) => (
          <Line
            key={e.id}
            title={e.hypothesis + " · " + e.history.at(-1).status}
            sub={
              e.source +
              " · " +
              e.window +
              " · " +
              e.history
                .at(-1)
                .sets.map(
                  (g, i) =>
                    (i ? "B" : "A") +
                    " 组 " +
                    g.count +
                    " 条 · " +
                    (g.rate == null ? "暂无" : (g.rate * 100).toFixed(2) + "%"),
                )
                .join(" / ")
            }
          />
        ))}
        <button
          disabled={list.length < 2}
          onClick={() =>
            open(
              "核对权重变更",
              <Form
                fields={[
                  [
                    "factor",
                    "提高权重（另一项等量降低）",
                    "商品匹配",
                    ["商品匹配", "外部信号"],
                  ],
                  ["shift", "调整点数", 5, "number"],
                  ["until", "有效期", until, "date"],
                  ["reason", "变更理由"],
                ]}
                submit="批准新策略"
                onSave={(x) =>
                  act("strategy", {
                    ...x,
                    shift: +x.shift,
                    sku,
                    rounds: list.map((e) => e.id),
                  })
                }
              />,
            )
          }
        >
          调整权重
        </button>
      </section>
      <section>
        <h3>版本与回滚</h3>
        {sorted(d.policies.filter((x) => x.sku === sku)).map((x) => (
          <Line
            key={x.id}
            title={x.after.weights.join(" / ") + " · " + x.reason}
            sub={x.at + " · " + x.by + " · 有效至 " + x.after.until}
          >
            {x.rounds && (
              <button
                onClick={() =>
                  open(
                    "原始实验分组",
                    x.rounds.map((r) => (
                      <Line
                        key={r.id}
                        title={r.hypothesis + " · " + r.source}
                        sub={
                          "A 组 " + r.a.join("、") + " / B 组 " + r.b.join("、")
                        }
                      />
                    )),
                  )
                }
              >
                结论依据
              </button>
            )}
            {policy.id === x.id && !x.rollback && (
              <button
                onClick={() =>
                  act("rollback", { id: x.id, sku, reason: "负责人回滚" })
                }
              >
                恢复旧权重
              </button>
            )}
          </Line>
        ))}
      </section>
    </>
  );
}
function Org() {
  let { act, d, open } = useApp(),
    q = d.settings.quota || {},
    members = d.members.filter((x) => !x.disabled);
  return (
    <div className="sgdesk">
      <section>
        <h3>品牌配额</h3>
        <Form
          fields={[
            [
              "projects",
              "项目上限 · 已用 " + d.projects.length,
              q.projects || 300,
              "number",
            ],
            [
              "assets",
              "素材上限 · 已用 " + d.assets.filter((a) => !a.archived).length,
              q.assets || 3000,
              "number",
            ],
            ["days", "回收站保留天数", q.days || 30, "number"],
          ]}
          submit="更新配额"
          onSave={(x) =>
            act("quotas", {
              projects: +x.projects,
              assets: +x.assets,
              days: +x.days,
            })
          }
        />
      </section>
      <section>
        <div className="bar">
          <h3>成员移交</h3>
          <a href={scoped("/api/audit")} download>
            导出审计记录
          </a>
        </div>
        {d.members.map((m) => (
          <Line
            key={m.id}
            title={m.name + " · " + m.role}
            sub={
              m.disabled
                ? "已停用"
                : "负责 " +
                  d.projects.filter((p) => p.owner === m.id).length +
                  " 项"
            }
          >
            {m.role !== "负责人" && !m.disabled && (
              <button
                onClick={() =>
                  open(
                    "移交 " + m.name,
                    <Form
                      fields={[
                        [
                          "to",
                          "接收人",
                          "",
                          members.filter(
                            (y) =>
                              y.id !== m.id &&
                              ["运营", "负责人"].includes(y.role),
                          ),
                        ],
                      ]}
                      submit="移交并停用原成员"
                      onSave={(x) => act("handover", { from: m.id, to: x.to })}
                    >
                      <p>此操作将注销原成员会话，并暂停其已确认的未来排期。</p>
                    </Form>,
                  )
                }
              >
                移交
              </button>
            )}
          </Line>
        ))}
      </section>
    </div>
  );
}
function Lifecycle() {
  let { d, act } = useApp();
  let items = d.assets.filter(
    (a) => a.revoked || a.until < d.today || a.archived,
  );
  return (
    <section>
      <h3>到期清理与回收站</h3>
      <p>
        撤权即停止预览与使用。引用包括项目、锁版、商品、套版、分析及有效共享。保留期{" "}
        {d.settings.quota?.days || 30} 天。
      </p>
      {!items.length && <Empty>暂无到期或已撤权素材</Empty>}
      {items.map((a) => (
        <Line
          key={a.id}
          title={a.name}
          sub={
            (a.archived
              ? "回收站 · " + a.archived
              : a.revoked
                ? "已撤权"
                : "已到期") +
            " · " +
            a.references +
            " 处引用"
          }
        >
          <button
            disabled={!!a.references && !a.archived}
            onClick={() =>
              act(a.archived ? "restoreAsset" : "cleanup", { id: a.id })
            }
          >
            {a.archived ? "恢复记录" : "移入回收站"}
          </button>
        </Line>
      ))}
    </section>
  );
}
function Industries() {
  let { d, act, open } = useApp();
  return (
    <section>
      <h3>多行业订阅</h3>
      <Form
        submit="保存并同步样例"
        onSave={(x) => act("industry", { items: Object.keys(x) })}
      >
        <div className="row">
          {["家清", "美妆", "食品", "数码"].map((name) => (
            <label key={name}>
              <input
                type="checkbox"
                name={name}
                defaultChecked={d.settings.industries?.includes(name)}
              />
              {name}
            </label>
          ))}
        </div>
      </Form>
      {d.works
        .filter(
          (w) => w.industry && d.settings.industries?.includes(w.industry),
        )
        .map((w) => (
          <Line
            key={w.id}
            title={w.title}
            sub={w.industry + " · " + w.platform}
          >
            <button onClick={() => open("行业线索", <Evidence work={w} />)}>
              查看线索
            </button>
          </Line>
        ))}
    </section>
  );
}
function Brands() {
  let { d, act, open, get } = useApp();
  function share(type) {
    let assets = d.assets.filter(
      (x) =>
        !x.project &&
        x.right === "自有" &&
        !x.archived &&
        !x.revoked &&
        x.until >= d.today,
    );
    let items =
      type === "模板"
        ? d.scripts.map((t) => ({ id: t.id, name: t.title }))
        : assets;
    open(
      "授权共享 · " + type,
      <Form
        fields={[
          [
            "target",
            "接收品牌",
            "",
            [
              ...d.brands.filter((x) => x.id !== d.id),
              ...(["demo", "blank"].includes(d.id)
                ? [
                    {
                      id: d.id === "demo" ? "blank" : "demo",
                      name: "另一个本地演练空间",
                    },
                  ]
                : []),
            ],
          ],
          ...(type === "汇总" ? [] : [["item", type, "", items]]),
          ["until", "截止日期", until, "date"],
        ]}
        submit="确认范围授权"
        onSave={(x) => act("shareScope", { type, ...x })}
      >
        <p>
          仅接收方负责人可查看。素材限预览，汇总限数量和成本，模板仅复制结构。已复制的模板不会随撤回消失。
        </p>
      </Form>,
    );
  }
  return (
    <>
      <section>
        <h3>
          {d.name} · 品牌编号 {d.id}
        </h3>
        {["汇总", "模板", "素材"].map((type) => (
          <button key={type} onClick={() => share(type)}>
            共享{type}
          </button>
        ))}
        {d.grants.map((g) => (
          <Line
            key={g.id}
            title={g.type + " → " + g.target}
            sub={
              (get("assets", g.asset)?.name ||
                get("scripts", g.script)?.title ||
                "数量及成本") +
              " · " +
              (g.revoked ? "已撤回" : g.until)
            }
          >
            {!g.revoked && (
              <button onClick={() => act("revokeScope", { id: g.id })}>
                撤回共享
              </button>
            )}
          </Line>
        ))}
      </section>
      <section>
        <h3>其他品牌的授权</h3>
        {!d.incoming.length && <Empty>尚未收到其他品牌的授权</Empty>}
        {d.incoming.map((g) => (
          <Line
            key={g.id}
            title={g.source + " · " + g.title}
            sub={g.type + " · " + g.until}
          >
            {g.type === "素材" ? (
              <a target="_blank" href={scoped("/api/shared/" + g.id)}>
                受限预览
              </a>
            ) : g.type === "模板" ? (
              <button
                onClick={() =>
                  open(
                    "复制结构",
                    <Form
                      fields={[
                        ["sku", "目标商品", "", d.skus],
                        [
                          "account",
                          "目标账号",
                          "",
                          d.accounts.filter((a) => a.platform === g.platform),
                        ],
                      ]}
                      submit="导入脚本库"
                      onSave={(x) => act("importScope", { id: g.id, ...x })}
                    >
                      <p>{g.kinds.join(" → ")}</p>
                    </Form>,
                  )
                }
              >
                复制模板
              </button>
            ) : null}
          </Line>
        ))}
      </section>
    </>
  );
}
