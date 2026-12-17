import React, { useEffect, useState, createContext, useContext } from "react";
import { X, ArrowRight } from "lucide-react";
export const Context = createContext<any>(null),
  useApp = () => useContext(Context);
export const preview = (globalThis as any).__sgPreview;
export function scoped(url: string) {
  if (preview) return preview.resource(url);
  let id = sessionStorage.getItem("sg-brand");
  return id
    ? url + (url.includes("?") ? "&" : "?") + "brand=" + encodeURIComponent(id)
    : url;
}
export async function api(path: string, body?: any, key = crypto.randomUUID()) {
  if (path === "login" || path === "logout")
    sessionStorage.removeItem("sg-brand");
  if (preview) return preview.request(path, body, key);
  const r = await fetch(
    scoped("/api/" + path),
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: {
            "Content-Type":
              body instanceof File
                ? "application/octet-stream"
                : "application/json",
            "X-Studio": "1",
            "Idempotency-Key": key,
          },
          body: body instanceof File ? body : JSON.stringify(body),
        },
  );
  const x = await r.json();
  if (!r.ok) throw Object.assign(Error(x.error), { status: r.status });
  return x;
}
export const file = (id) => scoped("/api/file/" + id),
  money = (n) => "¥" + (n / 100).toFixed(2);
export function Pic({ i = 4, c = "thumb" }: any) {
  return (
    <span className={"pic " + c}>
      <span
        className="crop"
        style={{
          backgroundImage: preview ? "url(./app/atlas.jpg)" : "url(/atlas.jpg)",
          backgroundSize: "400% 400%",
          backgroundPosition:
            ((i % 4) * 100) / 3 + "% " + (Math.floor(i / 4) * 100) / 3 + "%",
        }}
      />
    </span>
  );
}
export function Line({ title, sub, children }: any) {
  return (
    <div className="line">
      <div className="bar">
        <div className="grow">
          <h4>{title}</h4>
          <p>{sub}</p>
        </div>
        {children}
      </div>
    </div>
  );
}
export function Empty({ children = "这里还没有记录" }: any) {
  return <div className="empty">{children}</div>;
}
export function Form({ fields = [], submit, children, onSave }: any) {
  const [busy, set] = useState(false),
    { warn } = useApp();
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        set(true);
        try {
          let data = new FormData(e.currentTarget);
          await onSave(
            Object.fromEntries(
              [...new Set(data.keys())].map((k) => [
                k,
                data.getAll(k).length > 1 ? data.getAll(k) : data.get(k),
              ]),
            ),
          );
        } catch (e) {
          warn(e);
        } finally {
          set(false);
        }
      }}
    >
      {fields.map(([k, n, v = "", type = "text", o = {}]) => (
        <label className="field" key={k}>
          {n}
          {Array.isArray(type) ? (
            <select name={k} defaultValue={v} required {...o}>
              {type.map((x) => (
                <option key={x.id ?? x} value={x.id ?? x}>
                  {x.name ?? x}
                </option>
              ))}
            </select>
          ) : type === "area" ? (
            <textarea required name={k} defaultValue={v} {...o} />
          ) : (
            <input required name={k} defaultValue={v} type={type} {...o} />
          )}
        </label>
      ))}
      {children}
      <footer>
        <button disabled={busy} className="pri">
          {busy ? "处理中…" : submit}
          <ArrowRight />
        </button>
      </footer>
    </form>
  );
}
export function Drawer({ dialog, close, err }: any) {
  useEffect(() => {
    let prev = document.activeElement as HTMLElement;
    let el = document.querySelector("dialog")!;
    el.showModal();
    return () => {
      el.close();
      prev?.focus();
    };
  }, []);
  return (
    <dialog aria-label={dialog.title} className="drawer" onCancel={close}>
      <div className="head">
        <h3>{dialog.title}</h3>
        <button className="icon" aria-label="关闭" onClick={close}>
          <X />
        </button>
      </div>
      {dialog.body}
      {err && (
        <div role="alert" className="drawer-error">
          {err}
        </div>
      )}
    </dialog>
  );
}
