import React, { useState, useEffect } from "react";
import { api, useApp, Line, Form, Empty, file } from "./ui";
import "./teamwork.css";
export function useUpdates({ d, dirty, dialog, refresh, warn, i, j, id }) {
  const [waiting, setWaiting] = useState(false);
  useEffect(() => {
    setWaiting(false);
  }, [d?.stamp, d?.id]);
  useEffect(() => {
    if (!d || ![0, 4, 5, 6, 9].includes(i)) return;
    let gone = false,
      busy = false;
    async function check() {
      if (gone || busy || document.hidden) return;
      busy = true;
      try {
        let x = await api("changes");
        if (gone) return;
        if (x.actor !== d.user.id) {
          location.reload();
          return;
        }
        if (x.stamp !== d.stamp) {
          if (
            dirty ||
            dialog ||
            (i === 4 && j === 3) ||
            document.querySelector(
              "form:focus-within,textarea:focus,input:focus,select:focus",
            ) ||
            Array.from(
              document.querySelectorAll<HTMLMediaElement>("video,audio"),
            ).some((v: HTMLMediaElement) => !v.paused)
          )
            setWaiting(true);
          else await refresh(() => !gone);
        }
      } catch (e) {
        if (!gone && (e.status === 401 || e.status === 403))
          await refresh(() => !gone);
      } finally {
        busy = false;
      }
    }
    let t = setInterval(check, 3500);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    if (!dirty && !dialog) check();
    return () => {
      gone = true;
      clearInterval(t);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [d?.stamp, d?.id, dirty, dialog, i, j, id]);
  return waiting;
}
export function available(d, p, roles) {
  let a = d.accounts.find((a) => a.id === p.account);
  return d.members.filter(
    (m) =>
      roles.includes(m.role) && !m.disabled && a?.available?.includes(m.id),
  );
}
export function Collaborators({ p }) {
  let { d } = useApp();
  return (
    <fieldset className="collaborators">
      <legend>协作者（可选）</legend>
      {available(d, p, ["制作", "运营", "负责人"]).map((m) => (
        <label key={m.id}>
          <input
            name="collaborators"
            type="checkbox"
            value={m.id}
            defaultChecked={p.collaborators?.includes(m.id)}
          />
          {m.name}
        </label>
      ))}
      <p>
        协作者可编辑、合成和送审。主责人自动参与，移除制作成员后会收回本项目访问权。
      </p>
    </fieldset>
  );
}
export function SubmitReview({ p, run }) {
  let { d, u } = useApp();
  let members = available(d, p, ["审核人", "负责人"]).filter(
    (m) => !d.settings.dual || m.id !== u.id,
  );
  if (!members.length)
    return (
      <Empty>
        双人复核需要另一位有本账号权限的审核人。请负责人先分配账号权限。
      </Empty>
    );
  return (
    <Form
      fields={[
        [
          "reviewer",
          "指定审核人",
          members.some((m) => m.id === p.reviewer) ? p.reviewer : "",
          [{ id: "", name: "进入公共审核队列" }, ...members],
          { required: false },
        ],
        [
          "reviewMemo",
          "核对说明（可选）",
          "",
          "area",
          {
            required: false,
            maxLength: 300,
            placeholder: "如需重点核对某一镜头，请写明位置和依据。",
          },
        ],
        ...(p.comment ? [["response", "返工说明"]] : []),
      ]}
      submit="锁定并送审"
      onSave={(a) => run("submit", a)}
    >
      <p>
        {p.platform} · V{p.v} ·{" "}
        {d.accounts.find((a) => a.id === p.account)?.name}
      </p>
      <p>
        我已核对商品事实、素材授权和最终内容。
        {d.settings.dual ? "双人复核，提交人不能批准。" : ""}
      </p>
    </Form>
  );
}
export function canReview(p, u) {
  return (
    (!p.reviewer || p.reviewer === u.id) &&
    ["审核人", "负责人"].includes(u.role)
  );
}
const checks = [
  "商品与规格",
  "卖点与证明",
  "素材授权",
  "音画或图文",
  "引导与平台",
  "发布账号",
];
export function Approval({ p, mobile = false }) {
  let { d, u, act, get, open } = useApp(),
    v = get("versions", p.version);
  let todo = p.issues?.filter((x) => !x.solution).length || 0;
  if (!canReview(p, u)) return null;
  let disabled = todo > 0 || (d.settings.dual && u.id === v?.by);
  let submit = (items: string[] = []) =>
    act("approve", { id: p.id, rev: p.rev, checks: items });
  return (
    <>
      {disabled && (
        <span className="note">
          {todo ? todo + " 条批注待回应" : "双人复核，请另一位审核人批准"}
        </span>
      )}
      <button
        className="pri"
        disabled={disabled}
        onClick={() =>
          p.reviewer
            ? open(
                "逐项核对 · V" + p.v,
                <Form
                  fields={[]}
                  submit="确认核准本版"
                  onSave={(a) =>
                    submit(checks.filter((_, i) => a["check" + i]))
                  }
                >
                  <p>
                    {p.title} · {get("accounts", p.account)?.name}
                  </p>
                  <p>
                    {p.fact.fact} · {p.fact.proof}
                  </p>
                  {checks.map((k, i) => (
                    <label className="confirmItem" key={k}>
                      <input name={"check" + i} required type="checkbox" />
                      {k}
                    </label>
                  ))}
                  <p>核准后锁定本版成品。需要另行确认模拟发布。</p>
                </Form>,
              )
            : submit()
        }
      >
        {mobile ? "通过此版" : "审核通过"}
      </button>
    </>
  );
}
export function ReviewInfo({ p }) {
  let { d, admin, get, act, open } = useApp();
  let v = get("versions", p.version),
    reviewer = get("members", p.reviewer);
  let reviewers = available(d, p, ["审核人", "负责人"]).filter(
    (m) => m.id !== p.reviewer && (!d.settings.dual || m.id !== v?.by),
  );
  if (p.status !== "待审核") return null;
  let asset = get("assets", p.fact.image);
  return (
    <div className="reviewInfo">
      {asset &&
        !asset.revoked &&
        !asset.archived &&
        asset.right !== "仅供参考" &&
        asset.until >= d.today && (
          <a href={file(asset.id)} target="_blank" rel="noreferrer">
            <img src={file(asset.id)} alt="商品原图" />
          </a>
        )}
      <div className="grow">
        <b>{reviewer ? "指定审核 · " + reviewer.name : "公共审核队列"}</b>
        <p>
          {get("members", v?.by)?.name} 送审 ·{" "}
          {new Date(v.at).toLocaleString("zh-CN", {
            timeZone: "Asia/Shanghai",
          })}{" "}
          · {get("accounts", p.account)?.name}
        </p>
        <p>
          {get("products", p.fact.product)?.name} · {p.fact.name} ·{" "}
          {p.fact.fact} · {p.fact.proof}
        </p>
        {p.reviewMemo && <p>核对说明 · {p.reviewMemo}</p>}
        {p.response && <p>返工回复 · {p.response}</p>}
      </div>
      {admin && !!reviewers.length && (
        <button
          onClick={() =>
            open(
              "改派审核人",
              <Form
                fields={[
                  ["reviewer", "改派给", reviewers[0].id, reviewers],
                  ["reason", "改派原因"],
                ]}
                submit="确认改派"
                onSave={(a) =>
                  act("reassignReview", { ...a, id: p.id, rev: p.rev })
                }
              />,
            )
          }
        >
          改派审核
        </button>
      )}
    </div>
  );
}
export function Inbox() {
  let { d, u, go, act, open } = useApp(),
    [mode, change] = useState(
      location.hash.endsWith("//alerts") ? "竞品动态" : "全部",
    );
  let unread = (a) => !a.readers?.includes(u.id);
  let rows = d.alerts.filter(
    (a) =>
      mode === "全部" ||
      (mode === "未读" && unread(a)) ||
      (mode === "项目协作" && a.project) ||
      (mode === "竞品动态" && a.work) ||
      (mode === "运营提醒" && !a.work && !a.project),
  );
  async function follow(a) {
    if (unread(a)) await act("viewAlert", { id: a.id });
    if (a.project) go(4, 0, a.project);
    else if (a.brief) go(0);
    else if (a.work) {
      let { Evidence } = await import("./intel");
      open(
        "作品详情",
        <Evidence work={d.works.find((w) => w.id === a.work)} />,
      );
    }
  }
  return (
    <section>
      <div className="bar">
        <h3>消息中心 · {d.alerts.filter(unread).length} 条未读</h3>
        <button
          disabled={!d.alerts.some(unread)}
          onClick={() => act("viewAlert")}
        >
          全部已读
        </button>
      </div>
      <div className="inboxModes">
        {["全部", "未读", "项目协作", "竞品动态", "运营提醒"].map((k) => (
          <button key={k} aria-pressed={mode === k} onClick={() => change(k)}>
            {k}
          </button>
        ))}
      </div>
      {!rows.length && <Empty>暂无{mode === "全部" ? "" : mode}消息</Empty>}
      {rows.map((a) => (
        <Line
          key={a.id}
          title={(unread(a) ? "● " : "") + a.text}
          sub={new Date(a.time).toLocaleString("zh-CN", {
            timeZone: "Asia/Shanghai",
          })}
        >
          {unread(a) && (
            <button onClick={() => act("viewAlert", { id: a.id })}>
              标为已读
            </button>
          )}
          {(a.project || a.work || a.brief) && (
            <button onClick={() => follow(a)}>
              {a.project ? "处理项目" : a.brief ? "今日简报" : "查看详情"}
            </button>
          )}
        </Line>
      ))}
    </section>
  );
}
