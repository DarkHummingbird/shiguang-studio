import {
  Routine,
  useTime,
  useExposure,
  FlowStart,
  FlowStatus,
  Outcomes,
  visible,
} from "./daily";
import {
  useUpdates,
  canReview,
  ReviewInfo,
  SubmitReview,
  Approval,
  Inbox,
} from "./teamwork";
import { MissionEntry, MissionDesk, ReviewReport } from "./mission";
import { Assistant } from "./assist";
import "./scale.css";
import { BrandName, BrandActions, TaskStyle } from "./workspace";
import { scoped } from "./ui";
import "./audit.css";
import { Members, ProjectTools, Summary } from "./operations";
import { Guide, Spark } from "./ideas";
import { Discuss, Follow } from "./discussion";
import { FinalPage, finalPages } from "./finish";
import { OrgPage, orgPages } from "./org";
import { Scale, scalePages } from "./scale";
import { Growth, pages, Brief, Variants } from "./growth";
import { channelPages, Channel, ScheduleButton } from "./channel";
import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  PanelsTopLeft,
  Flame,
  ScanEye,
  Lightbulb,
  Clapperboard,
  Send,
  ChartNoAxesCombined,
  Package,
  Images,
  Settings2,
  Search,
  Plus,
  Bell,
  ChevronRight,
  ArrowRight,
  Menu,
  Sparkles,
} from "lucide-react";
import {
  api,
  preview,
  Context,
  Drawer,
  Form,
  Line,
  Empty,
  useApp,
  Pic,
  file,
  money,
} from "./ui";
import { Ask, Services, Pilot, ModelPanel } from "./services";
import { Recheck, Evidence, Decisions, Library, rank, Extras } from "./intel";
import { Editor, Output, Costs, ImportTools } from "./studio";
import "./extra.css";
const routes: any[] = [
  ["运营工作台", PanelsTopLeft, "今日简报 我的待办 消息中心"],
  ["热点中心", Flame, "热门视频 热门笔记 我的收藏 行业趋势 行业订阅"],
  ["竞品中心", ScanEye, "发现账号 关注动态 账号画像 多账号对比 查询与监控"],
  ["内容策划", Lightbulb, "推荐选题 选题库 内容日历 脚本库 周产能"],
  [
    "创作中心",
    Clapperboard,
    "创作项目 生成队列 批量套版 多轨剪辑 批量变体 成品归档 返工记录",
  ],
  ["审核与发布", Send, "审核队列 发布记录 发布日历 移动审片 账号矩阵"],
  [
    "运营分析",
    ChartNoAxesCombined,
    "效果总览 制作成本 自动回收 对照实验 成本分摊 推荐策略",
  ],
  ["商品中心", Package, "商品档案 店铺映射 品牌协作 关联内容"],
  ["素材中心", Images, "素材库 相似检索 生命周期 图片 视频 音频 参考资料"],
  [
    "系统设置",
    Settings2,
    "团队与账号 审计日志 数据接入 模型与试点 品牌成员管理 平台授权 自动化规则 组织治理 运行检查",
  ],
];
const enabled = routes.map((_, i) => i);
const loginKey = location.hash.startsWith("#login/")
  ? location.hash.slice(7)
  : null;
