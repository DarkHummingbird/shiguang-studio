import { Analysis } from "./assist";
import { Collection, Board, Thread, CutEditor } from "./ideas";
import React, { useState } from "react";
import { api, useApp, Pic, Form, Line, Empty, file } from "./ui";
import { Idea, Adopt } from "./main";
import { Link2, Clock3, MoreHorizontal, Bookmark } from "lucide-react";
export function rank(d, full = false) {
  let counts = new Map(),
    angles = new Set();
  return d.topics
    .filter((t) => !t.blocked && t.hasSource && t.status === "候选")
    .sort(
      (a, b) =>
        Number(!!b.pinned) - Number(!!a.pinned) ||
        b.score - a.score ||
        a.id.localeCompare(b.id),
    )
    .filter((t) => {
      if (full) return true;
      let n = counts.get(t.sku) || 0;
      counts.set(t.sku, n + 1);
      let angle = t.title.replace(/\s/g, "");
      if (angles.has(angle) || n >= 2) return false;
      angles.add(angle);
      return true;
    });
}
function skus(d) {
  return d.skus.map((s) => ({
    id: s.id,
    name: d.products.find((g) => g.id === s.product).name + " · " + s.name,
  }));
}
export function Evidence({ work: w, topic: t }: any) {
  let { d, u, get, act, ops, open, maker } = useApp();
  t ??= d.topics.find((x) => x.works.includes(w?.id));
  let s = get("skus", t?.sku),
    g = get("products", s?.product);
  let vids = d.assets.filter(
    (a) =>
      a.type === "video" &&
      !a.revoked &&
      !a.sku &&
      a.until >= d.today &&
      a.right !== "仅供参考",
  );
  return (
    <>
      {w?.img != null && <Pic i={w.img} c="hero" />}
      <h2>{t?.title || w?.title}</h2>
      <div className="note">{t?.reason || "提取标题问题，采用原创表达。"}</div>
      {t?.plan && (
        <>
          <h4>核对条件</h4>
          <p>
            {t.risk}　{t.counter}
          </p>
          <p>
            {t.plan.issues.join(" · ") || "资料齐全"} · {t.works.length} 条参考
            · 预计本地合成 ¥0
          </p>
        </>
      )}
      {w && (
        <>
          <Line title={w.author + " · " + w.platform} sub={w.time}>
            <button onClick={() => act("favourite", { id: w.id })}>
              <Bookmark />
              {w.fav?.includes(u.id) ? "取消收藏" : "收藏"}
            </button>
          </Line>
          <Line
            title={
              "24h 互动 " +
              (w.interactions24h ?? "—") +
              " · 同期中位数 " +
              (w.median24h ?? "—")
            }
            sub={w.history?.join(" / ")}
          >
            <span className="tag green">
              {w.ratio == null ? w.reason : w.ratio + " 倍"}
            </span>
          </Line>
          <p>
            来源 ·{" "}
            {d.sources
              .filter((x) => x.work === w.id)
              .map((x) => x.kind)
              .join(" / ")}
          </p>
          {w.original && <p>原作　{w.original}</p>}
          {w.provider && <p>服务商详情　{w.provider}</p>}
          <h3>参考拆解</h3>
          <p>
            标题切入点 · {w.title.split(/[，？]/)[0]}
            　仅借鉴结构，不沿用第三方素材。
          </p>
          {!w.analysis ? (
            <p>暂无授权片段，只分析文字。</p>
          ) : (
            <>
              <video controls src={file(w.analysis.id)} />
              <Analysis w={w} />
              {w.analysis.frames.map((f, i) => (
                <Line
                  key={i}
                  title={f.at + "s · 画面平均亮度 " + f.brightness}
                  sub={"结构建议 · " + ["提出问题", "展示证据", "总结提醒"][i]}
                >
                  <span className="ava" style={{ background: "#" + f.rgb }} />
                </Line>
              ))}
            </>
          )}
          {maker && (
            <button onClick={() => open("调整参考结构", <CutEditor w={w} />)}>
              编辑拆解
            </button>
          )}
          {w.cuts?.map((c, i) => (
            <Line
              key={i}
              title={(c.skip ? "已排除 · " : "") + c.kind}
              sub={c.note}
            />
          ))}
          {maker && !!vids.length && (
            <Form
              fields={[["asset", "授权视频", vids[0].id, vids]]}
              submit="提取时间码和画面色彩"
              onSave={(a) => act("analyse", { id: w.id, ...a })}
            />
          )}
        </>
      )}
      {s && (
        <>
          <Line
            title={g.name + " · " + s.name}
            sub={s.fact + " · " + s.proof + " · " + s.until}
          />
          <p>限制 · {g.limit}。示意图不能证明功效，若需对比请补同机位实拍。</p>
          <h3>
            排序分 {t.score} · 覆盖 {t.coverage}%
          </h3>
          {t.historyScore && (
            <p>
              同账号 {t.historyScore.account} · {t.historyScore.format} · 同款{" "}
              {t.historyScore.n} 条成熟自然流量作品的商品点击率达标比例
            </p>
          )}
          {t.scores.map((v, i) => (
            <Line
              key={i}
              title={
                ["商品匹配", "外部信号", "制作条件", "历史表现", "新鲜度"][i]
              }
              sub={
                v == null
                  ? "样本不足，已移除"
                  : v +
                    " 分 × " +
                    (t.weights || [30, 25, 20, 15, 10])[i] +
                    " / " +
                    t.coverage
              }
            />
          ))}
          <p>参考预算 · 每个候选 15 元（模拟）</p>
        </>
      )}
      {t && <Thread t={t} />}
      {ops && (
        <footer>
          {w && (
            <button onClick={() => open("原创改编", <Topic w={w} />)}>
              按结构改编
            </button>
          )}
          {t && !t.blocked && t.status !== "归档" && (
            <button
              className="pri"
              onClick={() => open("采用选题 · 创建任务", <Adopt t={t} />)}
            >
              采用并分派
            </button>
          )}
        </footer>
      )}
    </>
  );
}
export function Decisions({ t }: any) {
  let { open, act, d } = useApp();
  const tomorrow = new Date(Date.parse(d.today) + 86400000)
    .toISOString()
    .slice(0, 10);
  return (
    <>
      <button
        className="icon"
        aria-label="稍后判断"
        onClick={() =>
          open(
            "稍后判断",
            <Form
              fields={[
                ["resume", "提醒日期", tomorrow, "date", { min: tomorrow }],
              ]}
              submit="保存提醒"
              onSave={(a) => act("decision", { id: t.id, state: "稍后", ...a })}
            />,
          )
        }
      >
        <Clock3 />
      </button>
      <button
        className="icon"
        aria-label="更多操作"
        onClick={() =>
          open(
            "处理推荐",
            <>
              <Form
                fields={[["sku", "匹配商品", t.sku, skus(d)]]}
                submit="纠正推荐"
                onSave={(a) =>
                  act("decision", { id: t.id, state: "纠正", ...a })
                }
              />
              <input
                placeholder="跳过或补资料的原因（选填）"
                aria-label="处理原因"
                maxLength={200}
              />
              {["跳过", "待补资料"].map((state) => (
                <button
                  key={state}
                  onClick={async (e) => {
                    const memo = e.currentTarget
                      .closest("dialog")
                      ?.querySelector<HTMLInputElement>(
                        '[aria-label="处理原因"]',
                      )?.value;
                    if (await act("decision", { id: t.id, state, memo }))
                      open(
                        state === "跳过"
                          ? "已跳过，7 天后恢复"
                          : "已移入待补资料",
                        <>
                          <p>{t.title}</p>
                          <button
                            onClick={() =>
                              act("decision", { id: t.id, state: "候选" })
                            }
                          >
                            撤销本次处理
                          </button>
                        </>,
                      );
                  }}
                >
                  {state}
                </button>
              ))}
            </>,
          )
        }
      >
        <MoreHorizontal />
      </button>
    </>
  );
}
function Topic({ s, w }: any) {
  let { act, go, d } = useApp();
  return (
    <Form
      fields={[
        ["title", "选题标题", w?.title || "商品使用指南"],
        ["sku", "选择款式", s?.id || d.skus[0]?.id, skus(d)],
        [
          "reason",
          "原创角度与差异",
          w
            ? "借鉴提问结构，换用自有商品实拍。"
            : "演示商品使用方法，注明使用限制。",
          "area",
        ],
      ]}
      submit="保存选题"
      onSave={async (a) => {
        let r = await act("topic", { ...a, works: w ? [w.id] : [] });
        if (r) go(3, 1);
      }}
    />
  );
}
function Links() {
  let { act, go } = useApp(),
    [text, set] = useState(""),
    [rows, preview] = useState<any[]>([]);
  return (
    <>
      <p>
        每行一个抖音、小红书或蝉妈妈地址。短链使用本地标识，不访问外部网站。
      </p>
      <textarea
        value={text}
        onChange={(e) => {
          set(e.target.value);
          preview([]);
        }}
      />
      <button
        onClick={async () => {
          let r = await act("links", { text }, true);
          if (r) preview(r.items);
        }}
      >
        预览与去重
      </button>
      {!!rows.length && (
        <>
          <p>
            {["新增", "合并", "错误"]
              .map((s) => s + " " + rows.filter((x) => x.state === s).length)
              .join(" · ")}
          </p>
          {rows.map((r) => (
            <Line
              key={r.line}
              title={r.raw}
              sub={[r.type, r.state].join(" · ")}
            />
          ))}
          <footer>
            <button
              className="pri"
              onClick={async () => {
                if (await act("links", { text, save: true })) go(1, 0);
              }}
            >
              仅导入有效项
            </button>
          </footer>
        </>
      )}
    </>
  );
}
export function Extras({ account = false }: any) {
  let { ops, admin, open, act } = useApp();
  if (account)
    return admin ? (
      <button
        onClick={() =>
          open(
            "添加运营账号",
            <Form
              fields={[
                ["platform", "平台", "抖音", ["抖音", "小红书"]],
                ["name", "运营账号名称"],
              ]}
              submit="添加运营账号"
              onSave={(a) => act("account", a)}
            />,
          )
        }
      >
        添加运营账号
      </button>
    ) : null;
  return ops ? (
    <button className="plain" onClick={() => open("批量导入线索", <Links />)}>
      <Link2 />
      导入线索
    </button>
  ) : null;
}
export function Recheck({ p }: any) {
  let { d, ops, act } = useApp();
  return (
    <>
      {p.recheck && (
        <div className="note">
          {p.recheck}
          {ops && (
            <button onClick={() => act("recheck", { id: p.id, rev: p.rev })}>
              已复核
            </button>
          )}
        </div>
      )}
      {ops && p.status !== "已通过" && (
        <label>
          当前款式　
          <select
            value={p.sku}
            onChange={(e) =>
              act("respec", { id: p.id, rev: p.rev, sku: e.target.value })
            }
          >
            {d.skus
              .filter((s) => s.product === p.fact.product)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>
        </label>
      )}
    </>
  );
}
import { ProductTools } from "./operations";
import { Catalog } from "./catalog";
function Goods() {
  let { d, get, ops, open, act, go } = useApp();
  return (
    <>
      <div className="bar">
        <h3>商品与卖点</h3>
        {ops && (
          <button onClick={() => open("批量导入商品", <Catalog />)}>
            批量导入商品
          </button>
        )}
        {ops && (
          <button
            className="pri"
            onClick={() =>
              open(
                "添加商品",
                <Form
                  fields={[
                    ["name", "商品名"],
                    ["code", "店铺商品 ID"],
                    ["price", "价格（元）", 49, "number"],
                    ["spec", "规格", "标准装"],
                    ["fact", "已核实卖点"],
                    ["proof", "卖点依据"],
                    ["limit", "使用限制", "不承诺绝对效果"],
                    ["until", "证据有效期", "2028-12-31", "date"],
                  ]}
                  submit="添加商品"
                  onSave={(a) => act("product", a)}
                />,
              )
            }
          >
            添加商品
          </button>
        )}
      </div>
      <div className="grid">
        {d.products.map((g) => (
          <section key={g.id}>
            {g.img != null && <Pic i={g.img} c="hero" />}
            <h3>
              {g.name}　¥{g.price}
            </h3>
            <ProductTools g={g} />
            <p>
              {g.code} · {g.limit}
            </p>
            {d.skus
              .filter((s) => s.product === g.id)
              .map((s) => (
                <div key={s.id}>
                  <Line
                    title={[s.name, s.color, s.pack, s.barcode]
                      .filter(Boolean)
                      .join(" · ")}
                    sub={s.fact + " · " + (s.revoked ? "已撤销" : s.until)}
                  >
                    {s.image && <img width="46" src={file(s.image)} />}
                  </Line>
                  {ops && (
                    <div className="row">
                      <button
                        className="link"
                        onClick={() =>
                          open(
                            "卖点与原图",
                            <Form
                              fields={[
                                ["fact", "核实卖点", s.fact],
                                ["proof", "证据", s.proof],
                                ["until", "有效期", s.until, "date"],
                                ...(d.assets.some(
                                  (a) => a.sku === s.id && a.type === "image",
                                )
                                  ? [
                                      [
                                        "image",
                                        "原图",
                                        s.image,
                                        d.assets.filter(
                                          (a) =>
                                            a.sku === s.id &&
                                            a.type === "image",
                                        ),
                                      ],
                                    ]
                                  : []),
                                [
                                  "revoked",
                                  "撤销证据",
                                  "",
                                  "checkbox",
                                  {
                                    required: false,
                                    defaultChecked: s.revoked,
                                    value: "yes",
                                  },
                                ],
                              ]}
                              submit="更新证据"
                              onSave={(a) =>
                                act("evidence", { id: s.id, ...a })
                              }
                            />,
                          )
                        }
                      >
                        编辑证据
                      </button>
                      {s.image && !g.off && !s.revoked && (
                        <button
                          onClick={() =>
                            open(
                              "制作商品图",
                              <Form
                                fields={[
                                  [
                                    "template",
                                    "小红书 · 900 × 1200",
                                    "卖点卡",
                                    ["卖点卡", "价格卡"],
                                  ],
                                ]}
                                submit="生成待审图片"
                                onSave={async (x) => {
                                  if (
                                    await act("template", {
                                      ...x,
                                      skus: [s.id],
                                    })
                                  )
                                    go(4, 2);
                                }}
                              >
                                <p>
                                  {g.name} · {s.name}
                                </p>
                              </Form>,
                            )
                          }
                        >
                          制作商品图
                        </button>
                      )}
                      <button
                        disabled={g.off || s.revoked || s.until < d.today}
                        onClick={() => open("商品直创", <Topic s={s} />)}
                      >
                        直接创作
                      </button>
                    </div>
                  )}
                </div>
              ))}
          </section>
        ))}
      </div>
    </>
  );
}
function Assets() {
  let counts = new Map();
  let { d, open, maker, ops, act, refresh, close } = useApp(),
    [query, search] = useState("");
  for (let a of d.assets)
    if (a.sha && !a.archived) counts.set(a.sha, (counts.get(a.sha) || 0) + 1);
  return (
    <>
      <h3>文件与使用授权</h3>
      <input
        placeholder="文件名、分组、标签、SKU"
        value={query}
        onChange={(e) => search(e.target.value)}
      />
      {maker && (
        <button
          onClick={() =>
            open(
              "上传素材",
              <Form
                fields={[
                  [
                    "media",
                    "图片、视频或音频（可多选或拖入）",
                    "",
                    "file",
                    { multiple: true },
                  ],
                  ["prefix", "批量命名前缀", "", "text", { required: false }],
                  ["tags", "标签（逗号分隔）", "", "text", { required: false }],
                  ["group", "素材分组", "", "text", { required: false }],
                  [
                    "sku",
                    "关联 SKU",
                    "",
                    [{ id: "", name: "通用 / 参考视频" }, ...skus(d)],
                    { required: false },
                  ],
                  [
                    "right",
                    "使用权",
                    "自有",
                    ["自有", "已授权", "仅分析", "仅供参考"],
                  ],
                  ["platform", "使用平台", "全部", ["全部", "抖音", "小红书"]],
                  ["until", "有效期", "2028-12-31", "date"],
                ]}
                submit="上传素材"
                onSave={async ({ media, prefix, ...a }) => {
                  let failed: string[] = [],
                    files = [media].flat();
                  for (let [index, file] of files.entries())
                    try {
                      await api(
                        "upload?" +
                          new URLSearchParams({
                            ...a,
                            name: prefix
                              ? prefix + "-" + (index + 1) + "-" + file.name
                              : file.name,
                          }),
                        file,
                      );
                    } catch (e) {
                      failed.push(file.name + " · " + e.message);
                    }
                  await refresh();
                  close();
                  if (failed.length)
                    open(
                      "上传结果",
                      <>
                        <p>
                          成功 {files.length - failed.length}{" "}
                          项。仅需重新选择失败文件。
                        </p>
                        {failed.map((x, i) => (
                          <p key={i}>{x}</p>
                        ))}
                      </>,
                    );
                }}
              />,
            )
          }
        >
          上传素材
        </button>
      )}
      {d.assets
        .filter(
          (a) =>
            !a.archived &&
            [a.name, a.group, a.sku, ...(a.tags || [])]
              .join(" ")
              .includes(query),
        )
        .map((a) => (
          <Line
            key={a.id}
            title={a.name}
            sub={[
              counts.get(a.sha) > 1
                ? "相同文件 " + counts.get(a.sha) + " 份"
                : null,
              a.sku,
              a.platform,
              a.right,
              a.revoked ? "已撤权" : a.until,
              a.group,
              ...(a.tags || []),
              "引用 " +
                d.projects.filter(
                  (p) =>
                    p.file === a.id ||
                    p.tracks?.layers?.some((l) => l.asset === a.id) ||
                    p.tracks?.music === a.id ||
                    p.voice === a.id ||
                    p.parts.some((s) => s.asset === a.id),
                ).length,
            ]
              .filter(Boolean)
              .join(" · ")}
          >
            {!a.revoked && a.right !== "仅供参考" && a.until >= d.today && (
              <a href={file(a.id)} target="_blank">
                预览
              </a>
            )}
            {ops && (
              <button onClick={() => act("rights", { id: a.id })}>
                {a.revoked ? "恢复授权" : "撤权"}
              </button>
            )}
          </Line>
        ))}
    </>
  );
}
const compareId = new Intl.Collator("zh", { numeric: true });
export function Library() {
  let { d, i, j, u, open, ops, act, admin, go } = useApp(),
    all = i === 1 && location.hash.endsWith("//all"),
    ready = i === 3 && location.hash.endsWith("//ready"),
    key =
      "filters/" +
      d.id +
      "/" +
      u.id +
      "/" +
      i +
      "/" +
      j +
      (all || ready ? "/home" : ""),
    saved = all || ready ? {} : JSON.parse(sessionStorage.getItem(key) || "{}"),
    [q, set] = useState<string>(saved.q || ""),
    [page, move] = useState<number>(saved.page || 0),
    [sort, order] = useState<string>(saved.sort || "最新"),
    [board, showBoard] = useState(false),
    [ids, select] = useState<string[]>([]),
    [group, folder] = useState(""),
    [min, setMin] = useState(""),
    [days, period] = useState(0),
    [product, scope] = useState("");
  React.useEffect(() => {
    sessionStorage.setItem(key, JSON.stringify({ q, page, sort }));
  }, [q, page, sort]);
  let search = (
    <input
      placeholder="搜索作品、作者、分组"
      value={q}
      onChange={(e) => {
        set(e.target.value);
        move(0);
      }}
    />
  );
  let detail = (w) => open("作品详情", <Evidence work={w} />);
  if (i === 7) return <Goods />;
  if (i === 8)
    return (
      <section>
        <Assets />
      </section>
    );
  if (i === 9)
    return (
      <section>
        <h3>模拟同步 · 真实服务关闭</h3>
        {d.feeds.map((f) => (
          <Line
            key={f.id}
            title={f.name + " · 每 " + f.hours + " 小时"}
            sub={
              (f.initial
                ? "待首次运行"
                : "上次成功 " + new Date(f.last).toLocaleString()) +
              " · 新增 " +
              (f.count || 0) +
              " · 失败 " +
              f.fail +
              " 次 " +
              (f.paused ? "已暂停" : "")
            }
          >
            {admin &&
              (f.paused ? ["恢复补采"] : ["同步", "模拟失败", "暂停"]).map(
                (op) => (
                  <button
                    key={op}
                    onClick={() => act("feed", { id: f.id, op })}
                  >
                    {op}
                  </button>
                ),
              )}
          </Line>
        ))}
        <p>仅同步本地样本，真实平台未连接。</p>
      </section>
    );
  if (i === 3) {
    const topics = (j ? [...d.topics].reverse() : rank(d, ready)).filter((t) =>
      t.title.includes(q.trim()),
    );
    return (
      <section>
        {ready && (
          <div className="bar">
            待判断选题 · {topics.length} 条
            <button onClick={() => go(3)}>返回精选推荐</button>
          </div>
        )}
        {!topics.length && !board && (
          <Empty>
            {q ? (
              <>
                没有匹配的选题 <button onClick={() => set("")}>重置筛选</button>
              </>
            ) : (
              "暂无选题"
            )}
          </Empty>
        )}
        <div className="head">
          {search}
          {ops && (
            <button className="pri" onClick={() => open("自建选题", <Topic />)}>
              新建选题
            </button>
          )}
        </div>
        {j === 1 && (
          <div className="seg">
            <button
              className={!board ? "on" : ""}
              onClick={() => showBoard(false)}
            >
              列表
            </button>
            <button
              className={board ? "on" : ""}
              onClick={() => showBoard(true)}
            >
              看板
            </button>
          </div>
        )}
        {board ? (
          <Board list={d.topics.filter((t) => t.title.includes(q))} />
        ) : (
          topics.map((t) => (
            <div key={t.id}>
              <Line
                title={t.blocked ? "需补资料" : t.status}
                sub={
                  t.hypothesis
                    ? "对照发布 #" + t.parent + " · " + t.hypothesis
                    : [t.resume && t.resume + " 恢复", t.by, t.memo]
                        .filter(Boolean)
                        .join(" · ")
                }
              >
                {ops && ["跳过", "稍后", "待补资料"].includes(t.status) && (
                  <button
                    onClick={() => act("decision", { id: t.id, state: "候选" })}
                  >
                    恢复
                  </button>
                )}
              </Line>
              <Idea t={t} />
            </div>
          ))
        )}
      </section>
    );
  }
  if (i === 2 && !j)
    return (
      <section>
        {search}
        {[...d.watch]
          .sort((a, b) => Number(!!b.priority) - Number(!!a.priority))
          .filter((a) => (a.name + a.group + a.id).includes(q))
          .map((a) => (
            <Line
              key={a.id}
              title={a.name}
              sub={a.platform + " · " + a.group + (a.priority ? " · 重点" : "")}
            >
              {ops && (
                <>
                  <button
                    onClick={() =>
                      open(
                        "关注分组",
                        <Form
                          fields={[
                            ["group", "分组", a.group],
                            [
                              "priority",
                              "展示顺序",
                              a.priority ? "重点" : "普通",
                              ["重点", "普通"],
                            ],
                          ]}
                          submit="保存分组"
                          onSave={(b) =>
                            act("updateAccount", {
                              id: a.id,
                              group: b.group,
                              priority: b.priority === "重点",
                            })
                          }
                        />,
                      )
                    }
                  >
                    分组
                  </button>
                  <button
                    onClick={() =>
                      act("follow", { id: a.id, on: !a.on, group: a.group })
                    }
                  >
                    {a.on ? "取消关注" : "关注"}
                  </button>
                </>
              )}
            </Line>
          ))}
      </section>
    );
  let fav = i === 1 && j === 2,
    folders = [
      ...new Set<string>(
        d.works.flatMap((w) => w.folders?.map((f) => f.name) || []),
      ),
    ];
  let works = d.works
    .filter(
      (w) =>
        (w.title + w.author + w.id).includes(q) &&
        (!min || w.interactions24h >= +min) &&
        (!product || w.product === product) &&
        (!days ||
          Date.parse(w.time) >= Date.parse(d.today) - days * 86400000) &&
        (i === 2
          ? d.watch.some(
              (a) => a.on && a.name === w.author && a.platform === w.platform,
            )
          : j === 2
            ? group
              ? w.folders?.some((f) => f.name === group)
              : w.fav?.includes(u.id)
            : all || w.platform === ["抖音", "小红书"][j]),
    )
    .sort((a, b) =>
      sort === "最新"
        ? Date.parse(b.time) - Date.parse(a.time) ||
          compareId.compare(a.id, b.id)
        : (b[sort] ?? -1) - (a[sort] ?? -1),
    );
  return (
    <>
      {all && (
        <div className="bar">
          全部平台 · {works.length} 条
          <button onClick={() => go(1)}>按平台查看</button>
        </div>
      )}
      <div className="auditbar">
        {search}
        <select
          aria-label="商品筛选"
          value={product}
          onChange={(e) => {
            scope(e.target.value);
            move(0);
          }}
        >
          <option value="">全部商品</option>
          {d.products.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </select>
        <select
          aria-label="发布时间"
          value={days}
          onChange={(e) => {
            period(+e.target.value);
            move(0);
          }}
        >
          <option value={0}>全部时间</option>
          {[1, 7, 30].map((n) => (
            <option key={n} value={n}>
              近 {n} 天
            </option>
          ))}
        </select>
        <input
          style={{ width: 120 }}
          placeholder="最低互动量"
          type="number"
          min={0}
          value={min}
          onChange={(e) => {
            setMin(e.target.value);
            move(0);
          }}
        />
        {fav && (
          <select
            aria-label="收藏集合"
            value={group}
            onChange={(e) => {
              folder(e.target.value);
              move(0);
            }}
          >
            <option value="">我的全部收藏</option>
            {folders.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        )}
        <select
          aria-label="排序"
          value={sort}
          onChange={(e) => {
            order(e.target.value);
            move(0);
          }}
        >
          <option>最新</option>
          <option value="ratio">同期倍数</option>
          <option value="interactions24h">互动量</option>
        </select>
        <button disabled={!page} onClick={() => move(page - 1)}>
          上一页
        </button>
        {page + 1} / {Math.ceil(works.length / 12) || 1}
        <button
          disabled={(page + 1) * 12 >= works.length}
          onClick={() => move(page + 1)}
        >
          下一页
        </button>
      </div>
      {fav && ops && <Collection ids={ids} set={select} />}
      <div className="grid">
        {works.slice(page * 12, page * 12 + 12).map((w) => (
          <section key={w.id}>
            {fav && ops && (
              <label className="pagecheck">
                <input
                  type="checkbox"
                  checked={ids.includes(w.id)}
                  onChange={(e) =>
                    select(
                      e.target.checked
                        ? [...ids, w.id]
                        : ids.filter((x) => x !== w.id),
                    )
                  }
                />{" "}
                选择参考
              </label>
            )}
            {w.img != null && (
              <div className="cover" onClick={() => detail(w)}>
                <Pic i={w.img} c="hero" />
                <span className="tag ink">{w.platform}</span>
              </div>
            )}
            <h3>{w.title}</h3>
            <p>
              {w.author} · {w.time.slice(0, 10)}
            </p>
            <Line
              title={"互动 " + (w.interactions24h ?? "—")}
              sub={w.ratio == null ? w.reason : w.ratio + " 倍"}
            >
              <button className="link" onClick={() => detail(w)}>
                查看详情
              </button>
              <button
                aria-label="收藏"
                className={w.fav?.includes(u.id) ? "sel" : ""}
                onClick={() => act("favourite", { id: w.id })}
              >
                <Bookmark />
              </button>
            </Line>
          </section>
        ))}
      </div>
      {(!works.length || page * 12 >= works.length) && (
        <Empty>
          没有匹配内容{" "}
          <button
            onClick={() => {
              move(0);
              set("");
              folder("");
              setMin("");
              period(0);
              scope("");
            }}
          >
            重置筛选
          </button>
        </Empty>
      )}
    </>
  );
}
