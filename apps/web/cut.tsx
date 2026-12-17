import { alignWave, listen } from "./sound";
import React, { useState, useRef, useEffect } from "react";
import { useApp, file } from "./ui";
const snap = (n) => 40 * Math.round(n / 40);
const id = () => crypto.randomUUID();
function split(p) {
  let begin = 0,
    result: any[] = [],
    seg = new Intl.Segmenter("zh", { granularity: "word" });
  for (let s of p.parts) {
    let tokens: string[] = [];
    for (const { segment } of seg.segment(s.text)) {
      let value = segment.trim();
      if (!value) continue;
      if (
        tokens.length &&
        /^[，。？！、：；…·,.!?]+$/u.test(value) &&
        tokens.at(-1)!.length + value.length <= 32
      ) {
        tokens[tokens.length - 1] += value;
        continue;
      }
      let chars = Array.from(value);
      while (chars.length) tokens.push(chars.splice(0, 16).join(""));
    }
    let step = Math.ceil(tokens.length / Math.min(30, s.ms / 120)),
      words: string[] = [];
    for (let i = 0; i < tokens.length; i += step)
      words.push(tokens.slice(i, i + step).join(""));
    words.forEach((text, i) =>
      result.push({
        text,
        id: id(),
        start: begin + snap((s.ms * i) / words.length),
        end: begin + snap((s.ms * (i + 1)) / words.length),
      }),
    );
    begin += s.ms;
  }
  return result;
}
const types = { 图片: "image", 视频: "video", 音频: "audio" };
function Media({ a, style, time }) {
  let ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && a.seconds)
      ref.current.currentTime = Math.max(0, time / 1000) % a.seconds;
  }, [time, a.id]);
  return a.type === "image" ? (
    <img src={file(a.id)} style={style} />
  ) : (
    <video muted playsInline ref={ref} src={file(a.id)} style={style} />
  );
}
export function Composite({ p, mix, time, safe }) {
  let { get } = useApp(),
    start = 0,
    i = p.parts.findIndex((s) => {
      if (start + s.ms > time) return true;
      start += s.ms;
      return false;
    });
  let s = p.parts[Math.max(0, i)],
    a = get("assets", s.asset),
    k = mix.keys.find((k) => k.id === s.id),
    local = time - start;
  let caption = mix.words?.length
    ? mix.words.find((w) => time >= w.start && time < w.end)?.text
    : s.text;
  return (
    <div className="sgframe" aria-label="合成预览">
      {a && (
        <Media
          a={a}
          time={local + k.trim}
          style={{
            transform:
              "scale(" +
              (k.start + ((k.end - k.start) * local) / s.ms) / 100 +
              ")",
          }}
        />
      )}
      {(mix.layers || []).map((x) => {
        if (x.mute || time < x.start || time >= x.end || x.type === "音频")
          return null;
        let progress = (time - x.start) / (x.end - x.start),
          left = x.x + (x.toX - x.x) * progress,
          top = x.y + (x.toY - x.y) * progress;
        let style: any = {
          position: "absolute",
          left: left + "%",
          top: top + "%",
          transform: "translate(-" + left + "%,-" + top + "%)",
          width: x.width + "%",
          height: "auto",
          opacity: x.opacity / 100,
        };
        let item = get("assets", x.asset);
        return x.type === "文字" ? (
          <span
            className="supertext"
            key={x.id}
            style={{ ...style, fontSize: x.width * 0.14 + "px" }}
          >
            {x.text}
          </span>
        ) : item ? (
          <Media
            key={x.id}
            a={item}
            style={style}
            time={time - x.start + x.trim}
          />
        ) : null;
      })}
      {caption && (
        <b style={{ top: s.y + "%", fontSize: s.size * 0.78 + "px" }}>
          {caption}
        </b>
      )}
      {safe && <i />}
    </div>
  );
}
export function FreeEdit({ p, mix, set, dur, edit, time, seek }) {
  let { d, get, msg } = useApp(),
    [selected, select] = useState(""),
    [play, toggle] = useState(false),
    [sound, mute] = useState(true),
    [energy, drawable] = useState<number[]>([]),
    [running, setRunning] = useState(false),
    [zoom, scale] = useState(1);
  let layers = mix.layers || [],
    words = mix.words || [],
    current = [...layers, ...words].find((x) => x.id === selected),
    key = current?.type ? "layers" : "words",
    items = mix[key] || [],
    idx = items.indexOf(current);
  useEffect(() => {
    if (!play) return;
    let ctx = sound ? new AudioContext() : null,
      active = true,
      timer;
    let start = time >= dur - 40 ? 0 : time;
    async function run() {
      if (ctx) await ctx.resume();
      const epoch = ctx
        ? await listen(ctx, p, mix, start, dur)
        : performance.now() / 1000;
      if (!active || epoch == null) return;
      setRunning(true);
      timer = window.setInterval(() => {
        let t = snap(
          start +
            ((ctx ? ctx.currentTime : performance.now() / 1000) - epoch) * 1000,
        );
        seek(Math.min(t, dur - 40));
        if (t >= dur - 40) toggle(false);
      }, 32);
    }
    run().catch(() => {
      if (active) {
        msg("预演声音不可用，请检查音源或切换静音");
        toggle(false);
      }
    });
    return () => {
      active = false;
      setRunning(false);
      window.clearInterval(timer);
      ctx?.close();
    };
  }, [play, sound, mix]);
  function assets(type) {
    return d.assets.filter(
      (a) =>
        a.type === types[type] &&
        !a.revoked &&
        !a.archived &&
        a.until >= d.today &&
        ["自有", "已授权"].includes(a.right) &&
        (!a.sku || a.sku === p.sku) &&
        (!a.project || a.project === p.id) &&
        ["全部", p.platform].includes(a.platform),
    );
  }
  function add(type) {
    let a = assets(type)[0];
    if (type !== "文字" && !a)
      return msg("请先上传当前 SKU 或通用的授权" + type);
    let start = time,
      end = Math.min(
        dur,
        start +
          Math.min(2000, a?.seconds ? Math.floor(a.seconds * 25) * 40 : 2000),
      );
    let x = {
      id: id(),
      start,
      end,
      type,
      text: type === "文字" ? "画面说明" : "",
      asset: a?.id || "",
      trim: 0,
      width: type === "文字" ? 76 : 38,
      opacity: 100,
      gain: 65,
      mute: false,
      x: 50,
      y: 12,
      toX: 50,
      toY: 12,
    };
    set({ ...mix, layers: [...layers, x] });
    select(x.id);
  }
  function update(patch) {
    set({
      ...mix,
      [key]: items.map((x) => (x.id === selected ? { ...x, ...patch } : x)),
    });
  }
  function move(dir) {
    let list = items.slice();
    list.splice(idx + dir, 0, ...list.splice(idx, 1));
    set({ ...mix, layers: list });
  }
  function splitLayer() {
    const ratio = (time - current.start) / (current.end - current.start);
    const x = current.x + ratio * (current.toX - current.x),
      y = current.y + ratio * (current.toY - current.y);
    let next = { ...current, id: id(), start: time, x, y };
    if (["视频", "音频"].includes(current.type))
      next.trim += time - current.start;
    let copy = layers.slice();
    copy.splice(idx, 1, { ...current, end: time, toX: x, toY: y }, next);
    set({ ...mix, layers: copy });
    select(next.id);
    toggle(false);
  }
  function range(k, label, min = 0, max = dur, step = 40) {
    return (
      <label className="field">
        {label}
        <input
          type="number"
          aria-label={label}
          value={current[k]}
          min={min}
          max={max}
          step={step}
          onChange={(e) => update({ [k]: +e.target.value })}
        />
      </label>
    );
  }
  function bar(x) {
    return (
      <button
        key={x.id}
        className={
          "clip " +
          (x.type || "word") +
          (x.id === selected ? " chosen" : "") +
          (x.mute ? " muted" : "")
        }
        style={{
          left: (x.start / dur) * 100 + "%",
          width: ((x.end - x.start) / dur) * 100 + "%",
        }}
        onClick={() => {
          select(x.id);
          seek(x.start);
          toggle(false);
        }}
        onPointerDown={(e) => {
          if (!edit || !x.type) return;
          let origin = e.clientX,
            width = e.currentTarget.parentElement!.clientWidth,
            button = e.currentTarget;
          button.setPointerCapture(e.pointerId);
          button.onpointerup = (ev) => {
            let offset = snap(((ev.clientX - origin) * dur) / width);
            let from = Math.max(
              0,
              Math.min(dur - x.end + x.start, x.start + offset),
            );
            if (offset) {
              select(x.id);
              seek(from);
              set({
                ...mix,
                layers: layers.map((l) =>
                  l === x
                    ? { ...l, start: from, end: from + x.end - x.start }
                    : l,
                ),
              });
            }
            button.onpointerup = null;
          };
        }}
        title={(x.type || "字幕") + " " + x.start + "–" + x.end + " ms"}
      >
        {x.text || get("assets", x.asset)?.name || x.type}
      </button>
    );
  }
  return (
    <div className="freeedit">
      {mix.stale && (
        <div className="note">
          分镜已更新。请重新核对图层及字幕时间，确认后保存。
        </div>
      )}
      <div className="bar auditbar">
        <strong>自由时间线</strong>
        <button onClick={() => toggle(!play)}>
          {play
            ? running
              ? "暂停预演"
              : "取消加载"
            : sound
              ? "音画预演"
              : "静音预演"}
        </button>
        <span>
          <button aria-pressed={sound} onClick={() => mute(!sound)}>
            {sound ? "关闭声音" : "打开声音"}
          </button>{" "}
          {(time / 1000).toFixed(2)} / {dur / 1000} 秒
        </span>
        <button onClick={() => scale(zoom === 4 ? 1 : zoom * 2)}>
          缩放 ×{zoom}
        </button>
      </div>
      <input
        type="range"
        aria-label="播放头"
        style={{ width: "100%" }}
        min="0"
        max={dur - 40}
        step={40}
        value={time}
        onChange={(e) => {
          toggle(false);
          seek(+e.target.value);
        }}
      />
      {energy.length > 0 && (
        <div aria-label="配音波形" className="wave1">
          {energy.map((x, i) => (
            <span key={i} style={{ height: Math.max(4, x * 100) + "%" }} />
          ))}
        </div>
      )}
      <div className="scrollcut">
        <div style={{ position: "relative", width: zoom * 100 + "%" }}>
          <div className="cutmarks">
            {Array.from({ length: 7 }, (_, i) => (
              <span key={i}>{((dur * i) / 6000).toFixed(1)}s</span>
            ))}
          </div>
          {words.length > 0 && <div className="lane">{words.map(bar)}</div>}
          {[...layers].reverse().map((x) => (
            <div key={x.id} className="lane">
              {bar(x)}
            </div>
          ))}
          <div className="needle" style={{ left: (time / dur) * 100 + "%" }} />
        </div>
      </div>
      {edit && (
        <>
          <div className="bar auditbar">
            {["图片", "视频", "文字", "音频"].map((type) => (
              <button
                key={type}
                disabled={layers.length >= 24}
                onClick={() => add(type)}
              >
                ＋{type}层
              </button>
            ))}
          </div>
          <p>
            在播放头添加图层，拖动色块改时间。可叠放 24 层。每帧 40
            毫秒。配音、音乐和音频层同步试听。
          </p>
          <div className="bar auditbar">
            <button
              onClick={() => {
                let list = split(p);
                set({ ...mix, words: list });
                select(list[0]?.id);
                seek(0);
              }}
            >
              {words.length ? "按分镜重建逐词字幕" : "生成逐词字幕"}
            </button>
            <button
              disabled={words.length >= 600}
              onClick={() => {
                if (words.some((w) => w.start <= time && time < w.end))
                  return msg("播放头处已有字幕，请先移到空白处或选择拆词");
                let row = {
                  id: id(),
                  text: "新字幕",
                  start: time,
                  end: Math.min(
                    time + 600,
                    words.find((w) => w.start > time)?.start || dur,
                  ),
                };
                set({
                  ...mix,
                  words: [...words, row].sort((a, b) => a.start - b.start),
                });
                select(row.id);
                toggle(false);
              }}
            >
              插入字幕词
            </button>
            {words.length > 0 && (
              <button onClick={() => set({ ...mix, words: [] })}>
                恢复整镜字幕
              </button>
            )}
          </div>
          <div className="sgsteps">
            <button
              onClick={async () => {
                toggle(false);
                try {
                  let r = await alignWave(
                    p,
                    mix,
                    words.length ? words : split(p),
                    dur,
                  );
                  set({ ...mix, words: r.words });
                  drawable(r.energy);
                  seek(r.words[0].start);
                  select(r.words[0].id);
                } catch (e) {
                  msg(String(e));
                }
              }}
            >
              按配音波形校时
            </button>
            <label>
              导入逐词 JSON
              <input
                aria-label="逐词时间码"
                type="file"
                accept=".json"
                onChange={async (e) => {
                  try {
                    let f = e.target.files?.[0];
                    if (!f || f.size > 300000) throw Error();
                    let rows = JSON.parse(await f.text());
                    if (
                      !Array.isArray(rows) ||
                      !rows.length ||
                      rows.length > 600
                    )
                      throw Error();
                    let last = 0;
                    let items = rows.map((x) => {
                      if (
                        typeof x.text !== "string" ||
                        !x.text.trim() ||
                        x.text.length > 32 ||
                        !Number.isInteger(x.start) ||
                        !Number.isInteger(x.end) ||
                        x.start < last ||
                        x.end > dur ||
                        x.end <= x.start ||
                        x.start % 40 ||
                        x.end % 40
                      )
                        throw Error();
                      last = x.end;
                      return {
                        id: id(),
                        text: x.text,
                        start: x.start,
                        end: x.end,
                      };
                    });
                    set({ ...mix, words: items });
                    seek(items[0].start);
                    select(items[0].id);
                  } catch {
                    msg("请使用按 40ms 对齐的 text、start、end 词表");
                  }
                }}
              />
            </label>
          </div>
          <p>
            按分镜估时，或按实际音频的有声区间分配词长。波形校时不识别词义，可手调或导入精确词表。
          </p>
        </>
      )}
      {words.length > 0 && (
        <select
          className="wordselect"
          aria-label="选择字幕词"
          value={key === "words" ? selected : ""}
          onChange={(e) => {
            select(e.target.value);
            seek(words.find((x) => x.id === e.target.value)?.start || 0);
          }}
        >
          <option value="">逐词字幕 · {words.length} 词</option>
          {words.map((x) => (
            <option key={x.id} value={x.id}>
              {x.start}–{x.end} ms · {x.text}
            </option>
          ))}
        </select>
      )}
      {current && (
        <fieldset disabled={!edit} className="editclip">
          <h4>
            {current.type || "字幕"} · {idx + 1}
          </h4>
          {!current.type || current.type === "文字" ? (
            <label className="field">
              {current.type ? "图层文字" : "字幕词"}
              <input
                maxLength={current.type ? 64 : 32}
                value={current.text}
                onChange={(e) => update({ text: e.target.value })}
              />
            </label>
          ) : (
            <label className="field">
              图层素材
              <select
                value={current.asset}
                onChange={(e) => update({ asset: e.target.value })}
              >
                {assets(current.type).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="sgcols">
            {range("start", "开始 ms")}
            {range("end", "结束 ms")}
            {["视频", "音频"].includes(current.type) &&
              range("trim", "源入点 ms", 0, 600000)}
            {current.type === "音频"
              ? range("gain", "图层音量 %", 0, 200, 1)
              : current.type && (
                  <>
                    {range("width", "宽度 %", 5, 100, 1)}
                    {range("opacity", "不透明度 %", 0, 100, 1)}
                    {range("x", "起点 X %", 0, 100, 1)}
                    {range("y", "起点 Y %", 0, 100, 1)}
                    {range("toX", "终点 X %", 0, 100, 1)}
                    {range("toY", "终点 Y %", 0, 100, 1)}
                  </>
                )}
          </div>
          <div className="bar auditbar">
            {current.type ? (
              <>
                <button
                  disabled={idx === items.length - 1}
                  onClick={() => move(1)}
                >
                  上移一层
                </button>
                <button disabled={!idx} onClick={() => move(-1)}>
                  下移一层
                </button>
                <button
                  onClick={splitLayer}
                  disabled={
                    layers.length >= 24 ||
                    time <= current.start ||
                    time >= current.end
                  }
                >
                  在播放头切开
                </button>
                <button onClick={() => update({ mute: !current.mute })}>
                  {current.mute ? "启用图层" : "停用图层"}
                </button>
              </>
            ) : (
              <>
                <button
                  disabled={
                    words.length >= 600 ||
                    current.end - current.start < 80 ||
                    Array.from(current.text).length < 2
                  }
                  onClick={() => {
                    let arr = words.slice(),
                      mid = snap((current.start + current.end) / 2),
                      letters = Array.from(current.text),
                      pivot = Math.ceil(letters.length / 2);
                    arr.splice(
                      idx,
                      1,
                      {
                        ...current,
                        end: mid,
                        text: letters.slice(0, pivot).join(""),
                      },
                      {
                        ...current,
                        start: mid,
                        id: id(),
                        text: letters.slice(pivot).join(""),
                      },
                    );
                    set({ ...mix, words: arr });
                  }}
                >
                  拆词
                </button>
                <button
                  disabled={
                    idx >= items.length - 1 ||
                    current.text.length + (items[idx + 1]?.text.length || 0) >
                      32
                  }
                  onClick={() => {
                    let arr = words.slice(),
                      next = arr[idx + 1];
                    arr.splice(idx, 2, {
                      ...current,
                      end: next.end,
                      text: current.text + next.text,
                    });
                    set({ ...mix, words: arr });
                  }}
                >
                  合并下一词
                </button>
              </>
            )}
            <button
              onClick={() =>
                set({ ...mix, [key]: items.filter((x) => x !== current) })
              }
            >
              删除选中项
            </button>
          </div>
        </fieldset>
      )}
    </div>
  );
}
