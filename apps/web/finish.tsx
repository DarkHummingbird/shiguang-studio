import React, { useState } from "react";
import { useApp, Line, Empty, Form, money, file } from "./ui";
import { Output } from "./studio";
import { Evidence } from "./intel";
export const finalPages = {
  "9/8": Health,
  "7/3": Related,
  "8/3": Media,
  "8/4": Media,
  "8/5": Media,
  "8/6": Media,
  "4/5": Gallery,
  "4/6": Review,
};
export function FinalPage() {
  const { i, j } = useApp(),
    Page = finalPages[i + "/" + j];
  return <Page />;
}
function Health() {
  let { admin, d, refresh, open, act } = useApp(),
    r = d.readiness;
  if (!admin || !r) return <Empty>仅品牌负责人可查看</Empty>;
  let current = d.settings.paused ? "暂停" : d.rollouts.at(-1)?.stage,
    stage = ["内部演练", "单品牌模拟", "双品牌模拟"],
    next = stage[stage.indexOf(current) + 1];
  function change(s) {
    open(
      "核对 · " + s,
      <Form
        fields={[["reason", "变更理由"]]}
        submit={"确认" + s}
        onSave={(x) => act("rollout", { stage: s, ...x })}
      >
        <p>
          {s === "暂停"
            ? "停止接收新任务，待执行的排期需重新确认。正在执行的本地任务仍会完成。"
            : "仅对本品牌本机模拟生效。核对回执、预算、权限和文件后再继续。"}
        </p>
      </Form>,
    );
  }
  return (
    <>
      <section>
        <div className="bar">
          <h3>
            运行检查 · {d.settings.paused ? "已暂停" : current || "本地开发"}
          </h3>
          <button onClick={refresh}>重新检查</button>
          {next && (
            <button
              className="pri"
              disabled={!r.ok}
              onClick={() => change(next)}
            >
              进入{next}
            </button>
          )}
          {!d.settings.paused && (
            <button onClick={() => change("暂停")}>暂停自动执行</button>
          )}
        </div>
        <p>
          {r.health
            .map(
              (x) =>
                ({ scheduler: "调度", queue: "渲染", backup: "备份" })[x.name] +
                " · " +
                (x.ok ? "正常" : x.age == null ? "暂无心跳" : "超时"),
            )
            .join("　")}
        </p>
        <p>
          模拟接口 v1 · {r.ports.filter((x) => x.mode === "fixture").length} /{" "}
          {r.ports.length}　真实执行关闭
        </p>
        <p>当前仅开放本地模拟，外部发布与真实模型关闭。各品牌需独立确认。</p>
      </section>
      <div className="metrics">
        {[
          ["可用余额", money(r.totals.free)],
          ["待核回执", r.receipts + r.open],
          ["任务异常", r.jobs],
          ["异常关联", r.missing + r.duplicate],
        ].map(([name, value]) => (
          <section key={name}>
            <p>{name}</p>
            <h2>{value}</h2>
          </section>
        ))}
      </div>
      <section>
        <h3>本地备份</h3>
        {d.backup ? (
          <Line
            title={
              d.backup.action + " · " + new Date(d.backup.at).toLocaleString()
            }
            sub={d.backup.object}
          />
        ) : (
          <p>未找到当前空间的快照，请按应急手册执行本机备份。</p>
        )}
        <p>恢复时校验记录及媒体摘要，仅允许还原到全新、默认暂停的隔离空间。</p>
      </section>
      <section>
        <h3>阶段记录</h3>
        {[...d.rollouts].reverse().map((x) => (
          <Line
            key={x.id}
            title={x.stage + " · " + x.reason}
            sub={
              x.at +
              " · " +
              x.by +
              " · 负责人复核 " +
              (x.audit.ok ? "通过" : "存在异常")
            }
          />
        ))}
      </section>
    </>
  );
}
function Related() {
  let { d, get, go, open } = useApp(),
    [id, set] = useState(d.skus[0]?.id),
    s = get("skus", id);
  if (!s) return <Empty>请先建立商品与款式</Empty>;
  return (
    <section>
      <label className="field">
        定位款式
        <select value={id} onChange={(e) => set(e.target.value)}>
          {d.skus.map((s) => (
            <option value={s.id} key={s.id}>
              {get("products", s.product).name} · {s.name}
            </option>
          ))}
        </select>
      </label>
      <Line title={s.fact} sub={s.proof + " · " + s.until} />
      <h3>历史发布 · 以审核版本为准</h3>
      {d.publications
        .filter(
          (r) =>
            get("versions", get("releases", r.release).version).draft.sku ===
            id,
        )
        .map((r) => {
          let v = get("versions", get("releases", r.release).version);
          return (
            <Line
              key={r.id}
              title={"#" + r.id + " · " + v.draft.title + " · V" + v.number}
              sub={r.external + " · " + r.time}
            >
              <button onClick={() => open("锁定成品", <Output p={v.draft} />)}>
                预览锁定版
              </button>
            </Line>
          );
        })}
      <h3>关联选题与成品</h3>
      {d.topics
        .filter((t) => t.sku === id)
        .map((t) => (
          <Line key={t.id} title={t.title} sub={t.status}>
            <button
              onClick={() =>
                open(
                  "选题依据",
                  <Evidence topic={t} work={get("works", t.works[0])} />,
                )
              }
            >
              依据
            </button>
          </Line>
        ))}
      {d.projects
        .filter((p) => p.sku === id)
        .map((p) => (
          <Line
            key={p.id}
            title={p.title}
            sub={
              p.platform +
              " · " +
              p.status +
              " · 发布 " +
              d.publications.filter(
                (r) =>
                  r.project === p.id &&
                  get("versions", get("releases", r.release).version).draft
                    .sku === id,
              ).length +
              " 次"
            }
          >
            <button onClick={() => go(4, 0, p.id)}>追溯项目</button>
          </Line>
        ))}
    </section>
  );
}
function Gallery() {
  let { d, get, open, go } = useApp();
  return (
    <section>
      <h3>已批准版本</h3>
      {!d.releases.some((r) => !r.withdrawn) && (
        <Empty>通过审核后在这里归档</Empty>
      )}
      {d.releases
        .filter((r) => !r.withdrawn)
        .map((r) => {
          let v = get("versions", r.version),
            p = v.draft;
          return (
            <Line
              key={r.id}
              title={p.title + " · V" + v.number}
              sub={p.platform + " · " + r.by + " · " + r.at}
            >
              <button onClick={() => open("锁定成品", <Output p={p} />)}>
                预览锁定版
              </button>
              <button onClick={() => go(4, 0, p.id)}>当前项目</button>
            </Line>
          );
        })}
    </section>
  );
}
function Review() {
  let { d, go } = useApp();
  return (
    <section>
      <h3>返工清单</h3>
      {!d.projects.some((p) => p.notes?.length) && <Empty>暂无返工意见</Empty>}
      {d.projects.flatMap(
        (p) =>
          p.notes?.map((n) => (
            <Line
              key={p.id + n.v}
              title={p.title + " · V" + n.v}
              sub={n.by + " · " + n.note + " · " + p.status}
            >
              <button onClick={() => go(4, 0, p.id)}>处理项目</button>
            </Line>
          )) || [],
      )}
    </section>
  );
}
function Media() {
  let { d, j, open, go } = useApp(),
    [q, set] = useState(""),
    [page, move] = useState(0);
  let rows = d.assets.filter(
    (a) =>
      !a.archived &&
      a.name.includes(q) &&
      (j === 6
        ? ["仅分析", "仅供参考"].includes(a.right)
        : a.type === ["image", "video", "audio"][j - 3]),
  );
  return (
    <section>
      <div className="bar">
        <input
          aria-label="筛选文件"
          placeholder="搜索素材名称"
          value={q}
          onChange={(e) => {
            move(0);
            set(e.target.value);
          }}
        />
        <button disabled={page === 0} onClick={() => move(page - 1)}>
          上一页
        </button>
        <button
          disabled={(page + 1) * 20 >= rows.length}
          onClick={() => move(page + 1)}
        >
          下一页
        </button>
      </div>
      {!rows.length && <Empty>没有匹配的素材</Empty>}
      {rows.slice(page * 20, page * 20 + 20).map((a) => (
        <Line
          key={a.id}
          title={a.name}
          sub={a.right + " · " + a.platform + " · " + a.until}
        >
          <button
            onClick={() =>
              open(
                "授权与引用",
                <>
                  <p>
                    {a.name} · {a.sku || "通用"} · {a.right} · {a.until}
                  </p>
                  {a.revoked || a.until < d.today || a.right === "仅供参考" ? (
                    <p>当前不可预览</p>
                  ) : a.type === "image" ? (
                    <img alt={a.name} src={file(a.id)} />
                  ) : a.type === "video" ? (
                    <video src={file(a.id)} controls />
                  ) : (
                    <audio src={file(a.id)} controls />
                  )}
                  {d.projects
                    .filter((p) =>
                      [
                        p.file,
                        p.voice,
                        p.tracks?.music,
                        ...(p.tracks?.layers || []).map((l) => l.asset),
                        ...p.parts.map((s) => s.asset),
                      ].includes(a.id),
                    )
                    .map((p) => (
                      <Line key={p.id} title={p.title} sub={p.status}>
                        <button onClick={() => go(4, 0, p.id)}>查看项目</button>
                      </Line>
                    ))}
                </>,
              )
            }
          >
            授权详情
          </button>
        </Line>
      ))}
    </section>
  );
}
