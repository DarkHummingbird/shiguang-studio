import { scoped } from "./ui";
import { Composite, FreeEdit } from "./cut";
import "./cut.css";
import React, { useState } from "react";
import { useApp, Form, Line, Empty, file, money } from "./ui";
import { Output } from "./studio";
export const scalePages = { "4/3": Tracks, "4/4": Series, "5/4": Matrix };
export function Scale() {
  let { i, j } = useApp(),
    Page = scalePages[i + "/" + j];
  return <Page />;
}
function Tracks() {
  let { d, maker } = useApp(),
    sel = "track/" + d.id + "/" + d.user.id,
    [id, set] = useState(sessionStorage.getItem(sel) || "");
  let list = d.projects.filter((p) => p.format === "视频" && !p.file),
    p = list.find((p) => p.id === id) || list[0];
  if (!p) return <Empty>先在创作项目中创建视频分镜</Empty>;
  return (
    <>
      <label className="field">
        当前工程
        <select
          aria-label="当前工程"
          value={p.id}
          onChange={(e) => {
            sessionStorage.setItem(sel, e.target.value);
            set(e.target.value);
          }}
        >
          {list.map((p) => (
            <option value={p.id} key={p.id}>
              {p.title} · {p.variant} · V{p.v}
            </option>
          ))}
        </select>
      </label>
      <Desk
        key={p.id + p.rev}
        p={p}
        edit={maker && ["制作中", "已退回"].includes(p.status)}
      />
    </>
  );
}
function Desk({ p, edit }) {
  let { act, go, d, get, refresh, ops } = useApp(),
    [index, pick] = useState(0),
    [safe, show] = useState(true),
    [time, seek] = useState(0),
    [undo, back] = useState<any[]>([]),
    [redo, forward] = useState<any[]>([]),
    [mix, write] = useState<any>(
      p.tracks || {
        music: "",
        mix: 20,
        gain: 100,
        offset: 0,
        cover: 0,
        keys: p.parts.map((s) => ({
          id: s.id,
          start: 100,
          end: 100,
          trim: 0,
          fade: false,
        })),
      },
    );
  let s = p.parts[index],
    key = mix.keys[index],
    a = get("assets", s.asset),
    dur = p.parts.reduce((n, s) => n + s.ms, 0);
  const cache = ["timeline", d.id, d.user.id, p.id, p.rev].join("/");
  const [pending, remember] = useState(
    () => edit && !!sessionStorage.getItem(cache),
  );
  React.useEffect(() => {
    if (!edit || (!undo.length && !redo.length)) return;
    try {
      sessionStorage.setItem(cache, JSON.stringify(mix));
    } catch {
      alert("浏览器空间不足，请及时保存时间线");
    }
  }, [mix]);
  async function saveTracks() {
    let r = await act("timeline", { id: p.id, rev: p.rev, tracks: mix });
    if (r) sessionStorage.removeItem(cache);
    return r;
  }
  function set(next) {
    back([...undo.slice(-39), mix]);
    forward([]);
    write(next);
  }
  function change(k, v, local = false) {
    let m = structuredClone(mix);
    (local ? m.keys[index] : m)[k] = v;
    set(m);
  }
  function param(k, name, min, max, local = false) {
    let value = (local ? key : mix)[k];
    return (
      <label className="field">
        {name} · {value}
        <input
          disabled={!edit}
          type="range"
          name={k}
          value={value}
          min={min}
          max={max}
          onChange={(e) => change(k, +e.target.value, local)}
        />
      </label>
    );
  }
  return (
    <div className="sgdesk">
      <section>
        <div className="bar">
          <h3>素材预览</h3>
          <button aria-pressed={safe} onClick={() => show(!safe)}>
            安全区
          </button>
        </div>
        <Composite p={p} mix={mix} time={time} safe={safe} />
        <p>音画预演 · 合成后请核对成品</p>
        <Output p={p} />
      </section>
      <section>
        <div className="bar">
          <h3>时间线 · {dur / 1000} 秒</h3>
          {pending && !undo.length && !redo.length && (
            <button
              onClick={() => {
                set(JSON.parse(sessionStorage.getItem(cache)!));
                remember(false);
              }}
            >
              恢复时间线副本
            </button>
          )}
          {(undo.length > 0 || redo.length > 0) && (
            <small>尚未保存 · 本页签保留副本</small>
          )}
          <button onClick={() => go(4, 0, p.id)}>编辑分镜</button>
          <button onClick={refresh}>刷新成品</button>
        </div>
        {["画面", "字幕"].map((name, i) => (
          <div className="sgtrack" key={i}>
            {name}
            {p.parts.map((s, j) => (
              <button
                className={index === j ? "pri" : ""}
                key={s.id}
                onClick={() => {
                  pick(j);
                  seek(p.parts.slice(0, j).reduce((n, s) => n + s.ms, 0));
                }}
                style={{ flex: s.ms }}
              >
                {i ? s.text : s.kind + " " + s.ms / 1000 + "s"}
              </button>
            ))}
          </div>
        ))}
        <div className="sgtrack">
          配音
          <span
            style={{ marginLeft: (Math.max(0, mix.offset) / dur) * 100 + "%" }}
          >
            {get("assets", p.voice)?.name || "节奏示例"} · {mix.offset} ms
          </span>
        </div>
        <div className="sgtrack">
          配乐<span>{get("assets", mix.music)?.name || "无配乐"}</span>
        </div>
        <FreeEdit
          p={p}
          mix={mix}
          set={set}
          dur={dur}
          edit={edit}
          time={time}
          seek={seek}
        />
        {edit && (
          <div className="bar auditbar">
            <button
              disabled={!undo.length}
              onClick={() => {
                forward([...redo, mix]);
                write(undo.at(-1));
                back(undo.slice(0, -1));
              }}
            >
              撤销
            </button>
            <button
              disabled={!redo.length}
              onClick={() => {
                back([...undo, mix]);
                write(redo.at(-1));
                forward(redo.slice(0, -1));
              }}
            >
              重做
            </button>
            <button onClick={() => saveTracks()}>保存时间线</button>
          </div>
        )}
        <h3>镜头 {index + 1} · 缩放关键帧</h3>
        <div className="sgcols">
          {param("start", "起点 %", 100, 180, true)}
          {param("end", "终点 %", 100, 180, true)}
          {a?.type === "video" &&
            param(
              "trim",
              "视频入点 ms",
              0,
              Math.max(0, Math.floor(a.seconds * 1000) - 40),
              true,
            )}
          <label>
            <input
              type="checkbox"
              disabled={!edit}
              checked={key.fade}
              onChange={(e) => change("fade", e.target.checked, true)}
            />{" "}
            镜头淡入
          </label>
          {param("cover", "封面位置 ms", 0, dur - 40)}
          {param("offset", "配音偏移 ms", -5000, 5000)}
          {param("gain", "配音音量 %", 0, 200)}
          <label className="field">
            背景音乐
            <select
              disabled={!edit}
              value={mix.music}
              onChange={(e) => change("music", e.target.value)}
            >
              <option value="">无</option>
              {d.assets
                .filter((a) => a.type === "audio")
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          {param("mix", "音乐音量 %", 0, 200)}
        </div>
        {edit ? (
          <button
            className="pri"
            onClick={async () => {
              let r = await saveTracks();
              if (r) await act("render", { id: p.id, rev: r.rev });
            }}
          >
            保存并渲染
          </button>
        ) : (
          <p>版本锁定</p>
        )}
        {ops && p.release && (
          <a
            href={scoped("/api/output/" + p.output + "/manifest.json")}
            download="拾光工程.json"
          >
            {" "}
            导出工程 JSON
          </a>
        )}
      </section>
    </div>
  );
}
function Series() {
  let { d, ops, act, get, go } = useApp(),
    [ids, set] = useState<string[]>([]),
    [rows, report] = useState<any[]>([]);
  if (!ops || !d.projects.length) return <Empty>请由运营先建立一个项目</Empty>;
  return (
    <div className="sgdesk">
      <section>
        <h3>从现有选题批量建稿</h3>
        <Form
          fields={[
            [
              "id",
              "来源项目",
              "",
              d.projects.map((p) => ({
                id: p.id,
                name: p.platform + " · " + p.title + " · " + p.variant,
              })),
            ],
            [
              "owner",
              "任务负责人",
              "",
              d.members.filter((m) =>
                ["制作", "运营", "负责人"].includes(m.role),
              ),
            ],
            ["angles", "角度 · 每行一个", "通勤场景\n细节对比", "area"],
          ]}
          submit="生成独立变体"
          onSave={async (x) => {
            let r = await act("series", {
              ...x,
              accounts: d.accounts.filter((a) => x[a.id]).map((a) => a.id),
            });
            if (r) {
              set(r.ids);
              report([]);
            }
          }}
        >
          {d.accounts.map((a, i) => (
            <label className="field" key={a.id}>
              <span>
                <input name={a.id} type="checkbox" defaultChecked={!i} />{" "}
                {a.name}
              </span>
            </label>
          ))}
        </Form>
      </section>
      <section>
        <div className="bar">
          <h3>选版与连续制作</h3>
          <button
            className="pri"
            disabled={!ids.length}
            onClick={async () => {
              let r = await act("continueSeries", { ids });
              if (r) report(r.rows);
            }}
          >
            确认选版并合成 {ids.length} 项
          </button>
        </div>
        <p>逐项核对素材 · 本地合成免费，保留已有成品</p>
        {d.projects.map((p) => {
          let r = rows.find((x) => x.id === p.id),
            jobs = d.jobs.filter((j) => j.project === p.id);
          return (
            <Line
              key={p.id}
              title={
                <label>
                  <input
                    type="checkbox"
                    checked={ids.includes(p.id)}
                    onChange={(e) =>
                      set(
                        e.target.checked
                          ? [...ids, p.id]
                          : ids.filter((i) => i !== p.id),
                      )
                    }
                  />{" "}
                  {p.title}
                </label>
              }
              sub={
                get("accounts", p.account).name +
                " · " +
                get("members", p.owner).name +
                " · 已结算 " +
                money(jobs.reduce((n, j) => n + j.cost, 0)) +
                " · " +
                (r?.reason || get("jobs", r?.job)?.status || p.status)
              }
            >
              <button onClick={() => go(4, 0, p.id)}>检查</button>
            </Line>
          );
        })}
      </section>
    </div>
  );
}
function Matrix() {
  let { d, ops, act, open, admin, get } = useApp(),
    list = d.projects.filter((p) => p.release);
  if (!ops) return <Empty>仅账号运营可排期</Empty>;
  return (
    <>
      <section>
        <h3>跨账号排期</h3>
        <p>
          每账号勾选一个通过版，留空表示确认后立即模拟发布。时间为北京时间。
        </p>
        {!list.length ? (
          <Empty>暂无已通过成品</Empty>
        ) : (
          <Form
            fields={[
              [
                "owner",
                "批次负责人",
                "",
                d.members.filter((m) => ["负责人", "运营"].includes(m.role)),
              ],
            ]}
            submit="锁定批次"
            onSave={(x) =>
              act("matrix", {
                owner: x.owner,
                rows: list
                  .filter((p) => x[p.id])
                  .map((p) => ({
                    id: p.id,
                    release: p.release,
                    when: x["time" + p.id] || "立即",
                  })),
              })
            }
          >
            {list.map((p) => (
              <Line
                key={p.id}
                title={
                  <label>
                    <input name={p.id} type="checkbox" />{" "}
                    {get("accounts", p.account).name} · V{p.v}
                  </label>
                }
                sub={p.title}
              >
                <input
                  type="datetime-local"
                  name={"time" + p.id}
                  aria-label={p.title}
                />
              </Line>
            ))}
          </Form>
        )}
      </section>
      {[...d.matrices]
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((m) => (
          <section key={m.id}>
            <div className="bar">
              <h3>
                批次 {m.id.slice(0, 6)} · {get("members", m.owner).name}
              </h3>
              {!m.approved && admin ? (
                <button
                  className="pri"
                  onClick={() =>
                    act("approveMatrix", { id: m.id, digest: m.digest })
                  }
                >
                  批准本批模拟发布
                </button>
              ) : (
                <em>
                  {m.approved
                    ? "已由 " + m.approved.by + " 确认"
                    : "等待负责人批准"}
                </em>
              )}
            </div>
            {m.rows.map((r) => {
              let s = get("schedules", r.slot);
              return (
                <Line
                  key={r.id}
                  title={
                    get("accounts", r.account).name +
                    " · V" +
                    r.version +
                    " · " +
                    (s?.status || "受阻")
                  }
                  sub={[
                    get("projects", r.id).title,
                    r.when,
                    s?.reason || r.reason || s?.external,
                  ].join("　")}
                >
                  {admin &&
                    m.approved &&
                    (!s || ["失败", "已暂停", "已取消"].includes(s.status)) && (
                      <button
                        onClick={() =>
                          open(
                            "仅补发当前受阻项",
                            <Form
                              fields={[
                                [
                                  "when",
                                  "新时间 · 留空立即执行",
                                  "",
                                  "datetime-local",
                                  { required: false },
                                ],
                              ]}
                              submit="确认模拟补发"
                              onSave={(x) =>
                                act("repairSlot", {
                                  id: m.id,
                                  project: r.id,
                                  release: r.release,
                                  when: x.when || "立即",
                                })
                              }
                            >
                              <p>
                                {get("accounts", r.account).name} · V{r.version}{" "}
                                · {get("projects", r.id).title}
                              </p>
                            </Form>,
                          )
                        }
                      >
                        单独补发
                      </button>
                    )}
                </Line>
              );
            })}
          </section>
        ))}
    </>
  );
}
