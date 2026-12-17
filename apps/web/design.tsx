import React, { useState } from "react";
import { useApp, scoped } from "./ui";
export function Design({ sheet, cell }) {
  let { open } = useApp();
  return (
    <button
      onClick={() => open("调整商品图层", <Layout sheet={sheet} cell={cell} />)}
    >
      调整图层
    </button>
  );
}
function Layout({ sheet, cell }) {
  let { act } = useApp(),
    [vals, set] = useState(cell.layout || [50, 35, 90, 80, 17, "#fff8ee"]),
    [v, change] = useState(""),
    [error, fail] = useState(false);
  React.useEffect(() => {
    let t = setTimeout(() => change(JSON.stringify(vals)), 180);
    return () => clearTimeout(t);
  }, [vals]);
  return (
    <div>
      <p>保留原套版，商品证据与授权联动检查。新图需独立审核。</p>
      {v && (
        <img
          style={{
            width: 195,
            height: 260,
            display: "block",
            margin: "0 auto",
          }}
          src={scoped(
            "/api/sheet/" +
              sheet.id +
              "/" +
              cell.id +
              "?layout=" +
              encodeURIComponent(v),
          )}
          onLoad={() => fail(false)}
          onError={() => fail(true)}
          alt="商品图合成预览"
        />
      )}
      {error && <p role="alert">预览失败，请核对文字长度、字号与商品授权。</p>}
      {["商品横向位置", "商品纵向位置", "商品宽度", "标题位置", "标题字号"].map(
        (k, i) => (
          <label key={k} className="bar">
            {k}
            <input
              type="range"
              aria-label={k}
              min={[0, 0, 30, 5, 10][i]}
              max={[100, 100, 100, 95, 26][i]}
              value={vals[i]}
              onChange={(e) =>
                set(vals.map((x, j) => (i === j ? +e.target.value : x)))
              }
            />
            {vals[i]}
            {i === 4 ? "" : "%"}
          </label>
        ),
      )}
      <label>
        背景色{" "}
        <input
          aria-label="背景色"
          type="color"
          value={vals[5]}
          onChange={(e) => set([...vals.slice(0, 5), e.target.value])}
        />
      </label>
      <button
        className="pri"
        disabled={error || JSON.stringify(vals) !== v}
        onClick={() =>
          act("sheetDesign", {
            id: sheet.id,
            cell: cell.id,
            digest: cell.digest,
            layout: vals,
          })
        }
      >
        另存待审版本
      </button>
    </div>
  );
}