if (loginKey) history.replaceState(null, "", location.pathname);
function App() {
  const [dirty, markDirty] = useState(false);
  const [d, set] = useState<any>(),
    [err, msg] = useState(""),
    [dialog, show] = useState<any>(),
    [route, setRoute] = useState(location.hash),
    [nav, toggle] = useState(false);
  let [m, t, id] = route.slice(1).split("/"),
    i = enabled.includes(+m) ? +m : 0,
    j = +t || 0,
    tabs = routes[i][2].split(" ");
  function close() {
    show(null);
  }
  function go(a, b = 0, id = "") {
    if (
      dirty &&
      !confirm("尚有未保存的修改。离开后可从当前标签页恢复副本，确定离开？")
    )
      return;
    markDirty(false);
    close();
    toggle(false);
    location.hash = [a, b, id].join("/");
  }
  React.useLayoutEffect(() => {
    if (!d) return;
    history.scrollRestoration = "manual";
    const key = ["scroll", d.id, d.user.id, route || "#0/0/"].join("/");
    const save = () => sessionStorage.setItem(key, String(scrollY));
    window.scrollTo(0, Number(sessionStorage.getItem(key)) || 0);
    window.addEventListener("scroll", save, { passive: true });
    return () => window.removeEventListener("scroll", save);
  }, [d?.id, d?.user.id, route]);
  function warn(e) {
    msg(e.message || String(e));
    if (e.status === 401) set(null);
  }
  const epoch = React.useRef(0),
    foreground = React.useRef(0);
  async function refresh(active?: any) {
    // 后台同步可因切页而取消，不能让它使刚保存后的前台请求失效。
    const background = typeof active === "function";
    if (background && foreground.current) return;
    if (!background) foreground.current++;
    const serial = ++epoch.current;
    const valid = () =>
      serial === epoch.current && (typeof active !== "function" || active());
    try {
      const next = await api("state");
      if (!valid()) return;
      sessionStorage.setItem("sg-brand", next.id);
      set(next);
      return next;
    } catch (e) {
      if (!valid()) return;
      if (e.status === 403 && sessionStorage.getItem("sg-brand")) {
        sessionStorage.removeItem("sg-brand");
        history.replaceState(null, "", location.pathname);
        location.reload();
        return;
      }
      if (e.status === 401) set(null);
      else warn(e);
    } finally {
      if (!background) foreground.current--;
    }
  }
  async function act(action, data = {}, silent = false) {
    try {
      let r = await api("command", { ...data, action });
      if (!silent) {
        await refresh();
        close();
        msg("已保存");
      }
      return r;
    } catch (e) {
      warn(e);
      return null;
    }
  }
  function open(title, body) {
    msg("");
    show({ title, body });
  }
  useEffect(() => {
    if (loginKey) api("login", { key: loginKey }).then(refresh).catch(warn);
    else refresh();
    window.onhashchange = () => {
      setRoute(location.hash);
      close();
    };
    window.onunhandledrejection = (e) => warn(e.reason);
  }, []);
  useEffect(() => {
    let a = setTimeout(() => msg(""), 4200);
    return () => clearTimeout(a);
  }, [err]);
  const u = d?.user,
    admin = u?.role === "负责人",
    ops = admin || u?.role === "运营",
    maker = ops || u?.role === "制作",
    reviewer = admin || u?.role === "审核人";
  let get = (k, id) => d[k].find((x) => x.id === id);
  let waiting = useUpdates({ d, dirty, dialog, i, j, id, refresh, warn });
  useTime(i, j, d, ops);
  const search = () => open("全局搜索", <Finder />);
  useEffect(() => {
    window.onkeydown = (e) => {
      if (d && (e.ctrlKey || e.metaKey) && e.key === "k") {
        e.preventDefault();
        search();
      }
    };
  }, [d]);
  const ctx = {
    dirty,
    markDirty,
    d,
    u,
    admin,
    ops,
    maker,
    reviewer,
    get,
    open,
    go,
    act,
    refresh,
    warn,
    msg,
    close,
    i,
    j,
    id,
  };
  const logo = (
    <div className="logo">
      <span className="logoMark">
        <i />
        <i />
        <i />
      </span>
      拾光 <small>STUDIO</small>
    </div>
  );
  return (
    <Context.Provider value={ctx}>
      {!d ? (
        d === null ? (
          <section className={preview ? "login onlineLogin" : "login"}>
            {logo}
            <h2>进入内容运营工作台</h2>
            {preview ? (
              <>
                <p>选择身份继续体验。仅使用示例资料，修改只保存在此浏览器。</p>
                {preview.people().map((m) => (
                  <button
                    key={m.key}
                    onClick={async () => {
                      await api("login", { key: m.key });
                      await refresh();
                    }}
                  >
                    {m.label}
                  </button>
                ))}
                <p>
                  <button className="link" onClick={preview.reset}>
                    恢复初始数据
                  </button>
                </p>
              </>
            ) : (
              <p>本地样例空间 · 请使用对应成员的登录码</p>
            )}
            {!preview && (
              <Form
                fields={[["key", "登录码", "", "password"]]}
                submit="进入拾光"
                onSave={async (a) => {
                  await api("login", a);
                  await refresh();
                }}
              />
            )}
          </section>
        ) : (
          <Empty>正在加载团队数据…</Empty>
        )
      ) : (
        <>
          <aside className={nav ? "expand" : ""}>
            {logo}
            <BrandName />
            {routes.map(
              ([n, I], k) =>
                enabled.includes(k) && (
                  <React.Fragment key={k}>
                    {[1, 3, 7].includes(k) && (
                      <div className="navTitle">
                        {{ 1: "内容情报", 3: "策划与生产", 7: "资源与配置" }[k]}
                      </div>
                    )}
                    <button
                      aria-label={n}
                      className={"nav " + (k === i ? "active" : "")}
                      onClick={() => go(k)}
                    >
                      <I />
                      {n}
                      {k === 5 &&
                        d.projects.some((x) => x.status === "待审核") && (
                          <small>
                            {
                              d.projects.filter((x) => x.status === "待审核")
                                .length
                            }
                          </small>
                        )}
                    </button>
                  </React.Fragment>
                ),
            )}
            <div className="me">
              <span className="ava a2">{u.name[0]}</span>
              <div className="grow">
                {u.name}
                <p>{u.role}</p>
              </div>
              <button
                className="link"
                onClick={async () => {
                  if (
                    dirty &&
                    !confirm("退出后未保存内容将保留在当前标签页，继续吗？")
                  )
                    return;
                  epoch.current++;
                  await api("logout", {});
                  toggle(false);
                  epoch.current++;
                  markDirty(false);
                  set(null);
                  history.replaceState(null, "", location.pathname);
                  setRoute("");
                }}
              >
                切换身份
              </button>
            </div>
          </aside>
          <main>
            <header>
              <div className="row">
                <button
                  className="icon"
                  aria-label="菜单"
                  onClick={() => toggle(!nav)}
                >
                  <Menu />
                  <strong className="mobileName">拾光</strong>
                </button>
                <b>{routes[i][0]}</b>
                <ChevronRight />
                {id ? "项目详情" : tabs[j]}
              </div>
              <div className="row">
                <button className="quick" onClick={search}>
                  <Search />
                  搜索内容、商品…<kbd>⌘ K</kbd>
                </button>
                <button
                  className="link guide"
                  onClick={() => open("体验指引", <Guide routes={routes} />)}
                >
                  体验指引
                </button>
                <Ask />
                <Extras />
                <button
                  className="icon notice-icon"
                  aria-label="消息"
                  onClick={() => go(0, 2)}
                >
                  <Bell />
                  {d.alerts.some((a) => !a.readers?.includes(u.id)) && (
                    <i className="unread" />
                  )}
                </button>
                {ops && (
                  <button
                    className="pri"
                    onClick={() =>
                      open(
                        "新建",
                        <>
                          <Line title="新建选题" sub="从创作角度和目标商品开始">
                            <button onClick={() => go(3, 1)}>选题库</button>
                          </Line>
                          <Line title="商品直创" sub="从已核实的 SKU 进入制作">
                            <button onClick={() => go(7)}>选择商品</button>
                          </Line>
                          <Line title="素材入库">
                            <button onClick={() => go(8)}>管理素材</button>
                          </Line>
                        </>,
                      )
                    }
                  >
                    <Plus />
                    新建
                  </button>
                )}
              </div>
            </header>
            {i === 0 && j === 0 && !id && !nav && !route.includes("//") && (
              <nav className="compactModules" aria-label="工作台快捷入口">
                {routes.map(([name, Icon], index) => (
                  <button
                    key={index}
                    aria-current={index === 0 ? "page" : undefined}
                    onClick={() => go(index)}
                  >
                    <Icon size={17} />
                    {name}
                  </button>
                ))}
              </nav>
            )}
            <article key={route}>
              {waiting && (
                <div className="teamHint">
                  团队有新进展，请先保存当前内容。
                  <button disabled={dirty} onClick={() => refresh()}>
                    同步进度
                  </button>
                </div>
              )}
              <div className="bar">
                <div>
                  <h1>{!i && !j ? "你好，" + u.name : routes[i][0]}</h1>
                  <p>
                    {d.today}　·　{d.name}　{" "}
                    <em>
                      {preview
                        ? "在线体验 · 请使用示例资料"
                        : "模拟数据 · 本地运行"}
                    </em>
                  </p>
                </div>
                {!i && (
                  <div className="seg">
                    {tabs.map((n, k) => (
                      <button
                        key={k}
                        className={j === k ? "on" : ""}
                        onClick={() => go(0, k)}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {!!i && (
                <div className="tabs">
                  {tabs.map(
                    (n, k) =>
                      (n !== "审计日志" || admin) && (
                        <button
                          key={k}
                          className={j === k ? "active" : ""}
                          onClick={() => go(i, k)}
                        >
                          {n}
                        </button>
                      ),
                  )}
                </div>
              )}
              {!id && finalPages[i + "/" + j] ? (
                <FinalPage />
              ) : !id && orgPages[i + "/" + j] ? (
                <OrgPage />
              ) : !id && scalePages[i + "/" + j] ? (
                <Scale />
              ) : !id && channelPages[i + "/" + j] ? (
                <Channel />
              ) : !id && pages[i + "/" + j] ? (
                <Growth />
              ) : !id && i === 9 && j === 3 ? (
                <Pilot />
              ) : !id && i === 9 && j === 2 ? (
                <>
                  <Services />
                  <Library />
                </>
              ) : id ? (
                <Project p={get("projects", id)} />
              ) : i === 0 && !j ? (
                route.startsWith("#0/0//agents/") ? (
                  <MissionDesk />
                ) : (
                  <Home />
                )
              ) : i === 0 && j === 2 ? (
                <Inbox />
              ) : (i === 4 && j === 1) || (i === 6 && j === 1) ? (
                <Costs />
              ) : (i === 5 && j) || i === 6 ? (
                <Records />
              ) : i === 0 || i === 4 || i === 5 ? (
                <Projects />
              ) : i === 9 && j < 2 ? (
                <Settings />
              ) : (
                <Library />
              )}
            </article>
          </main>
          {dialog && (
            <Drawer
              key={dialog.title}
              err={err}
              dialog={dialog}
              close={close}
            />
          )}
        </>
      )}
      {err && !dialog && (
        <div role="status" className="toast">
          {err}
        </div>
      )}
    </Context.Provider>
  );
}
function Finder() {
  let { d, go, open } = useApp(),
    [q, set] = useState("");
  return (
    <>
      <input
        value={q}
        onChange={(e) => set(e.target.value)}
        aria-label="全局搜索"
        placeholder="搜索项目、商品、作品、账号、选题、成品"
      />
      {["projects", "products", "works", "watch", "topics", "releases"].map(
        (k, i) =>
          d[k]
            .map((x) =>
              i === 5
                ? {
                    ...x,
                    draft: d.versions.find((v) => v.id === x.version)?.draft,
                  }
                : x,
            )
            .filter((x) =>
              (x.title || x.name || x.draft?.title || "").includes(q),
            )
            .slice(0, 10)
            .map((x) => (
              <Line
                key={x.id}
                title={
                  x.title || x.name || x.draft?.title + " · V" + x.draft?.v
                }
                sub={["项目", "商品", "作品", "账号", "选题", "成品"][i]}
              >
                <button
                  onClick={() =>
                    i === 5
                      ? open("成品详情", <Output p={x.draft} />)
                      : i === 4
                        ? open(
                            "选题详情",
                            <Evidence
                              topic={x}
                              work={d.works.find((w) => w.id === x.works[0])}
                            />,
                          )
                        : i === 2
                          ? open("作品详情", <Evidence work={x} />)
                          : go([4, 7, 1, 2][i], 0, i ? "" : x.id)
                  }
                >
                  打开
                </button>
              </Line>
            )),
      )}
    </>
  );
}
function Todo() {
  const { d, go, ops } = useApp();
  if (!ops) return null;
  return (
    <>
      {d.todos?.map((t) => (
        <Line key={t.record || t.project} title={t.title} sub={t.sub}>
          <button
            onClick={() =>
              t.record
                ? go(5, 1, "/" + t.record)
                : t.slot
                  ? go(5, 2, "/" + t.slot)
                  : go(4, 0, t.project)
            }
          >
            {t.record ? "查看记录" : t.slot ? "查看排期" : "查看"}
          </button>
        </Line>
      ))}
    </>
  );
}
function Settings() {
  let { d, j, admin, go } = useApp();
  if (j === 1)
    return (
      <section>
        {!d.events?.length && (
          <Empty>{admin ? "暂无审计记录" : "仅负责人可查看审计记录"}</Empty>
        )}
        {d.events?.map((x) => (
          <Line
            key={x.seq}
            title={x.actor + " · " + x.action}
            sub={x.object + " · " + new Date(x.at).toLocaleString()}
          />
        ))}
      </section>
    );
  return (
    <>
      <section className="brandSettings">
        <div className="head">
          <div>
            <small>当前品牌</small>
            <h2>{d.name}</h2>
          </div>
          <div className="row">
            <BrandActions />
          </div>
        </div>
        <div className="head">
          <h3>
            {admin ? "运营账号" : "我能访问的运营账号"} · {d.accounts.length}
          </h3>
          <Extras account />
        </div>
        <p>
          {admin
            ? "同一品牌可以管理多个抖音和小红书账号，商品和素材可共用。"
            : "这里只显示你有权访问的账号，具体操作取决于你的团队角色。"}
        </p>
        {d.accounts.map((a) => (
          <Line key={a.id} title={a.name} sub={a.expired ? "授权已过期" : ""} />
        ))}
        {!d.accounts.length && (
          <Empty>
            {admin
              ? "还没有运营账号，添加后就能为它安排内容。"
              : "暂无可访问的运营账号，请联系团队负责人。"}
          </Empty>
        )}
      </section>
      <section>
        <div className="head">
          <h3>团队成员</h3>
          <div className="row">
            {d.user.workspace === d.id && <Members />}
            {admin && <button onClick={() => go(9, 4)}>管理账号权限</button>}
          </div>
        </div>
        {d.members
          .filter((m) => !m.disabled || d.id === d.user.workspace)
          .map((m) => (
            <Line
              key={m.id}
              title={m.name}
              sub={m.disabled ? "已停用" : m.role}
            >
              {m.id === d.user.id && <span className="tag green">我</span>}
            </Line>
          ))}
      </section>
    </>
  );
}
function Home() {
  let { d, go, open } = useApp(),
    a = rank(d),
    [filter, set] = useState("全部"),
    alerts = d.alerts.filter((x) => x.work),
    pending = d.projects.filter((x) => !x.closed && x.status !== "已通过");
  return (
    <div className="dash">
      <MissionEntry />
      <Brief />
      <Routine />
      {d.feeds.some((f) => !f.initial && (f.paused || f.fail > 0)) && (
        <section>
          <h3>同步需处理</h3>
          {d.feeds
            .filter((f) => !f.initial && (f.paused || f.fail > 0))
            .map((f) => (
              <Line
                key={f.id}
                title={f.name}
                sub={
                  "上次成功 " +
                  new Date(f.last).toLocaleString() +
                  " · " +
                  (f.problem || "失败 " + f.fail + " 次")
                }
              >
                <button onClick={() => go(9, 2)}>检查来源</button>
              </Line>
            ))}
        </section>
      )}
      <div className="metrics">
        {[
          ["监测内容", d.works.length, "来源合并后", 1],
          ["竞品异动", alerts.length, "关注账号", 2],
          [
            "待判断选题",
            d.topics.filter(
              (t) => !t.blocked && t.hasSource && t.status === "候选",
            ).length,
            "查看推荐依据",
            3,
          ],
          ["制作任务", pending.length, "查看项目进度", 4],
        ].map(([n, v, s, k], i) => (
          <button
            className="metric"
            key={n}
            onClick={() =>
              go(
                k === 2 ? 0 : k,
                k === 2 ? 2 : 0,
                "/" + ["all", "alerts", "ready", "pending"][i],
              )
            }
          >
            <span>
              {n}
              <ChevronRight />
            </span>
            <strong>{v}</strong>
            <small>{s}</small>
            <Spark i={i} />
          </button>
        ))}
      </div>
      <div className="split">
        <section>
          <div className="head">
            <div className="row">
              <span className="ai">
                <Sparkles />
              </span>
              今天值得做的选题
            </div>
            <button className="link" onClick={() => go(3)}>
              全部选题
              <ArrowRight />
            </button>
          </div>
          <div className="digest">
            {d.works.length
              ? "优先核对商品卖点和实拍条件。点击查看依据，对照同期互动后再决定是否制作。"
              : "从商品中心录入第一个 SKU，或导入一条线索。"}
          </div>
          <div className="seg">
            {["全部", "抖音", "小红书"].map((n) => (
              <button
                key={n}
                className={filter === n ? "on" : ""}
                onClick={() => set(n)}
              >
                {n}
              </button>
            ))}
          </div>
          {a
            .filter(
              (t) =>
                filter === "全部" ||
                d.works.find((w) => w.id === t.works[0])?.platform === filter,
            )
            .slice(0, 3)
            .map((t) => (
              <Idea key={t.id} t={t} />
            ))}
          {!a.some(
            (t) =>
              filter === "全部" ||
              d.works.find((w) => w.id === t.works[0])?.platform === filter,
          ) && (
            <Empty>
              暂无符合条件的推荐{" "}
              <button onClick={() => go(3, 1)}>查看选题库</button>
            </Empty>
          )}
        </section>
        <div>
          <section>
            <div className="head">
              今日待办
              <button className="link" onClick={() => go(0, 1)}>
                全部
              </button>
            </div>
            <Projects mini />
            <Todo />
            {!pending.length && !d.todos?.length && (
              <p>暂无待制作或审核的任务</p>
            )}
          </section>
          <section>
            <h3>竞品动态</h3>
            {alerts.slice(0, 3).map((x) => (
              <Line key={x.id} title={x.text}>
                <button
                  className="link"
                  onClick={() =>
                    open(
                      "作品详情",
                      <Evidence work={d.works.find((w) => w.id === x.work)} />,
                    )
                  }
                >
                  查看
                </button>
              </Line>
            ))}
            {!alerts.length && <p>暂无异常提醒</p>}
          </section>
          <section>
            <h3>团队模拟预算</h3>
            <p>上限 {money(d.settings.limit)} · 人民币</p>
          </section>
        </div>
      </div>
    </div>
  );
}
export function Idea({ t }: any) {
  let { get, open, ops, d } = useApp(),
    w = get("works", t.works[0]),
    s = get("skus", t.sku),
    g = get("products", s?.product);
  let ref = useExposure(t);
  let detail = () => {
    if (ops) visible(t.id);
    open("作品详情 · 推荐依据", <Evidence work={w} topic={t} />);
  };
  return (
    <div className="idea" ref={ref}>
      <button className="photoBtn" onClick={detail}>
        {t.auto &&
        s?.image &&
        get("assets", s.image)?.until >= d.today &&
        !get("assets", s.image)?.archived &&
        get("assets", s.image)?.right !== "仅供参考" &&
        !get("assets", s.image)?.revoked ? (
          <img className="portrait" alt={g?.name} src={file(s.image)} />
        ) : (
          <Pic i={w?.img ?? g?.img} c="portrait" />
        )}
        <span>{w?.platform || "自主选题"}</span>
      </button>
      <div className="grow">
        <div className="row">
          <span className={"tag " + (w?.platform === "抖音" ? "ink" : "red")}>
            {w?.platform || "自建"}
          </span>
          <span className="tag soft">{g?.name || "待匹配"}</span>
          {w?.ratio && <em>↑ {w.ratio}× 同期互动</em>}
        </div>
        <h3 onClick={detail}>
          {t.pinned ? "置顶 · " : ""}
          {t.title}
        </h3>
        <p>{t.reason}</p>
        {t.plan && (
          <small>
            {t.plan.issues.join(" · ") || "原图已齐 · 可本地制作"}　约{" "}
            {t.plan.minutes} 分钟
          </small>
        )}
        <small>
          {s?.id?.length > 20 ? s.name : s?.id}　·　{w?.author || t.status}
        </small>
        <div className="bar">
          <button className="link" onClick={detail}>
            <ScanEye />
            查看依据
          </button>
          {ops && t.status !== "归档" && (
            <div className="row">
              <FlowStart t={t} />
              {t.status !== "已采用" && <Decisions t={t} />}
              <button
                className="pri"
                onClick={() => open("采用选题 · 创建任务", <Adopt t={t} />)}
              >
                采用建稿
                <ArrowRight />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export function Adopt({ t }: any) {
  let { d, act, go, open, get, msg } = useApp();
  const targets = d.accounts.filter(
    (a) => !t.loop || t.control.account === a.id,
  );
  const [chosen, setChosen] = useState<string[]>(
    targets.slice(0, 1).map((a) => a.id),
  );
  const makers = d.members.filter(
    (m) =>
      !m.disabled &&
      ["制作", "负责人", "运营"].includes(m.role) &&
      targets.every(
        (a) => !chosen.includes(a.id) || a.available?.includes(m.id),
      ),
  );
  const prior = d.projects.filter((p) => p.topic === t.id && !p.closed);
  return (
    <Form
      fields={[
        ["title", "选题", t.title],
        [
          "owner",
          "制作负责人",
          makers.find((m) => m.role === "制作")?.id || makers[0]?.id,
          makers,
        ],
        ["due", "截止日期", d.today, "date"],
        ["goal", "主指标", "商品点击率"],
        goalField(d),
        [
          "threshold",
          "达标阈值（按所选单位，比率填百分数）",
          "",
          "number",
          { min: 0, step: 0.01, required: false },
        ],
        [
          "mode",
          "创作模式 · 小红书默认图文",
          "继承",
          [
            { id: "继承", name: "按偏好与平台建稿" },
            "商品演示",
            "参考改编",
            "达人体验",
            "剧情带货",
            "双人广告",
            "视频笔记",
          ],
        ],
        [
          "script",
          "复用结构 · 同款同平台",
          "",
          [
            { id: "", name: "不复用" },
            ...d.scripts
              .filter((s) => s.sku === t.sku)
              .map((s) => ({ id: s.id, name: s.platform + " · " + s.title })),
          ],
          { required: false },
        ],
        ["budget", "每份预算（元）", 90, "number", { min: 0 }],
        ["variant", "变体标识", "首稿"],
      ]}
      submit="确认并建稿"
      onSave={async (a) => {
        let accounts = d.accounts.filter((x) => a[x.id]).map((x) => x.id);
        let r = await act("adopt", {
          ...a,
          mode: a.mode === "继承" ? undefined : a.mode,
          accounts,
          topic: t.id,
          budget: Math.round(+a.budget * 100),
        });
        if (r) {
          const existing = prior.filter((p) => r.ids.includes(p.id));
          if (r.ids.length)
            go(
              4,
              0,
              r.ids.length === 1 && existing.length ? existing[0].id : "",
            );
          if (existing.length || r.errors.length)
            msg(
              [
                existing.length
                  ? "已定位 " + existing.length + " 个已有项目，未重复创建"
                  : "",
                ...r.errors,
              ]
                .filter(Boolean)
                .join(" · "),
            );
        }
      }}
    >
      <p>
        {t.sku} · {get("skus", t.sku)?.fact}
      </p>
      {prior.length > 0 && (
        <>
          <p>相同账号、形式与变体将沿用已有项目。新建请修改变体标识。</p>
          {prior.map((p) => (
            <button type="button" key={p.id} onClick={() => go(4, 0, p.id)}>
              {get("accounts", p.account)?.name} · {p.format} · {p.variant} ·{" "}
              {get("members", p.owner)?.name} · 打开
            </button>
          ))}
        </>
      )}
      {!makers.length && (
        <p>没有同时获得所选账号权限的负责人，请分开建稿或调整授权。</p>
      )}
      {targets.map((a, k) => (
        <label className="row" key={a.id}>
          <input
            type="checkbox"
            name={a.id}
            defaultChecked={!k}
            onChange={(e) =>
              setChosen(
                e.target.checked
                  ? [...chosen, a.id]
                  : chosen.filter((id) => id !== a.id),
              )
            }
          />
          {a.name}
        </label>
      ))}
    </Form>
  );
}
function Projects({ mini = false }) {
  let { d, i, get, go, u, reviewer } = useApp(),
    [q, set] = useState(""),
    [filters, filter] = useState<Record<string, string>>({}),
    [age, wait] = useState(""),
    [order, sort] = useState(i === 5 ? "待审优先" : "截止日期"),
    [count, more] = useState(50);
  let queue = i === 5,
    personal = i === 0,
    pending = i === 4 && location.hash.endsWith("//pending");
  function submitted(p) {
    return get("versions", p.version)?.at;
  }
  function hours(p) {
    return Math.floor((Date.now() - Date.parse(submitted(p))) / 3600000);
  }
  let all = d.projects.filter((p) => {
    if (queue) return !!p.version;
    if (!personal) return !pending || (!p.closed && p.status !== "已通过");
    if (p.closed || p.status === "已通过") return false;
    if (p.issues?.some((x) => !x.solution && x.to === u.id)) return true;
    if (p.status === "待审核")
      return (
        canReview(p, u) &&
        (!d.settings.dual || get("versions", p.version)?.by !== u.id)
      );
    return (
      p.owner === u.id ||
      p.planner === u.id ||
      p.collaborators?.includes(u.id) ||
      u.role === "负责人"
    );
  });
  let myReview = (p) =>
    p.status === "待审核" &&
    (!reviewer ||
      (canReview(p, u) &&
        (!d.settings.dual || get("versions", p.version)?.by !== u.id)));
  let matches = all
    .filter((p) => {
      if (age && (!myReview(p) || hours(p) < Number(age))) return false;
      return (
        Object.entries(filters).every(([k, v]) => !v || p[k] === v) &&
        [
          p.title,
          p.status,
          p.sku,
          get("skus", p.sku)?.name,
          get("products", p.fact.product)?.name,
          get("accounts", p.account)?.name,
          get("members", p.owner)?.name,
          get("members", p.reviewer)?.name,
          p.platform,
          p.due,
        ]
          .join(" ")
          .toLowerCase()
          .includes(q.trim().toLowerCase())
      );
    })
    .sort((a, b) => {
      if (order === "待审优先") {
        let diff = Number(myReview(b)) - Number(myReview(a));
        if (diff) return diff;
        if (myReview(a)) return submitted(a).localeCompare(submitted(b));
      }
      return a.due.localeCompare(b.due);
    });
  let rows = matches.slice(0, mini ? 3 : count).map((p) => {
    let age = hours(p),
      status = p.status;
    let latest = d.jobs
      .filter((x) => x.project === p.id && x.kind === "合成")
      .sort((a, b) => b.at.localeCompare(a.at))[0];
    if (p.status === "制作中") {
      if (p.output || p.file) status = "待送审";
      else if (
        latest &&
        ["执行中", "排队", "待核对", "失败"].includes(latest.status)
      )
        status = latest.status;
      else if (p.recheck || p.flow?.reason || p.parts.some((x) => !x.asset))
        status = "需补资料";
    }
    return (
      <Line
        key={p.id}
        title={p.title}
        sub={[
          p.platform,
          "V" + p.v,
          get("accounts", p.account)?.name.replace(p.platform + " · ", ""),
          get("members", p.owner)?.name,
          p.due +
            (p.due < d.today && !p.closed && p.status !== "已通过"
              ? " 已逾期"
              : " 截止"),
          p.status === "待审核" &&
            (get("members", p.reviewer)?.name || "公共队列") +
              " · " +
              (age > 0 ? "等待 " + age + " 小时" : "不足 1 小时"),
          p.status === "已退回" && p.comment,
        ]
          .filter(Boolean)
          .join(" · ")}
      >
        <span className="tag">{status}</span>
        <button className="link" onClick={() => go(queue ? 5 : 4, 0, p.id)}>
          打开
        </button>
      </Line>
    );
  });
  if (mini) return <>{rows}</>;
  const filtered = q || age || Object.values(filters).some(Boolean);
  const reset = () => {
    filter({});
    set("");
    wait("");
    more(50);
  };
  return (
    <section>
      {pending && <button onClick={() => go(4)}>查看全部项目</button>}
      <div className="bar">
        <h3>
          {queue
            ? "审核队列"
            : personal
              ? "分派与审核"
              : pending
                ? "进行中的制作任务"
                : "创作项目"}{" "}
          · {matches.length}
        </h3>
        {filtered && <button onClick={reset}>重置筛选</button>}
      </div>
      <input
        placeholder="搜索项目、负责人或日期"
        value={q}
        onChange={(e) => set(e.target.value)}
      />
      <div className="queueFilter">
        {[
          ["platform", "平台"],
          ["account", "账号"],
          ["sku", "SKU"],
          ["owner", "负责人"],
          ["status", "项目状态"],
          ["due", "截止日期"],
          ...(queue ? [["reviewer", "审核人"]] : []),
        ].map(([k, label]) => (
          <select
            aria-label={label}
            key={k}
            value={filters[k] || ""}
            onChange={(e) => filter({ ...filters, [k]: e.target.value })}
          >
            <option value="">全部{label}</option>
            {Array.from(
              new Set<string>(all.map((p) => p[k]).filter(Boolean)),
            ).map((x) => (
              <option key={x} value={x}>
                {["owner", "reviewer"].includes(k)
                  ? get("members", x)?.name
                  : k === "account"
                    ? get("accounts", x)?.name
                    : k === "sku"
                      ? get("products", get("skus", x)?.product)?.name +
                        " · " +
                        get("skus", x)?.name
                      : x}
              </option>
            ))}
          </select>
        ))}
        {queue && (
          <>
            <select
              aria-label="待审时长"
              value={age}
              onChange={(e) => wait(e.target.value)}
            >
              <option value="">全部时长</option>
              <option value="0">待我处理</option>
              {[2, 12, 24, 48].map((h) => (
                <option key={h} value={h}>
                  待审满 {h} 小时
                </option>
              ))}
            </select>
            <select
              aria-label="排序方式"
              value={order}
              onChange={(e) => sort(e.target.value)}
            >
              <option>待审优先</option>
              <option>截止日期</option>
            </select>
          </>
        )}
      </div>
      {rows.length ? (
        rows
      ) : (
        <Empty>
          {filtered
            ? "没有匹配的任务，请重置筛选"
            : queue
              ? "暂无送审记录"
              : personal
                ? "当前没有分派或审核待办"
                : pending
                  ? "暂无进行中的任务"
                  : "暂无项目，请从简报采用选题"}
        </Empty>
      )}
      {matches.length > count && (
        <button onClick={() => more(count + 50)}>再看 50 条</button>
      )}
      {personal && !filtered && <Todo />}
    </section>
  );
}
function Project({ p }: any) {
  const {
    get,
    d,
    act,
    open,
    ops,
    reviewer,
    maker,
    refresh,
    warn,
    go,
    dirty,
    msg,
  } = useApp();
  useEffect(() => {
    if (!p)
      api(
        "state?project=" +
          encodeURIComponent(location.hash.split("/").at(-1) || ""),
      ).catch(warn);
  }, [p?.id]);
  if (!p) return <Empty>项目不存在或无权访问</Empty>;
  let t = get("topics", p.topic),
    edit = maker && ["制作中", "已退回"].includes(p.status),
    run = (action, b = {}) => act(action, { id: p.id, rev: p.rev, ...b });
  return (
    <>
      <section>
        <div className="head">
          <h2>{p.title}</h2>
          {ops && edit && <ProjectTools p={p} />}
          <span className="tag">
            V{p.v} · {p.status}
          </span>
        </div>
        <p>
          {get("accounts", p.account).name}　·　{get("members", p.owner).name}
          　·　{p.due} 截止　·　预算 {money(p.budget)}
        </p>
        {p.kpi && (
          <p>
            主指标 · {p.kpi.name} v{p.kpi.version}　{p.kpi.window} ·{" "}
            {p.kpi.flow}　
            {p.threshold != null
              ? p.kpi.direction + " " + p.threshold / 100
              : "未设目标值"}
          </p>
        )}
        <FlowStatus p={p} />
        <TaskStyle p={p} />
        <Line
          title={p.sku + "　" + p.fact.name + " · " + p.fact.fact}
          sub={p.fact.proof}
        >
          <button
            onClick={() =>
              open(
                "原始选题",
                <Evidence topic={t} work={get("works", t.works[0])} />,
              )
            }
          >
            查看来源
          </button>
        </Line>
        {p.notes?.map((x) => (
          <div className="note" key={x.v}>
            V{x.v}　{x.by} · {x.note}
          </div>
        ))}
        {p.status !== "待审核" && p.response && <p>返工回复 · {p.response}</p>}
        {edit && p.format === "视频" && (
          <label className="field">
            上传已有成片（MP4，替代分镜合成）
            <input
              type="file"
              accept="video/mp4"
              onChange={async (e) => {
                let f = e.target.files?.[0];
                if (f) {
                  let a = await api(
                    "upload?name=" + encodeURIComponent(f.name),
                    f,
                  );
                  await run("attach", { asset: a.id });
                }
              }}
            />
          </label>
        )}
        <ReviewReport p={p} />
        <ReviewInfo p={p} />
        <ScheduleButton p={p} />
        <Variants p={p} />
        <Recheck p={p} />
        <Output p={p} />
        {!edit && <p>{p.body}</p>}
        <div className="row">
          {edit && !dirty && (p.file || p.output) && (
            <button
              className="pri"
              onClick={() => open("送审确认", <SubmitReview p={p} run={run} />)}
            >
              送审
            </button>
          )}
          {p.status === "待审核" && reviewer && canReview(p, d.user) && (
            <>
              <button
                onClick={() =>
                  open(
                    "批注退回",
                    <Form
                      fields={[
                        ["note", "镜头、时间点或页码及修改要求", "", "area"],
                      ]}
                      submit="确认退回"
                      onSave={(a) => run("reject", a)}
                    />,
                  )
                }
              >
                批注退回
              </button>
              <Approval p={p} />
            </>
          )}
          {ops && p.status === "已通过" && (
            <button
              className="pri"
              onClick={() =>
                open(
                  "人工登记 · 不对外发帖",
                  <Form
                    fields={[
                      ["external", "平台作品 ID 或链接"],
                      ["promotion", "活动类型", "常规", ["常规", "促销"]],
                      [
                        "time",
                        "实际发布时间（北京时间）",
                        new Date(Date.now() + 28800000)
                          .toISOString()
                          .slice(0, 16),
                        "datetime-local",
                      ],
                    ]}
                    submit="保存记录"
                    onSave={async (a) => {
                      let r = await run("publish", {
                        ...a,
                        release: p.release,
                      });
                      if (r) {
                        go(5, 1, "/" + r.id);
                        if (r.duplicate)
                          msg("该作品已登记，已定位至记录 #" + r.id);
                      }
                    }}
                  >
                    {get("accounts", p.account).name} · V{p.v}
                  </Form>,
                )
              }
            >
              登记发布
            </button>
          )}
        </div>
      </section>
      {!!p.collaborators?.length && (
        <p>
          协作者 ·{" "}
          {p.collaborators.map((id) => get("members", id)?.name).join("、")}
        </p>
      )}
      <Discuss p={p} />
      {edit && !p.file && <Assistant p={p} />}
      {edit && <ModelPanel p={p} />}
      {edit && <Editor p={p} />}
      <section>
        <h3>送审版本</h3>
        {d.versions
          .filter((v) => v.project === p.id)
          .map((v) => (
            <Line
              key={v.id}
              title={"V" + v.number + " · " + v.draft.title}
              sub={[
                v.draft.body,
                v.checks &&
                  "已核对 " +
                    v.checks.items.length +
                    " 项 · " +
                    get("members", v.checks.actor)?.name,
                v.verdict,
                v.draft.reviewMemo,
              ]
                .filter(Boolean)
                .join(" · ")}
            >
              <button
                onClick={() =>
                  open(
                    "版本 V" + v.number,
                    <>
                      <Output p={v.draft} />
                      {v.draft.parts.map((s) => (
                        <p key={s.id}>{s.text}</p>
                      ))}
                      <small>{v.digest}</small>
                    </>,
                  )
                }
              >
                查看版本
              </button>
            </Line>
          ))}
      </section>
    </>
  );
}
import { Attribution, goalField } from "./attribution";
function Records() {
  let { d, get, open, act, go, ops, i } = useApp();
  const target = i === 5 && location.hash.split("/")[3],
    [query, search] = useState(""),
    [account, choose] = useState(""),
    [due, windowFilter] = useState("");
  const tasks = new Map<string, any>(
    d.todos?.filter((t) => t.record).map((t) => [t.record, t]),
  );
  let rows = d.publications.filter(
    (r) =>
      (!target || target === r.id) &&
      (!account || r.account === account) &&
      (!due || tasks.get(r.id)?.missing.some((m) => m.window === due)) &&
      [
        r.id,
        r.external,
        get("versions", get("releases", r.release).version).draft.title,
      ]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );

  return (
    <section>
      {i === 6 && <Summary />}
      {i === 6 && ops && <Attribution />}
      {i === 6 && <Outcomes />}
      <div className="head">
        发布与回收 · 累计窗口分别查看
        {ops && <a href={scoped("/api/report")}>导出报表</a>}
      </div>
      <ImportTools />
      {!d.publications.length && <Empty>请从审核通过的项目登记发布</Empty>}
      {target ? (
        <button onClick={() => go(5, 1)}>查看全部记录</button>
      ) : (
        <div className="row">
          <input
            placeholder="搜索编号、作品或标题"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
          <select
            aria-label="发布账号"
            value={account}
            onChange={(e) => choose(e.target.value)}
          >
            <option value="">全部账号</option>
            {d.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </select>
          {ops && (
            <select
              aria-label="回填待办"
              value={due}
              onChange={(e) => windowFilter(e.target.value)}
            >
              <option value="">全部窗口</option>
              {["2h", "24h", "7d"].map((w) => (
                <option key={w} value={w}>
                  待回填 {w}
                </option>
              ))}
            </select>
          )}
          {(query || account || due) && (
            <button
              onClick={() => {
                search("");
                choose("");
                windowFilter("");
              }}
            >
              重置筛选
            </button>
          )}
        </div>
      )}
      {!!d.publications.length && !rows.length && (
        <Empty>没有匹配的发布记录</Empty>
      )}
      {rows.map((r) => {
        let task = tasks.get(r.id),
          next =
            task?.missing.find((m) => m.window === due) || task?.missing[0];
        let p = get("projects", r.project),
          v = get("versions", get("releases", r.release).version);
        return (
          <section key={r.id}>
            <Follow r={r} p={p} />
            {task && <p>{task.sub}</p>}
            <Line
              title={"#" + r.id + "　" + v.draft.title}
              sub={
                get("accounts", r.account).name +
                " · " +
                r.external +
                " · " +
                new Date(
                  r.time.length === 16 ? r.time + "+08:00" : r.time,
                ).toLocaleString("zh-CN", {
                  timeZone: "Asia/Shanghai",
                  hour12: false,
                }) +
                " 北京时间 · V" +
                v.number
              }
            >
              <button onClick={() => go(4, 0, p.id)}>追溯项目</button>
              <button
                onClick={() =>
                  open(
                    "发布锁定版本 V" + v.number,
                    <>
                      <h3>{v.draft.title}</h3>
                      <p>
                        {v.draft.sku} · {v.draft.fact.fact}
                      </p>
                      <p>{v.draft.body}</p>
                      <Output p={v.draft} />
                      {v.draft.parts.map((s, k) => (
                        <Line
                          key={s.id}
                          title={k + 1 + " · " + s.kind}
                          sub={s.text}
                        />
                      ))}
                    </>,
                  )
                }
              >
                锁定版本
              </button>
              {ops && (
                <button
                  className="pri"
                  onClick={() =>
                    open(
                      "效果回填 #" + r.id,
                      <Form
                        fields={[
                          [
                            "window",
                            "窗口",
                            next?.window || "24h",
                            ["24h", "7d", "2h"],
                          ],
                          [
                            "flow",
                            "流量",
                            next?.flow || "自然",
                            ["自然", "投流", "混合"],
                          ],
                          ...(d.settings.fields || []).map((f) => [
                            f.id,
                            f.name + "（" + f.unit + "）",
                            "",
                            "number",
                            { min: 0, required: false },
                          ]),
                          ...[
                            "views",
                            "likes",
                            "clicks",
                            "orders",
                            "exposure",
                            "retained",
                            "completed",
                            "saves",
                            "comments",
                            "shares",
                            "praise",
                            "refunds",
                            "revenue",
                            "adCost",
                          ].map((k, i) => [
                            k,
                            [
                              "播放或阅读",
                              "互动合计",
                              "商品点击",
                              "订单",
                              "商品曝光",
                              "3 秒留存人数",
                              "完播人数",
                              "收藏",
                              "评论",
                              "分享",
                              "点赞",
                              "退款单数",
                              "成交额（分）",
                              "投放费用（分）",
                            ][i],
                            "",
                            "number",
                            { min: 0, required: false },
                          ]),
                        ]}
                        submit="保存快照"
                        onSave={(a) => act("metric", { ...a, id: r.id })}
                      />,
                    )
                  }
                >
                  回填
                </button>
              )}
            </Line>
            {d.snapshots
              .filter((x) => x.publication === r.id && !x.withdrawn)
              .map((x) => (
                <Line
                  key={x.id}
                  title={
                    x.window +
                    " · " +
                    x.flow +
                    " · " +
                    x.source +
                    " · 修订 " +
                    x.revision
                  }
                  sub={["浏览", "互动", "点击", "订单"]
                    .map(
                      (s, i) =>
                        s +
                        " " +
                        (x.values[["views", "likes", "clicks", "orders"][i]] ??
                          "—"),
                    )
                    .join("　")}
                />
              ))}
            <ImportTools record={r} />
          </section>
        );
      })}
    </section>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
