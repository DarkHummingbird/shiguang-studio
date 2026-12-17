import React, { useEffect, useRef, useState } from "react";
import { useApp, Form, Line, api, Empty, money } from "./ui";
import { goalField } from "./attribution";
import "./release.css";
function track(type, ids: string[] = [], ms = 0) {
  return api("command", { action: "attention", type, ids, ms }).catch(
    () => null,
  );
}
export function visible(id) {
  if (id) return track("证据展开", [id]);
}
export function useExposure(t) {
  let { ops, d } = useApp(),
    ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (
      !ops ||
      !d.settings.routine?.on ||
      !ref.current ||
      !t.hasSource ||
      t.status !== "候选"
    )
      return;
    let io = new IntersectionObserver(
      (items) => {
        if (items[0]?.isIntersecting && items[0].intersectionRatio >= 0.35) {
          track("推荐曝光", [t.id]);
          io.disconnect();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(ref.current);
    return () => io.disconnect();
  }, [t.id, ops, d.settings.routine?.on]);
  return ref;
}
export function useTime(i, j, d, ops) {
  useEffect(() => {
    if (!ops || !d?.settings.routine?.on || ![0, 1, 2, 3].includes(i)) return;
    if (!i && !j) track("简报打开");
    let start = Date.now(),
      last = start;
    const touch = () => {
      last = Date.now();
    };
    const flush = () => {
      let now = Date.now(),
        ms = Math.min(last + 15000, now) - start;
      if (
        ms >= 1000 &&
        document.visibilityState === "visible" &&
        document.hasFocus()
      )
        track("选题计时", [], Math.min(ms, 15000));
      start = now;
    };
    const timer = setInterval(flush, 15000);
    const events = ["keydown", "pointerdown", "wheel"];
    events.forEach((k) => window.addEventListener(k, touch));
    return () => {
      clearInterval(timer);
      flush();
      events.forEach((k) => window.removeEventListener(k, touch));
    };
  }, [i, j, d?.id, d?.settings.routine?.on, ops]);
}
export function Routine() {
  let { d, act, admin, ops, go, open, u, msg } = useApp(),
    cfg = d.settings.routine,
    r = d.settings.digest;
  const [busy, set] = useState(false);
  if (!ops) return null;
  const ready =
    d.products.length &&
    d.skus.some((x) => x.image && !x.revoked && x.until >= d.today);
  const steps = [
    ["本方账号", d.accounts.length, 9],
    ["商品与证据", d.skus.length, 7],
    ["绑定原图", ready, 7],
    ["关注竞品", d.watch.filter((a) => a.on).length, 2],
  ];
  function config() {
    open(
      "每日运营设置",
      <Form
        fields={[
          [
            "on",
            "自动整理机会",
            cfg?.on === false ? "停用" : "启用",
            ["启用", "停用"],
          ],
          [
            "hour",
            "晨报时间（北京时间整点）",
            cfg?.hour ?? 8,
            "number",
            { min: 0, max: 18 },
          ],
          [
            "min",
            "最低同期互动倍数",
            cfg?.min ?? 1.5,
            "number",
            { min: 0, max: 100, step: 0.1 },
          ],
          [
            "to",
            "晨报与晚间提醒",
            cfg?.to || u.id,
            d.members.filter(
              (m) => !m.disabled && ["运营", "负责人"].includes(m.role),
            ),
          ],
          [
            "review",
            "七日快照生成对照选题",
            cfg?.review === false ? "关闭" : "开启",
            ["开启", "关闭"],
          ],
          [
            "skip",
            "静默日期",
            cfg?.skip?.join("，") || "",
            "text",
            { required: false, placeholder: "YYYY-MM-DD，多日用逗号分隔" },
          ],
        ]}
        submit="保存运营设置"
        onSave={(x) =>
          act("configureFlow", {
            ...x,
            rev: cfg?.rev || 0,
            on: x.on === "启用",
            review: x.review === "开启",
          })
        }
      >
        <p>
          定时采集 → 筛选合并 → 晨报 → 人工选择 → 分端制作 →
          人工审核。启用时立即运行一次，仅使用模拟数据。停用后可在数据接入页单独管理采集。
        </p>
      </Form>,
    );
  }
  return (
    <section className="routine">
      <div className="bar auditbar">
        <h3>{cfg?.on ? "今日机会" : "开启每日运营"}</h3>
        {admin && <button onClick={config}>运营设置</button>}
        {(admin || cfg?.on) && (
          <button
            disabled={busy || !d.products.length || cfg?.on === false}
            className="pri"
            onClick={async () => {
              set(true);
              try {
                const r = await act("scan");
                if (r)
                  msg(
                    "已更新简报 · 可制作 " +
                      r.ready +
                      " 条" +
                      (r.failed.length ? "，请检查数据源" : ""),
                  );
              } finally {
                set(false);
              }
            }}
          >
            {busy ? "正在整理…" : cfg?.on ? "更新简报" : "启动模拟采集"}
          </button>
        )}
      </div>
      {!cfg?.on && (
        <>
          <p>
            选一款商品，绑定原图后启动。没有关注账号时，先用榜单发现机会。每天 8
            点推送简报，19 点提醒，外发关闭。
          </p>
          <div className="sgsteps">
            {steps.map(([label, n, k], index) => (
              <button key={label} onClick={() => go(k)}>
                {n ? "✓" : index + 1}　{label}
              </button>
            ))}
          </div>
        </>
      )}
      {cfg?.on && r && (
        <>
          <p>
            近 24 小时 · {r.accounts} 个关注账号 · {r.fresh} 条新作品 · {r.hot}{" "}
            条互动翻倍 · {r.sources} 个来源 · {new Date(r.at).toLocaleString()}
          </p>
          <div className="sgsteps">
            <b>{r.ready} 条可制作</b>
            <span>{r.needs} 条需补资料</span>
            <span>优先三条预计人工 {r.minutes} 分钟 · 本地合成 ¥0</span>
            <button onClick={() => go(3)}>查看机会</button>
          </div>
          {!r.ready && (
            <p>
              暂无就绪选题。检查商品证据、原图授权和互动门槛，或导入参考作品。
            </p>
          )}
        </>
      )}
    </section>
  );
}
export function FlowStart({ t }) {
  let { d, act, open, go, ops, u } = useApp();
  let targets = t.loop
    ? d.accounts.filter((a) => a.id === t.control.account)
    : d.accounts;
  if (!ops || t.status !== "候选" || !t.plan) return null;
  return (
    <button
      onClick={() =>
        open(
          "确认制作范围",
          <Form
            fields={[
              [
                "owner",
                "负责人",
                u.id,
                d.members.filter(
                  (m) =>
                    !m.disabled && ["负责人", "制作", "运营"].includes(m.role),
                ),
              ],
              ["due", "截止日", d.today, "date"],
              [
                "budget",
                "单稿预算上限（元）",
                0,
                "number",
                { min: 0, step: 0.01 },
              ],
              goalField(d),
              [
                "threshold",
                "达标阈值 · 默认商品点击率 %",
                4,
                "number",
                { min: 0, step: 0.01 },
              ],
            ]}
            submit="确认建稿并合成"
            onSave={async (x) => {
              let accounts = targets.filter((a) => x[a.id]).map((a) => a.id);
              let r = await act("runFlow", {
                ...x,
                accounts,
                budget: Math.round(x.budget * 100),
                topic: t.id,
                goal: "商品点击率",
              });
              if (r) go(4);
            }}
          >
            <h4>{t.title}</h4>
            <p>
              每个账号单独建稿。抖音生成视频，小红书生成图文。只用已授权原图，费用
              ¥0，缺资料时暂停，成品需送审。
            </p>
            {t.loop && (
              <p>
                沿用原稿账号、指标、时长及规格。拟调整{t.observation.variable}
                ，请复核字幕、语音和画面。
              </p>
            )}
            {targets.length ? (
              targets.map((a) => (
                <label className="field" key={a.id}>
                  <span>
                    <input
                      type="checkbox"
                      name={a.id}
                      defaultChecked={!a.expired}
                      disabled={a.expired}
                    />{" "}
                    {a.name}
                  </span>
                </label>
              ))
            ) : (
              <Empty>请先添加本方账号</Empty>
            )}
          </Form>,
        )
      }
    >
      连续制作
    </button>
  );
}
export function FlowStatus({ p }) {
  let { go, d, act, dirty, maker, refresh } = useApp();
  let job = d.jobs.find((j) => j.id === p.flow?.job),
    waiting = job && ["排队", "执行中"].includes(job.status);
  useEffect(() => {
    if (waiting && !dirty) {
      let timer = setTimeout(refresh, 1500);
      return () => clearTimeout(timer);
    }
  }, [waiting, d, dirty]);
  let can = maker && ["制作中", "已退回"].includes(p.status) && !p.file;
  return (
    <div className="sgsteps">
      <strong>
        {p.platform} · {p.format}
      </strong>
      {p.control?.variable && (
        <span>
          对照 #{p.control.publication} · {p.control.variable} · 原时长{" "}
          {p.control.ms / 1000} 秒
        </span>
      )}
      {p.flow && (
        <span>
          {p.output
            ? "合成完成"
            : waiting
              ? job.status
              : job?.error || p.flow.reason || "待更新"}
        </span>
      )}
      {can && p.flow && !p.output && !waiting && (
        <button
          disabled={dirty}
          onClick={() => act("resumeFlow", { id: p.id, rev: p.rev })}
        >
          继续合成
        </button>
      )}
      {p.format === "视频" && !p.file && (
        <button
          disabled={dirty}
          onClick={() => {
            sessionStorage.setItem("track/" + d.id + "/" + d.user.id, p.id);
            go(4, 3);
          }}
        >
          进入本稿剪辑
        </button>
      )}
      {d.projects
        .filter((x) => x.topic === p.topic && x.id !== p.id && !x.closed)
        .slice(0, 4)
        .map((x) => (
          <button key={x.id} onClick={() => go(4, 0, x.id)}>
            {x.platform} · {x.variant}
          </button>
        ))}
    </div>
  );
}
function Trial({ x }) {
  const show = (n, s = "") => (n == null ? "—" : n + s);
  return (
    <>
      <p>
        {x.ready
          ? "观察窗口已满 · 仅供模拟对照"
          : "等待完整活跃周、计时和末批满七日数据，缺样请延长观察"}
        。未采集的耗时不计零。
      </p>
      {[
        [x.before, "人工基线"],
        [x.after, "试用期"],
      ].map(([v, name]) => (
        <p key={name}>
          {name} · {v.active} 活跃周 · 周选题时长中位数{" "}
          {show(v.median, " 分钟")} · 周均达标 {show(v.weekly, " 条")} · 达标率{" "}
          {show(v.quality, "%")} · 按期回收 {show(v.recovery, "%")}
        </p>
      ))}
      <p>
        时长变化 {show(x.minutes, "%")}（目标下降 30%） · 按期回收目标 90% ·
        周均变化 {show(x.weekly, x.before.weekly === 0 ? " 条" : "%")}（目标提升
        15%，达标率不降）。零基线显示绝对变化。
      </p>
      {x.segments.map(({ name, pair }) => (
        <Line
          key={name}
          title={name}
          sub={
            "达标 / 到期 · 基线 " +
            pair[0].pass +
            "/" +
            pair[0].n +
            " → 试用 " +
            pair[1].pass +
            "/" +
            pair[1].n +
            (!pair.every((y) => y.n) ? " · 缺对照" : "")
          }
        />
      ))}
    </>
  );
}
export function Outcomes() {
  let { d, admin, act, open, go } = useApp(),
    r = d.performance;
  if (!r) return null;
  return (
    <section>
      <div className="bar auditbar">
        <h3>团队周报</h3>
        {d.id === d.user.workspace && (
          <button
            onClick={async () => {
              let rows = await api("workspaceReport");
              open(
                "各品牌活跃周汇总",
                <>
                  <p>
                    按品牌独立统计活跃团队。发生选题决策、送审或发布即计入，零发布活跃周也进入分母。
                  </p>
                  {!rows.length && <p>暂无活动</p>}
                  {rows.map((x) => (
                    <Line
                      key={x.week}
                      title={
                        x.week + " · 每个活跃品牌平均达标 " + x.avg + " 条"
                      }
                      sub={
                        x.count +
                        " 个活跃品牌 · 达标 " +
                        x.passed +
                        " / 到期 " +
                        x.mature +
                        " · 覆盖 " +
                        (x.coverage == null ? "—" : x.coverage + "%")
                      }
                    />
                  ))}
                </>,
              );
            }}
          >
            跨品牌周报
          </button>
        )}
        {admin && (
          <button
            onClick={() =>
              open(
                "记录试点起点",
                <Form
                  fields={[["start", "人工基线第一周 · 周一", "", "date"]]}
                  submit="保存起点"
                  onSave={(x) => act("baselineWeek", x)}
                >
                  <p>
                    按北京时间记录两周基线和四周试用。仅展示当前模拟环境记录，不作为真实成效。
                  </p>
                </Form>,
              )
            }
          >
            设置观察周期
          </button>
        )}
      </div>
      <p>
        当前品牌 · 所有可见账号 · 首次建稿{" "}
        {r.first == null ? "待观察" : r.first + " 分钟"} · 仅统计本地记录
      </p>
      <div className="sgstats">
        {r.stats.map((x) => (
          <div key={x.name}>
            <small>{x.name}</small>
            <h3>{x.rate == null ? "—" : x.rate + "%"}</h3>
            <small>
              {x.n} / {x.m}
            </small>
          </div>
        ))}
      </div>
      <p>
        分母只计相应窗口已到期的样本。选题计时按前台活跃片段估算，开启每日运营后记录。
      </p>
      {r.weeks.map((x) => (
        <Line
          key={x.week}
          title={
            x.week + " · 达标 " + x.passed + " 条 / 到期 " + x.mature + " 条"
          }
          sub={
            "发布 " +
            x.total +
            " 条 · 覆盖率 " +
            (x.coverage == null ? "—" : x.coverage + "%") +
            " · 选题约 " +
            x.minutes +
            " 分钟"
          }
        />
      ))}
      {r.groups.length > 0 && (
        <details>
          <summary>六周观察</summary>
          <Trial x={r.trial} />
          {r.groups.map((x) => (
            <p key={x.week}>
              {x.phase} · {x.week} ·{" "}
              {x.row ? x.row.passed + " 条达标" : "暂无活动"}
            </p>
          ))}
        </details>
      )}
      {d.topics
        .filter((t) => t.loop && !t.withdrawn)
        .map((t) => (
          <Line key={t.id} title={t.title} sub={t.hypothesis}>
            <button
              onClick={() =>
                open(
                  "复盘建议",
                  <>
                    <p>
                      {t.observation.source} · 第 {t.observation.revision} 版 ·
                      商品点击率 {(100 * t.observation.rate).toFixed(2)}%
                    </p>
                    <p>{t.hypothesis}</p>
                    <FlowStart t={t} />
                    <button onClick={() => go(3, 1)}>选题库</button>
                  </>,
                )
              }
            >
              查看实验建议
            </button>
          </Line>
        ))}
    </section>
  );
}
