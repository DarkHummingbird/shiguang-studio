import React, { useState } from "react";
import { ArrowRight, Sparkles, ShieldCheck, BookOpenCheck } from "lucide-react";
import { useApp, api, Line, money, Empty } from "./ui";
import { Evidence } from "./intel";
import { Adopt } from "./main";
import "./mission.css";
const platforms = ["抖音", "小红书"];
const route = (go, id = "") => go(0, 0, "/agents/" + id);
const clock = (t) =>
  new Date(t).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
const pct = (n) => (100 * n).toFixed(2) + "%";
export function MissionEntry() {
  const { ops, d, go } = useApp();
  if (!ops) return null;
  let pending = d.missions?.filter((x) => x.state === "待确认").length;
  return (
    <div className="sgEntry">
      <Sparkles size={22} />
      <div className="grow">
        <b>运营总控</b>
        <span>
          {pending
            ? pending + " 份方案待确认"
            : "查竞品、选方向，安排一批双端稿件"}
        </span>
      </div>
      <button onClick={() => route(go)}>
        进入总控 <ArrowRight size={15} />
      </button>
    </div>
  );
}
export function ReviewReport({ p }) {
  const { ops, d, go } = useApp();
  const issues = p.reviewReport || [],
    m = ops && d.missions?.find((m) => m.id === p.mission);
  return (
    <div className={"sgReview " + (issues.length ? "sgFlag" : "")}>
      <div className="row">
        <ShieldCheck size={17} />
        <b>
          审片助手 ·{" "}
          {issues.length ? issues.length + " 项待修正" : "文案与资料预检"}
        </b>
        {m && (
          <button className="link" onClick={() => route(go, m.id)}>
            返回推广任务
          </button>
        )}
      </div>
      {issues.map((x, i) => (
        <div key={i}>
          <strong>
            {x.where} · {x.why}
          </strong>
          <p>
            {x.quote && "「" + x.quote + "」 "}
            {x.fix}
          </p>
        </div>
      ))}
      <small>
        {p.file
          ? "上传成片仅检查标题、正文与素材资料，未识别片内字幕。"
          : "检查已保存的文案、字幕和商品规格。"}
        音轨、画面和实际功效仍需人工核对。
      </small>
    </div>
  );
}
function Findings({ report: r }) {
  const { d, open } = useApp();
  return (
    <div className="sgEvidence">
      <h3>情报助手 · {r.total} 条匹配</h3>
      <p>
        {r.platform || "全部平台"} · {r.watched ? "关注账号" : "品牌情报库"} ·
        近 {r.days} 天 · {r.keyword && "关键词 " + r.keyword + " · "}
        {clock(r.at)}
      </p>
      {!r.total ? (
        <p>暂无相关作品。可改为近 30 天，或到热点中心导入同款线索。</p>
      ) : (
        <>
          <p>
            按 24 小时互动量与该作者同期中位数之比排序，最多显示 12
            条。高互动不能推断销量。
          </p>
          {r.items.map((w) => (
            <Line
              key={w.id}
              title={w.title}
              sub={[
                w.source,
                w.author,
                w.platform,
                clock(w.time),
                "互动 " + (w.value ?? "—"),
                w.ratio == null
                  ? w.reason
                  : "中位数 " + w.median24h + " · " + w.ratio + " 倍",
              ].join(" · ")}
            >
              <button
                onClick={() =>
                  open(
                    "原始作品",
                    <Evidence work={d.works.find((x) => x.id === w.id)} />,
                  )
                }
              >
                查看来源
              </button>
            </Line>
          ))}
        </>
      )}
    </div>
  );
}
function BriefForm({ goal, intent, again }) {
  const { d, get, go, act, u } = useApp();
  const [counts, number] = useState<number[]>(
    again
      ? platforms.map(
          (name) =>
            again.targets.find(
              (t) => get("accounts", t.account)?.platform === name,
            )?.count || 0,
        )
      : intent.counts,
  );
  const options = platforms.map((n) =>
    d.accounts.filter((a) => a.platform === n && !a.expired),
  );
  const [accounts, change] = useState<string[]>(
    options.map(
      (group) =>
        group.find((a) => again?.targets.some((t) => t.account === a.id))?.id ||
        group[0]?.id ||
        "",
    ),
  );
  const markers = d.members.filter(
    (x) =>
      !x.disabled &&
      ["制作", "负责人", "运营"].includes(x.role) &&
      accounts.every(
        (id, i) => !counts[i] || get("accounts", id)?.available.includes(x.id),
      ),
  );
  const [busy, lock] = useState(false),
    [limit, price] = useState<string>(
      again
        ? String(again.limit / 100)
        : intent.limit == null
          ? ""
          : String(intent.limit / 100),
    );
  const total = counts.reduce((n, k) => n + k, 0);
  const product = intent.product;
  const choices = [...d.skus].sort(
    (a, b) => Number(b.product === product) - Number(a.product === product),
  );
  if (!choices.length || !d.accounts.length)
    return (
      <Empty>
        先准备商品规格、证明与发布账号。
        <button onClick={() => go(7)}>商品中心</button>{" "}
        <button onClick={() => go(9)}>团队与账号</button>
      </Empty>
    );
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        let f = new FormData(e.currentTarget);
        if (busy) return;
        lock(true);
        try {
          let spec = {
            goal,
            sku: f.get("sku"),
            owner: f.get("owner"),
            limit: Math.round(Number(limit) * 100),
            due: f.get("due"),
            targets: counts
              .map((count, i) => ({ count, account: accounts[i] }))
              .filter((x) => x.count),
            days: Number(f.get("days")),
            watched: f.has("watched"),
          };
          let r = await act("missionPlan", { spec });
          if (r) route(go, r.id);
        } finally {
          lock(false);
        }
      }}
    >
      <h3>核对任务范围</h3>
      <p>
        请确认具体规格与目标账号。每单最多 8
        份，每个平台可选一个账号。预览不建稿。
      </p>
      <div className="sgGrid">
        <label>
          商品与规格
          <select required name="sku" defaultValue={again?.sku || ""}>
            <option value="">
              {product ? "优先列出匹配商品，请确认规格" : "请选择商品和规格"}
            </option>
            {choices.map((s) => (
              <option key={s.id} value={s.id}>
                {get("products", s.product)?.name} · {s.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          总预算上限（元）
          <input
            name="limit"
            required
            type="number"
            step="0.01"
            min="0"
            max="1000000"
            value={limit}
            onChange={(e) => price(e.target.value)}
          />
        </label>
        {platforms.map((n, i) => (
          <div className="sgTarget" key={n}>
            <label>
              {n}账号
              <select
                aria-label={n + "账号"}
                value={accounts[i]}
                required={counts[i] > 0}
                onChange={(e) =>
                  change(accounts.map((x, k) => (k === i ? e.target.value : x)))
                }
              >
                {!options[i].length && <option value="">尚无账号</option>}
                {options[i].map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {i ? "图文篇数" : "视频条数"}
              <input
                aria-label={n + "数量"}
                type="number"
                required
                min="0"
                max="8"
                value={counts[i] || ""}
                placeholder="0"
                onChange={(e) =>
                  number(
                    counts.map((x, k) =>
                      k === i ? Number(e.target.value) : x,
                    ),
                  )
                }
                {...(counts[i] ? {} : { required: false })}
              />
            </label>
          </div>
        ))}
        <label>
          制作负责人
          <select
            name="owner"
            required
            key={markers.map((x) => x.id).join(".")}
            defaultValue={
              markers.find((x) => x.id === again?.owner)?.id ||
              markers.find((x) => x.role === "制作")?.id ||
              u.id
            }
          >
            {!markers.length && <option value="">暂无共同授权的成员</option>}
            {markers.map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} · {x.role}
              </option>
            ))}
          </select>
        </label>
        <label>
          截止日期（北京时间）
          <input
            name="due"
            type="date"
            required
            min={d.today}
            defaultValue={
              again && again.due >= d.today ? again.due : intent.due
            }
          />
        </label>
        <label>
          参考周期
          <select name="days" defaultValue={again?.days || intent.days}>
            <option value="7">近 7 天</option>
            <option value="30">近 30 天</option>
          </select>
        </label>
        <label className="sgTick">
          <input
            type="checkbox"
            name="watched"
            defaultChecked={again?.watched ?? intent.watched}
          />
          只看已关注的竞品
        </label>
      </div>
      <div className="sgActions">
        <span>
          {total > 8
            ? "超过 8 份，请减少数量"
            : total
              ? "计划 " + total + " 份 · 按最终采纳数量平分上限"
              : "至少选择一个平台，填写数量"}
        </span>
        <button
          className="pri"
          disabled={!total || total > 8 || busy || !markers.length}
        >
          生成方案预览
        </button>
      </div>
    </form>
  );
}
function Intake({ again }) {
  const { go, d, warn } = useApp();
  const example =
    "下周推广" +
    (d.products.find((g) => !g.off)?.name || "去渍喷雾") +
    "，预算300元，抖音5条，小红书3篇";
  const [goal, set] = useState(again?.goal || ""),
    [result, receive] = useState<any>(
      again ? { intent: { kind: "计划", counts: [0, 0], due: d.today } } : null,
    ),
    [busy, lock] = useState(false);
  function edit(s) {
    set(s);
    receive(null);
  }
  return (
    <>
      <section>
        <h2>这周要解决什么问题？</h2>
        <p>
          可以查询近 7 天或 30
          天的互动表现，也可以指定商品、预算、平台与数量。仅使用本地资料，外部服务关闭。
        </p>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            lock(true);
            try {
              receive(await api("agents/interpret", { goal }));
            } catch (err) {
              warn(err);
            } finally {
              lock(false);
            }
          }}
        >
          <textarea
            aria-label="运营目标"
            maxLength={300}
            disabled={busy}
            rows={2}
            placeholder={example}
            value={goal}
            onChange={(e) => edit(e.target.value)}
          />
          <div className="sgActions">
            <div className="row">
              <button
                disabled={busy}
                type="button"
                onClick={() => edit("过去七天，哪些关注账号的作品表现突出？")}
              >
                查询竞品表现
              </button>
              <button
                disabled={busy}
                type="button"
                onClick={() => edit(example)}
              >
                双端推广示例
              </button>
            </div>
            <button className="pri" disabled={busy || !goal.trim()}>
              解析需求 <ArrowRight size={14} />
            </button>
          </div>
        </form>
        {result?.report ? (
          <>
            <p>查询范围 · {result.product || "全部商品"}</p>
            <Findings report={result.report} />
          </>
        ) : (
          result && (
            <BriefForm
              intent={result.intent}
              goal={goal}
              again={again?.goal === goal ? again : null}
            />
          )
        )}
      </section>
      <section>
        <h3>推广任务 · {d.missions.length}</h3>
        {!d.missions.length && (
          <p>预览方案后可以在这里继续选择方向，或跟进已执行的任务。</p>
        )}
        {d.missions.map((m) => (
          <Line
            key={m.id}
            title={m.spec.goal}
            sub={[
              clock(m.created),
              m.state,
              m.outputs.length
                ? m.outputs.length + " 份已建稿"
                : "计划 " + m.items.length + " 份",
              money(m.spec.limit),
            ].join(" · ")}
          >
            <button onClick={() => route(go, m.id)}>查看任务</button>
          </Line>
        ))}
      </section>
    </>
  );
}
function Choose({ m }) {
  const { act, go, open, get } = useApp();
  const [picks, set] = useState<Record<string, number>>(() =>
      Object.fromEntries(m.items.map((row) => [row.key, 0])),
    ),
    [busy, lock] = useState(false);
  const selected = m.items
    .filter((i) => picks[i.key] >= 0)
    .map((i) => ({ key: i.key, choice: picks[i.key] }));
  const total = selected.length,
    base = Math.floor(m.spec.limit / (total || 1)),
    more = m.spec.limit % (total || 1);
  async function run(action) {
    if (busy) return;
    lock(true);
    try {
      const r = await act(action, { id: m.id, rev: m.rev, selected });
      if (r && action === "missionCancel") route(go);
    } finally {
      lock(false);
    }
  }
  return (
    <section>
      <h3>策划助手 · 勾选要制作的方向</h3>
      <p>
        每份保留一个方向。确认后分配项目额度，有可用素材的稿件自动本地合成，缺少资料的稿件保留待补。不会送审或发布。
      </p>
      {m.items.map((i) => {
        const c = picks[i.key],
          ref = m.report.items.find((w) => w.id === i.ref);
        return (
          <div className="sgIdea" key={i.key}>
            <label className="sgTick">
              <input
                type="checkbox"
                aria-label={"选择" + i.key}
                checked={c >= 0}
                onChange={(e) =>
                  set({ ...picks, [i.key]: e.target.checked ? 0 : -1 })
                }
              />
              <b>
                {i.platform} · {i.angle}
              </b>{" "}
              {i.missing && <em>{i.missing}</em>}
            </label>
            <p>
              {ref && "参考「" + ref.title + "」 · "}
              {i.reason}。{i.counter}
            </p>
            {i.contrast && (
              <p>
                同平台反例 · {i.contrast.title} 只有作者同期的{" "}
                {i.contrast.ratio} 倍{" "}
                <button
                  className="link"
                  onClick={() =>
                    open(
                      "反例依据",
                      <Evidence work={get("works", i.contrast.id)} />,
                    )
                  }
                >
                  核对反例
                </button>
              </p>
            )}
            {i.prior && (
              <small>
                同账号同款 · 发布 #{i.prior.publication} · 7 天自然点击率{" "}
                {pct(i.prior.rate)} · 上次假设「{i.prior.suggestion}」
              </small>
            )}
            {c >= 0 && (
              <div className="sgGrid">
                {i.choices.map((x, k) => (
                  <button
                    className="sgPick"
                    key={k}
                    aria-pressed={c === k}
                    onClick={() => set({ ...picks, [i.key]: k })}
                  >
                    <b>
                      {c === k ? "✓ " : ""}
                      {x.label}
                    </b>
                    {x.title}
                    <small>{x.why}</small>
                  </button>
                ))}
              </div>
            )}
            {c >= 0 && (
              <details>
                <summary>查看三段内容</summary>
                {i.choices[c].parts.map((line, k) => (
                  <p key={k}>
                    {k + 1} · {line}
                  </p>
                ))}
              </details>
            )}
          </div>
        );
      })}
      <div className="sgActions sgStick">
        <div>
          <b>
            已选 {total} / {m.items.length} 份
          </b>
          <p>
            {total
              ? "单稿上限 " +
                money(base) +
                (more ? "，前 " + more + " 份另加 1 分" : "") +
                " · 本地合成 ¥0"
              : "请至少选择一份"}
          </p>
        </div>
        <div className="row">
          <button disabled={busy} onClick={() => run("missionCancel")}>
            取消方案
          </button>
          <button
            className="pri"
            disabled={!total || busy}
            onClick={() => run("missionStart")}
          >
            确认分派并合成
          </button>
        </div>
      </div>
    </section>
  );
}
function Experiment({ id }) {
  let { get } = useApp();
  let t = get("topics", id);
  return t ? <Adopt t={t} /> : <Empty>当前账号无法查看该选题</Empty>;
}
function Tracking({ m }) {
  const { get, d, go, open, act } = useApp();
  let published = m.outputs.flatMap((x) => x.records);
  return (
    <>
      <section>
        <h3>创作助手 · {m.outputs.length} 份独立稿件</h3>
        <p>
          已结算 {money(m.cost.spent)} · 预占 {money(m.cost.held)}
          　确认送审和核准均需人工操作。
        </p>
        {m.outputs.map((o) => {
          let p = get("projects", o.project),
            item = m.items.find((x) => x.key === o.key);
          if (!p) return null;
          let job = d.jobs
            .filter((j) => j.project === p.id)
            .sort((a, b) => b.at.localeCompare(a.at))[0];
          let state = p.closed
            ? "已关闭"
            : p.status === "制作中"
              ? p.reviewReport?.length
                ? "需修正"
                : p.output || p.file
                  ? "待送审"
                  : job?.status === "完成"
                    ? "已改稿，请重新合成"
                    : job?.status || p.flow?.reason || o.reason || "待补资料"
              : p.status;
          return (
            <Line
              key={p.id}
              title={p.title}
              sub={[
                p.platform,
                item.choices[o.choice].label,
                "上限 " + money(p.budget),
                state,
              ].join(" · ")}
            >
              <button onClick={() => go(4, 0, p.id)}>进入项目</button>
            </Line>
          );
        })}
      </section>
      <section>
        <h3>复盘助手 · {published.length} 条发布记录</h3>
        <p>
          按同账号、平台、规格、投流与促销条件比较 7 天自然流量。至少有 3
          条早期可比记录时展示中位数。实验建议需要人工判断。
        </p>
        {!published.length && (
          <p>等待人工登记或模拟发布回执。排期不计入发布。</p>
        )}
        {published.map((r) => (
          <div className="sgIdea" key={r.id}>
            <b>
              #{r.id} · {r.external}
            </b>
            <p>
              {["2h", "24h", "7d"]
                .map((w) => w + (r.windows.includes(w) ? " 已回收" : " 暂无"))
                .join("　")}
            </p>
            {r.rate != null ? (
              <>
                <p>
                  7 天点击率 {pct(r.rate)} · {r.clicks} / {r.exposure} ·{" "}
                  {r.median != null
                    ? "历史中位数 " + pct(r.median)
                    : "可比样本 " + r.count + " 条，暂不判定趋势"}
                </p>
                <small>
                  {r.source} · 快照 {r.snapshot} · 修订 {r.revision}{" "}
                </small>
                <p>待验证假设 · {r.hypothesis}</p>
              </>
            ) : (
              <p>等待有效的 7 天自然流量曝光和点击数据。</p>
            )}
            <div className="row">
              <button onClick={() => go(5, 1, "/" + r.id)}>查看发布记录</button>
              {r.actionable && (
                <button
                  onClick={async () => {
                    let result = await act("missionExperiment", {
                      id: m.id,
                      publication: r.id,
                      snapshot: r.snapshot,
                    });
                    if (result)
                      open("核对对照选题", <Experiment id={result.id} />);
                  }}
                >
                  核对实验建议
                </button>
              )}
            </div>
          </div>
        ))}
      </section>
    </>
  );
}
export function MissionDesk() {
  const { ops, d, go, get } = useApp();
  if (!ops) return <Empty>仅运营和负责人可使用总控。</Empty>;
  const [, , , , id, mode] = location.hash.split("/"),
    m = d.missions.find((x) => x.id === id);
  return (
    <div className="sgDesk">
      <div className="sgActions">
        <h2>
          <BookOpenCheck size={20} /> 运营总控
        </h2>
        <button onClick={() => (id ? route(go) : go(0))}>
          {id ? "全部任务" : "返回今日简报"}
        </button>
      </div>
      {!id ? (
        <Intake again={null} />
      ) : !m ? (
        <Empty>任务不可见，请检查品牌和账号权限。</Empty>
      ) : mode === "copy" ? (
        <Intake again={m.spec} />
      ) : (
        <>
          <section>
            <div className="sgActions">
              <b className="tag soft">{m.state}</b>
              <button onClick={() => route(go, id + "/copy")}>
                复制并调整
              </button>
            </div>
            <h2>
              {get("products", get("skus", m.spec.sku)?.product)?.name} ·{" "}
              {m.spec.targets
                .map(
                  (t) =>
                    get("accounts", t.account)?.platform +
                    " " +
                    t.count +
                    " 份",
                )
                .join(" / ")}
            </h2>
            <p>原始需求 · {m.spec.goal}</p>
            {m.evidence && (
              <p>
                采用依据 · 规格资料 V{m.evidence.revision} · {m.evidence.fact} ·{" "}
                {m.evidence.proof}
              </p>
            )}
            <p>
              {get("skus", m.spec.sku)?.name} ·{" "}
              {m.spec.targets
                .map((t) => get("accounts", t.account)?.name)
                .join(" / ")}{" "}
              · {get("members", m.spec.owner)?.name} · 截止 {m.spec.due} · 上限{" "}
              {money(m.spec.limit)}
            </p>
            <details>
              <summary>情报助手 · {m.report.total} 条相关作品</summary>
              <Findings report={m.report} />
            </details>
            <details>
              <summary>执行记录 · {m.log.length} 步</summary>
              {m.log.map((l, i) => (
                <p key={i}>
                  {clock(l.at)} · {l.actor} · {l.role} · {l.tool} · {l.result} ·{" "}
                  {l.version} · {l.elapsed}ms · {money(l.cost)}
                </p>
              ))}
            </details>
          </section>
          {m.state === "待确认" ? (
            <Choose m={m} />
          ) : (
            m.outputs.length > 0 && <Tracking m={m} />
          )}
        </>
      )}
    </div>
  );
}
