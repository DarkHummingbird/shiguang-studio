import { scoped, preview } from "./ui";
import React, { useEffect, useState, useRef } from "react";
import { useApp, api, Line, Form, Empty, file, money } from "./ui";
import { ArrowUp, ArrowDown, Plus, Trash2 } from "lucide-react";
function useJobs() {
  let { d, refresh } = useApp();
  useEffect(() => {
    if (d.jobs.some((j) => ["排队", "执行中"].includes(j.status))) {
      let id = setTimeout(refresh, 1200);
      return () => clearTimeout(id);
    }
  }, [d]);
}
export function Output({ p }: any) {
  let { get, d, ops, act } = useApp(),
    j = get("jobs", p.output),
    v = d.versions.find(
      (v) =>
        v.draft.output === p.output && v.project === p.id && v.number === p.v,
    );
  let url = (n) => scoped("/api/output/" + j.id + "/" + n);
  return (
    <>
      {p.file && <video controls src={file(p.file)} />}
      {j?.files && (
        <>
          {p.format === "视频" ? (
            <video
              controls
              playsInline
              poster={url("cover.png")}
              src={url("video.mp4")}
            />
          ) : (
            <div className="grid">
              {Object.keys(j.files)
                .filter((k) => k.endsWith(".png"))
                .sort()
                .map((k) => (
                  <div key={k}>
                    <img src={url(k)} alt={k} />
                    {ops &&
                      v &&
                      d.releases.some(
                        (r) => !r.withdrawn && r.version === v.id,
                      ) && (
                        <a download={k} href={url(k)}>
                          下载 {k}
                        </a>
                      )}
                  </div>
                ))}
            </div>
          )}
          <p>
            {preview && p.format === "视频"
              ? "分镜快览 · 无声缩时"
              : "成品预览"}{" "}
            · {j.files["delivery.zip"].slice(0, 16)}
          </p>
          {ops &&
            v &&
            d.releases.some((r) => !r.withdrawn && r.version === v.id) && (
              <a className="tag" href={url("delivery.zip")}>
                下载交付包 ZIP
              </a>
            )}
        </>
      )}
      {p.status === "已通过" &&
        ops &&
        p.release &&
        get("projects", p.id)?.rev === p.rev && (
          <button onClick={() => act("revise", { id: p.id, rev: p.rev })}>
            另存新版本
          </button>
        )}
    </>
  );
}
import { Credit } from "./operations";
function Task({ job: j }: any) {
  let { get, act, go, maker } = useApp(),
    p = get("projects", j.project);
  let run = (action) => act(action, { id: p.id, rev: p.rev, job: j.id });
  return (
    <Line
      title={j.kind + " · " + j.status + "　" + p.title}
      sub={
        "V" +
        j.version +
        " · " +
        j.id.slice(0, 8) +
        " · 预占 " +
        money(j.held) +
        " · 结算 " +
        money(j.cost) +
        " " +
        (j.error || "")
      }
    >
      <Credit j={j} />
      {maker &&
        (["排队", "执行中"].includes(j.status) ? (
          <button onClick={() => run("cancel")}>取消任务</button>
        ) : j.status === "待核对" ? (
          <button onClick={() => run("query")}>查询回执</button>
        ) : ["已取消", "失败"].includes(j.status) &&
          !["待审核", "已通过"].includes(p.status) ? (
          <button onClick={() => run("again")}>重试</button>
        ) : null)}
      <button className="link" onClick={() => go(4, 0, p.id)}>
        回到项目
      </button>
    </Line>
  );
}
export function Costs() {
  useJobs();
  let { d, i, admin, open, act } = useApp(),
    held = d.jobs.reduce((a, b) => a + b.held, 0),
    spent = d.jobs.reduce((a, b) => a + b.cost, 0),
    n = d.releases.filter((r) => !r.withdrawn).length;
  return (
    <section>
      <div className="head">
        {i === 6 ? "制作成本" : "生成队列"}
        {admin && (
          <button
            onClick={() =>
              open(
                "团队预算与审批",
                <Form
                  fields={[
                    [
                      "limit",
                      "上限（元）",
                      d.settings.limit / 100,
                      "number",
                      { min: 0 },
                    ],
                    [
                      "dual",
                      "审批策略",
                      d.settings.dual ? "双人复核" : "允许自审",
                      ["允许自审", "双人复核"],
                    ],
                  ]}
                  submit="保存配置"
                  onSave={(a) =>
                    act("limit", {
                      limit: +a.limit * 100,
                      dual: a.dual === "双人复核",
                    })
                  }
                />,
              )
            }
          >
            调整预算
          </button>
        )}
      </div>
      <div className="note">
        模拟账本　·　已结算 {money(spent)}　预占 {money(held)}　自动化{" "}
        {money(d.runs.reduce((n, r) => n + r.cost, 0))}　团队上限{" "}
        {money(d.settings.limit)}　每份批准成本 {n ? money(spent / n) : "—"}
      </div>
      {d.jobs
        .slice()
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((j) => (
          <Task key={j.id} job={j} />
        ))}
      {!d.jobs.length && <Empty>暂无任务</Empty>}
    </section>
  );
}
export function Editor({ p }: any) {
  useJobs();
  let { d, act, open, get, warn, refresh, msg, markDirty } = useApp(),
    [x, set] = useState(p),
    [pick, select] = useState(() =>
      Math.max(
        0,
        p.parts.findIndex(
          (s) =>
            s.id ===
            sessionStorage.getItem(
              "shot/" + d.id + "/" + d.user.id + "/" + p.id,
            ),
        ),
      ),
    ),
    [state, status] = useState("已保存"),
    [busy, lock] = useState(false);
  let video = p.format === "视频",
    s = x.parts[pick] || x.parts[0],
    asset = get("assets", s.asset),
    jobs = d.jobs
      .filter((j) => j.project === p.id)
      .sort((a, b) => b.at.localeCompare(a.at)),
    active = jobs.some((j) => ["排队", "执行中"].includes(j.status));
  let candidates = jobs.find(
    (j) => j.slot === s.id && j.status === "完成" && j.options,
  );
  let available = d.assets.filter(
    (a) =>
      (!a.sku || a.sku === p.sku) &&
      !a.revoked &&
      a.until >= d.today &&
      ["已授权", "自有"].includes(a.right) &&
      ["全部", p.platform].includes(a.platform),
  );
  let changed = state === "待保存",
    disabled = busy || active || state !== "已保存";
  let cache = "edit/" + d.id + "/" + d.user.id + "/" + p.id;
  useEffect(() => {
    if (state === "已保存") {
      set(p);
      select((i) => Math.min(i, p.parts.length - 1));
    }
  }, [p.rev]);
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(save, 1700),
      prevent = (e) => {
        e.preventDefault();
        e.returnValue = true;
      };
    window.addEventListener("beforeunload", prevent);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("beforeunload", prevent);
    };
  }, [x, changed]);
  useEffect(() => {
    sessionStorage.setItem("shot/" + d.id + "/" + d.user.id + "/" + p.id, s.id);
  }, [s.id]);
  function edit(delta) {
    if (
      delta.parts &&
      p.parts.some((old) => {
        if (!old.locked) return false;
        let next = delta.parts.find((t) => t.id === old.id);
        return (
          !next ||
          ["kind", "asset", "text", "size", "y", "ms", "method"].some(
            (k) => next[k] !== old[k],
          )
        );
      })
    ) {
      msg("请先解锁片段并保存");
      return;
    }

    markDirty(true);
    set({ ...x, ...delta });
    status("待保存");
    sessionStorage.setItem(cache, JSON.stringify({ ...x, ...delta }));
  }
  function patch(a) {
    edit({ parts: x.parts.map((z) => (z.id === s.id ? { ...z, ...a } : z)) });
  }
  function move(k) {
    if (k < 0 || k >= x.parts.length) return;
    let parts = x.parts.slice();
    parts.splice(k, 0, parts.splice(pick, 1)[0]);
    select(k);
    edit({ parts });
  }
  async function save() {
    if (busy) return;
    lock(true);
    try {
      let r = await api("command", {
        action: "save",
        id: p.id,
        rev: x.rev,
        title: x.title,
        body: x.body,
        parts: x.parts,
        voice: x.voice,
      });
      markDirty(false);
      set({ ...x, ...r });
      status("已保存");
      sessionStorage.removeItem(cache);
      await refresh();
    } catch (e) {
      warn(e);
      if (e.status === 409) await refresh();
      status("保存失败");
    } finally {
      lock(false);
    }
  }
  function submit(action, data = {}) {
    return act(action, { id: p.id, rev: p.rev, ...data });
  }
  return (
    <>
      <section>
        <div className="bar">
          <h3>
            {video ? "视频分镜" : "图文笔记"}　·　{x.parts.length}{" "}
            {video ? "镜" : "页"}
          </h3>
          <div className="row">
            <small>
              {state}　{p.saved && new Date(p.saved).toLocaleTimeString()}
            </small>
            {state !== "已保存" && (
              <button disabled={busy} onClick={save}>
                保存修改
              </button>
            )}
            <button
              className="pri"
              disabled={disabled || !!p.file || !!p.recheck}
              onClick={() => submit("render")}
            >
              {video ? "合成视频" : "生成图文包"}
            </button>
          </div>
        </div>
        {state === "已保存" && sessionStorage.getItem(cache) && (
          <button
            onClick={() => {
              let v = JSON.parse(sessionStorage.getItem(cache)!);
              markDirty(true);
              set(v);
              status("待保存");
            }}
          >
            恢复未保存副本
          </button>
        )}
        {state === "保存失败" && (
          <>
            <a
              download="草稿.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(JSON.stringify(x))
              }
            >
              下载草稿副本
            </a>
            <p>
              服务器版本 V{p.v} · 修订 {p.rev}，本地修订 {x.rev}
              。请保留副本后刷新核对。
            </p>
            {p.rev !== x.rev && (
              <>
                <Line title="服务器标题" sub={p.title} />
                <Line title="服务器文案" sub={p.body} />
              </>
            )}
            <p>本地改动保存在当前标签页。</p>
          </>
        )}
        {p.file && (
          <div className="note">
            当前采用上传的整片。保存分镜修改后将切回编辑模式。
          </div>
        )}
        {jobs.slice(0, 2).map((j) => (
          <Task key={j.id} job={j} />
        ))}
        <fieldset disabled={busy || active}>
          <label className="field">
            标题
            <input
              value={x.title}
              onChange={(e) => edit({ title: e.target.value })}
            />
          </label>
          <label className="field">
            {video ? "脚本与发布文案" : "正文与话题"}
            <textarea
              value={x.body}
              onChange={(e) => edit({ body: e.target.value })}
            />
          </label>
          <div className="editor">
            <div>
              {x.parts.map((a, k) => (
                <button
                  key={a.id}
                  className={"asset " + (a.id === s.id ? "sel" : "")}
                  draggable
                  onDragStart={(e) => {
                    select(k);
                  }}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => move(k)}
                  onClick={() => select(k)}
                >
                  {a.asset && get("assets", a.asset)?.type === "image" && (
                    <img width="64" src={file(a.asset)} />
                  )}
                  第 {k + 1} {video ? "镜" : "页"} · r{a.rev}
                  {a.locked ? " · 锁定" : ""}
                </button>
              ))}
              <button
                onClick={() => {
                  edit({
                    parts: [
                      ...x.parts,
                      {
                        ...s,
                        id: crypto.randomUUID(),
                        rev: 1,
                        text: "新增内容",
                      },
                    ],
                  });
                  select(x.parts.length);
                }}
              >
                <Plus />
                增加
              </button>
            </div>
            <section className="work">
              <div className="bar">
                <span className="tag ink">{video ? "9 : 16" : "3 : 4"}</span>
                <small>排版预览 · 拖动字幕</small>
                <button
                  disabled={disabled}
                  onClick={() => patch({ locked: !s.locked })}
                >
                  {s.locked ? "解锁片段" : "锁定片段"}
                </button>
              </div>
              <div className="bar auditbar">
                <button
                  disabled={x.parts.length >= 20}
                  onClick={() => {
                    let parts = x.parts.slice();
                    parts.splice(pick + 1, 0, {
                      ...s,
                      id: crypto.randomUUID(),
                      rev: 1,
                    });
                    edit({ parts });
                    select(pick + 1);
                  }}
                >
                  复制{video ? "镜头" : "本页"}
                </button>
                {video ? (
                  <>
                    <button
                      disabled={s.locked || s.ms < 2000 || x.parts.length >= 20}
                      onClick={() => {
                        let parts = x.parts.slice(),
                          ms = Math.floor(s.ms / 80) * 40;
                        parts.splice(
                          pick,
                          1,
                          { ...s, ms },
                          {
                            ...s,
                            id: crypto.randomUUID(),
                            rev: 1,
                            ms: s.ms - ms,
                          },
                        );
                        edit({ parts });
                      }}
                    >
                      平分镜头
                    </button>
                    <button
                      title="保留当前镜头素材，合并文案与时长"
                      disabled={
                        s.locked ||
                        x.parts[pick + 1]?.locked ||
                        !x.parts[pick + 1] ||
                        s.ms + x.parts[pick + 1]?.ms > 30000 ||
                        s.text.length + x.parts[pick + 1]?.text.length >= 160
                      }
                      onClick={() => {
                        let parts = x.parts.slice(),
                          next = parts[pick + 1];
                        parts.splice(pick, 2, {
                          ...s,
                          ms: s.ms + next.ms,
                          text: s.text + " " + next.text,
                        });
                        edit({ parts });
                      }}
                    >
                      合并下一镜
                    </button>
                  </>
                ) : null}
                <button
                  onClick={() =>
                    edit({
                      parts: x.parts.map((t) =>
                        t.locked
                          ? t
                          : {
                              ...t,
                              size: s.size,
                              y: s.y,
                            },
                      ),
                    })
                  }
                >
                  全篇应用排版
                </button>
              </div>
              <div
                className={"poster " + (video ? "vertical" : "")}
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => {
                  if (e.currentTarget.hasPointerCapture(e.pointerId)) {
                    let r = e.currentTarget.getBoundingClientRect();
                    patch({
                      y: Math.round(
                        Math.min(
                          90,
                          Math.max(10, ((e.clientY - r.top) / r.height) * 100),
                        ),
                      ),
                    });
                  }
                }}
              >
                {asset?.type === "video" ? (
                  <video muted src={file(asset.id)} />
                ) : asset ? (
                  <img draggable={false} src={file(asset.id)} />
                ) : (
                  <Empty>请绑定当前 SKU 的素材</Empty>
                )}
                <b style={{ top: s.y + "%", left: "50%", fontSize: s.size }}>
                  {s.text}
                </b>
              </div>
              <div className="row">
                <button disabled={!pick} onClick={() => move(pick - 1)}>
                  <ArrowUp />
                  前移
                </button>
                <button
                  disabled={pick === x.parts.length - 1}
                  onClick={() => move(pick + 1)}
                >
                  <ArrowDown />
                  后移
                </button>
                <button
                  disabled={s.locked || x.parts.length === 1}
                  onClick={() => {
                    edit({ parts: x.parts.filter((a) => a.id !== s.id) });
                    select(0);
                  }}
                >
                  <Trash2 />
                  移除
                </button>
              </div>
            </section>
            <div>
              {video && (
                <label className="field">
                  镜头来源
                  <select
                    value={s.method || "已有素材"}
                    disabled={s.locked}
                    onChange={(e) => patch({ method: e.target.value })}
                  >
                    {["已有素材", "实拍", "生成"].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              <label className="field">
                {video ? "景别与动作" : "页面用途"}
                <input
                  value={s.kind}
                  onChange={(e) => patch({ kind: e.target.value })}
                />
              </label>
              <label className="field">
                {video ? "镜头字幕" : "页面文字"}
                <textarea
                  value={s.text}
                  onChange={(e) => patch({ text: e.target.value })}
                />
              </label>
              <label className="field">
                素材
                <select
                  value={s.asset || ""}
                  onChange={(e) => patch({ asset: e.target.value })}
                >
                  <option value="">请选择</option>
                  {available
                    .filter(
                      (a) =>
                        a.type === "image" || (video && a.type === "video"),
                    )
                    .map((a) => (
                      <option key={a.id} value={a.id}>
                        {a.name}
                      </option>
                    ))}
                </select>
              </label>
              <label className="field">
                字号 {s.size}
                <input
                  type="range"
                  min="12"
                  max="32"
                  value={s.size}
                  onChange={(e) => patch({ size: +e.target.value })}
                />
              </label>
              {video && (
                <>
                  <label className="field">
                    时长（秒）
                    <input
                      type="number"
                      min={1}
                      max={30}
                      step={0.04}
                      value={s.ms / 1000}
                      onChange={(e) =>
                        patch({ ms: Math.round(+e.target.value * 1000) })
                      }
                    />
                  </label>
                  <label className="field">
                    配音
                    <select
                      value={x.voice || ""}
                      onChange={(e) => edit({ voice: e.target.value })}
                    >
                      <option value="">节奏示例 · 可替换为配音</option>
                      {available
                        .filter((a) => a.type === "audio")
                        .map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.name}
                          </option>
                        ))}
                    </select>
                  </label>
                </>
              )}
              <button
                disabled={disabled || s.locked || s.method === "实拍"}
                onClick={() =>
                  open(
                    "模拟生成 · 仅当前片段",
                    <Form
                      fields={[
                        ["mode", "回执", "成功", ["成功", "失败", "超时"]],
                      ]}
                      submit="确认模拟生成"
                      onSave={(a) => submit("candidate", { ...a, slot: s.id })}
                    >
                      单次预占 15 元。超时演练预占 30 元，核对后结算 22
                      元。仅使用本地固定候选。
                    </Form>,
                  )
                }
              >
                生成候选
              </button>
              {candidates?.options
                .filter((id) => available.some((a) => a.id === id))
                .map((id) => (
                  <button
                    key={id}
                    disabled={s.locked || s.method === "实拍"}
                    onClick={() => patch({ asset: id, method: "生成" })}
                  >
                    采用
                    <img src={file(id)} width="40" />
                  </button>
                ))}
            </div>
          </div>
        </fieldset>
      </section>
    </>
  );
}
function Csv() {
  let { d, act, close, msg } = useApp(),
    [csv, set] = useState(""),
    [map, bind] = useState<any>({}),
    [r, preview] = useState<any>(),
    [confirm, approve] = useState(false);
  async function check(m = map) {
    let a = await act("csv", { csv, map: m }, true);
    if (a) {
      preview(a);
      approve(false);
    }
  }
  return (
    <>
      <p>模板列　id,window,views,likes,clicks,orders　·　likes 表示互动合计</p>
      <input
        type="file"
        accept=".csv"
        onChange={async (e) => {
          set(await e.target.files![0].text());
          preview(null);
          bind({});
        }}
      />
      <textarea
        value={csv}
        onChange={(e) => {
          set(e.target.value);
          preview(null);
          bind({});
        }}
      />
      <button onClick={() => check()}>预览与校验</button>
      {r && (
        <>
          <h3>列映射</h3>
          {r.cols.map((k, i) => (
            <Line
              key={k}
              title={
                [
                  "发布编号",
                  "累计窗口",
                  "流量类型",
                  "浏览",
                  "互动合计",
                  "商品点击",
                  "订单",
                  "商品曝光",
                  "3 秒留存",
                  "收藏",
                  "退款单数",
                  "成交额（分）",
                  "投放费用（分）",
                  "评论",
                  "分享",
                  "点赞",
                  "完播人数",
                  "平台",
                  "账号编号",
                  "平台作品编号",
                ][i] ?? d.measures?.[k]
              }
            >
              <select
                value={map[k] ?? r.header.indexOf(k)}
                onChange={(e) => {
                  let m = { ...map, [k]: +e.target.value };
                  bind(m);
                  preview({ ...r, count: 0, rows: [] });
                }}
              >
                <option value={-1}>不导入</option>
                {r.header.map((x, j) => (
                  <option value={j} key={j}>
                    {x}
                  </option>
                ))}
              </select>
            </Line>
          ))}
          <button onClick={() => check()}>按映射重新预览</button>
          {r.rows.some((row) => row.error) && (
            <a
              download="导入错误.json"
              href={
                "data:application/json;charset=utf-8," +
                encodeURIComponent(
                  JSON.stringify(
                    r.rows.filter((row) => row.error),
                    null,
                    2,
                  ),
                )
              }
            >
              下载错误行与原因
            </a>
          )}
          {r.rows.map((row) => (
            <Line
              key={row.line}
              title={
                "行 " +
                row.line +
                " · " +
                (row.error || row.state + " #" + row.id + " " + row.window)
              }
              sub={JSON.stringify(row.values)}
            />
          ))}
          {r.rows.some((x) => x.state === "修订") && (
            <label>
              <input
                type="checkbox"
                checked={confirm}
                onChange={(e) => approve(e.target.checked)}
              />
              确认保留旧值并新增修订
            </label>
          )}
          <footer>
            <button
              className="pri"
              disabled={
                !r.count || (!confirm && r.rows.some((x) => x.state === "修订"))
              }
              onClick={() =>
                act("csv", { csv, map, digest: r.digest, save: true })
              }
            >
              确认导入 {r.count} 条
            </button>
          </footer>
        </>
      )}
    </>
  );
}
export function ImportTools({ record: r }: any) {
  let { d, ops, act, open, go, get } = useApp();
  if (!ops) return null;
  if (!r)
    return (
      <div className="row">
        <button onClick={() => open("导入 CSV", <Csv />)}>导入 CSV</button>
        {d.batches
          .filter((b) => !b.withdrawn)
          .map((b) => (
            <button key={b.id} onClick={() => act("withdraw", { batch: b.id })}>
              撤回 {b.id.slice(0, 6)} · {b.count} 条
            </button>
          ))}
      </div>
    );
  let p = get("versions", get("releases", r.release).version).draft,
    t = get("topics", p.topic);
  let latest = d.snapshots
    .filter((x) => x.publication === r.id && !x.withdrawn)
    .sort((a, b) => b.revision - a.revision)
    .filter(
      (x, i, all) =>
        i ===
        all.findIndex(
          (y) =>
            x.window === y.window && x.flow === y.flow && x.source === y.source,
        ),
    );
  const pct = (a, b) =>
    a == null || !b ? "缺少有效分母或指标" : ((100 * a) / b).toFixed(1) + "%";
  return (
    <>
      {latest.map((x) => (
        <p key={x.id}>
          {x.window} · {x.flow} · {x.source} · 当前修订 {x.revision}　商品点击率{" "}
          {pct(x.values.clicks, x.values.exposure)}　点击成交率{" "}
          {pct(x.values.orders, x.values.clicks)}
        </p>
      ))}
      <p>
        {p.sku} · 原始选题　{t.title}
      </p>
      {d.snapshots.some((x) => x.publication === r.id && !x.withdrawn) && (
        <button
          onClick={() =>
            open(
              "下一轮对照选题",
              <Form
                fields={[
                  ["title", "新选题", t.title + " · 开场对照"],
                  [
                    "reason",
                    "待验证假设",
                    "仅将商品提前到第 1 秒，观察同账号、同窗口的商品点击率变化。",
                    "area",
                  ],
                ]}
                submit="保存对照选题"
                onSave={async (a) => {
                  if (
                    await act("topic", {
                      ...a,
                      sku: p.sku,
                      works: t.works,
                      parent: r.id,
                    })
                  )
                    go(3, 1);
                }}
              >
                单条表现只用于提出假设。请先核对观察窗和投流类型。
              </Form>,
            )
          }
        >
          创建对照选题
        </button>
      )}
    </>
  );
}
