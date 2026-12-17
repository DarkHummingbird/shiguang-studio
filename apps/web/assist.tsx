import React, { useState } from "react";
import { useApp, Form, Line, file } from "./ui";
export function Assistant({ p }) {
  let { d, open, act, dirty } = useApp(),
    history = d.dialogues
      .filter((x) => x.project === p.id)
      .sort((a, b) => b.at.localeCompare(a.at));
  let [parent, pick] = useState(""),
    [choice, choose] = useState(0);
  let row = history.find((x) => x.id === parent) || history[0];
  let options = p.parts.map((s, i) => ({
    id: s.id,
    name: i + 1 + " · " + s.kind + (s.locked ? " · 已锁定" : ""),
  }));
  return (
    <section>
      <details>
        <summary>创作助手 · {history.length} 次建议</summary>
        <p>
          按本稿商品证据和创作偏好给出两种写法。可要求精简、口语化或改结尾，用「场景：通勤」指定情境。仅运行本地模拟。
        </p>
        <Form
          key={row?.id || p.id}
          fields={[
            ["part", "修改片段", row?.part || p.parts[0].id, options],
            [
              "request",
              "这次想怎么改",
              row ? "更短一些" : "给我两种开场",
              "area",
            ],
          ]}
          submit="获取两种建议"
          onSave={async (x) => {
            if (dirty) throw Error("请先保存修改");
            let res = await act("suggest", {
              ...x,
              id: p.id,
              rev: p.rev,
              parent: row?.part === x.part ? row.id : undefined,
              choice,
            });
            if (res) {
              pick(res.id);
              choose(0);
            }
          }}
        />
        {row && (
          <>
            <select
              aria-label="历史对话"
              value={row.id}
              onChange={(e) => {
                pick(e.target.value);
                choose(0);
              }}
            >
              {history.map((x) => (
                <option key={x.id} value={x.id}>
                  {new Date(x.at).toLocaleString()} · {x.request}
                </option>
              ))}
            </select>
            <p>
              第 {row.slot} 段 · {row.original}　证据 · {row.proof}　语气 ·{" "}
              {row.tone}
            </p>
            {row.choices.map((x, i) => (
              <Line key={i} title={x.label + " · " + x.text} sub={x.why}>
                <button aria-pressed={choice === i} onClick={() => choose(i)}>
                  {choice === i ? "当前上下文" : "接着改"}
                </button>
                {!row.applied && row.rev === p.rev && (
                  <button
                    disabled={dirty}
                    onClick={() =>
                      open(
                        "确认局部修改",
                        <Form
                          fields={[
                            [
                              "text",
                              "新文案",
                              x.text,
                              "area",
                              { maxLength: 160 },
                            ],
                          ]}
                          submit="应用到当前片段"
                          onSave={(a) =>
                            act("useTurn", {
                              id: p.id,
                              rev: p.rev,
                              turn: row.id,
                              choice: i,
                              text: a.text,
                            })
                          }
                        >
                          <p>原文 · {row.original}</p>
                          <p>
                            将清除当前成品。已有逐词字幕需重新校对，其他分镜保留。
                          </p>
                        </Form>,
                      )
                    }
                  >
                    选用方案 {i + 1}
                  </button>
                )}
              </Line>
            ))}
            <p>
              {row.applied
                ? "已应用 · " + row.applied.text
                : row.rev !== p.rev
                  ? "草稿有更新，可继续对话。"
                  : "等待人工确认"}
            </p>
          </>
        )}
      </details>
    </section>
  );
}
export function Analysis({ w }) {
  let { open, act, d, u } = useApp(),
    x = w.analysis;
  if (!x?.scenes) return null;
  return (
    <>
      <h4>
        节奏与证据 · {x.scenes.length} 段 · 平均 {x.tempo} 秒
      </h4>
      <p>
        按画面变化和声音能量估计，最多分析前 180
        秒。语义由人工标记。首次商品露出{" "}
        {x.notes?.find((n) => n.kind === "商品露出")?.at ?? "待确认"}
      </p>
      {x.scenes.map((s) => (
        <Line
          key={s.start}
          title={s.start + "–" + s.end + " 秒 · " + s.kind}
          sub={"有声时长约 " + s.activeMs + " ms"}
        >
          <button
            onClick={() => {
              let v = document.querySelector(
                "dialog video",
              ) as HTMLVideoElement;
              if (v) v.currentTime = s.start;
            }}
          >
            定位片段
          </button>
        </Line>
      ))}
      {x.notes?.map((n) => (
        <p key={n.id}>
          {n.at}s · {n.kind} · {n.text} · {n.by}
        </p>
      ))}
      {["运营", "制作", "负责人"].includes(u.role) && (
        <button
          onClick={() =>
            open(
              "记录视频证据",
              <Form
                fields={[
                  [
                    "at",
                    "时间点（秒）",
                    (
                      document.querySelector("dialog video") as HTMLVideoElement
                    )?.currentTime.toFixed(2) || 0,
                    "number",
                    { min: 0, step: 0.01 },
                  ],
                  [
                    "kind",
                    "类型",
                    "商品露出",
                    ["商品露出", "口播", "卖点", "转化", "画面冲突"],
                  ],
                  ["text", "观察记录"],
                ]}
                submit="保存时间标记"
                onSave={(a) =>
                  act("annotation", {
                    ...a,
                    id: w.id,
                    rev: x.rev || 0,
                    asset: x.id,
                  })
                }
              />,
            )
          }
        >
          标注当前画面
        </button>
      )}
    </>
  );
}
