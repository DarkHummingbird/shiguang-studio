import React from "react";
import { useApp, Form, Line, Empty, money } from "./ui";
export function Discuss({ p }: any) {
  let { d, open, act, maker, reviewer, get, u } = useApp();
  function form(title, fields, submit, action, data = {}) {
    open(
      title,
      <Form
        fields={fields}
        submit={submit}
        onSave={(x) => act(action, { ...data, ...x, id: p.id, rev: p.rev })}
      />,
    );
  }
  let original = d.versions
    .filter((v) => v.project === p.id && v.number < p.v)
    .sort((a, b) => b.number - a.number)[0]?.draft;
  return (
    <section>
      <div className="bar">
        <h3>协作与版本</h3>
        {original && (
          <button
            onClick={() =>
              open(
                "对比上一版",
                <>
                  <h3>
                    V{original.v} → V{p.v}
                  </h3>
                  <Line title="标题" sub={original.title + " → " + p.title} />
                  <Line title="文案" sub={original.body + " → " + p.body} />
                  {Array.from(
                    new Set([...original.parts, ...p.parts].map((s) => s.id)),
                  ).map((id) => {
                    let a = original.parts.find((s) => s.id === id),
                      b = p.parts.find((s) => s.id === id);
                    return (
                      <Line
                        key={id}
                        title={
                          (b || a).kind +
                          " · " +
                          (!a
                            ? "新增"
                            : !b
                              ? "移除"
                              : a.rev !== b.rev
                                ? "已改"
                                : "沿用")
                        }
                        sub={
                          (a?.text || "—") +
                          " → " +
                          (b?.text || "—") +
                          " · " +
                          (a?.ms || 0) +
                          " → " +
                          (b?.ms || 0) +
                          " ms"
                        }
                      />
                    );
                  })}
                </>,
              )
            }
          >
            对比上一版
          </button>
        )}
        {u.role !== "只读" && (
          <button
            onClick={() =>
              form(
                "添加定位批注",
                [
                  ["where", "镜头、时间码或区域", "第 1 镜"],
                  ["note", "需要核对的内容", "", "area"],
                  [
                    "to",
                    "提醒成员",
                    p.owner,
                    d.members.filter(
                      (m) =>
                        !m.disabled &&
                        m.role !== "只读" &&
                        (m.role !== "制作" ||
                          m.id === p.owner ||
                          p.collaborators?.includes(m.id)) &&
                        get("accounts", p.account).available.includes(m.id),
                    ),
                  ],
                ],
                "保存并提醒",
                "issue",
              )
            }
          >
            添加批注
          </button>
        )}
        {reviewer && p.release && (
          <button
            onClick={() =>
              form(
                "暂停排期并通知已发作品纠错",
                [["reason", "撤回原因"]],
                "确认撤回批准",
                "withdrawApproval",
                { release: p.release },
              )
            }
          >
            撤回批准
          </button>
        )}
      </div>
      <p>
        V{p.v} · 本项目实际费用{" "}
        {money(
          d.jobs
            .filter((j) => j.project === p.id)
            .reduce((n, j) => n + j.cost, 0),
        )}
        ，含失败与返工
      </p>
      {p.issues?.map((x) => (
        <Line
          key={x.id}
          title={"V" + x.v + " · " + x.where + " · " + x.note}
          sub={
            x.by +
            " → " +
            get("members", x.to).name +
            " · " +
            (x.solution?.text || "待处理")
          }
        >
          {!x.solution && (maker || u.id === x.to) && (
            <button
              onClick={() =>
                form(
                  "记录处理结果",
                  [["text", "处理说明"]],
                  "标记解决",
                  "resolveIssue",
                  { issue: x.id },
                )
              }
            >
              回应
            </button>
          )}
        </Line>
      ))}
    </section>
  );
}
export function Follow({ r, p }: any) {
  let { act, open, ops } = useApp();
  return r.follow ? (
    <Line
      title={r.follow.result ? "已记录纠错结果" : "批准撤回 · 待处理"}
      sub={
        r.follow.reason +
        " · " +
        (r.follow.result?.text || "请人工处理，平台不会代为下架")
      }
    >
      {ops && !r.follow.result && (
        <button
          onClick={() =>
            open(
              "记录外部处理情况",
              <Form
                fields={[["text", "处理结果"]]}
                submit="保存处理结果"
                onSave={(x) =>
                  act("handlePost", { ...x, id: p.id, rev: p.rev, post: r.id })
                }
              />,
            )
          }
        >
          记录纠错
        </button>
      )}
    </Line>
  ) : null;
}
