import { discover } from "./flow.mjs";
import { verify, skuOK } from "./core.mjs";
import { assistant } from "./assist.mjs";
import { receipt } from "./production.mjs";
export function evaluate(categories) {
  let rows = [],
    stats = [];
  for (let category of categories) {
    const begin = performance.now();
    const g = { id: "G", name: category + "示例款", category },
      s = {
        id: "S",
        product: g.id,
        rev: 1,
        fact: "小包装",
        proof: "商品说明",
        until: "2099-01-01",
      };
    const w = {
      id: "W",
      author: "观察账号",
      title: g.name,
      time: new Date().toISOString(),
      angle: 1,
    };
    let d = {
      id: "evaluation",
      products: [g],
      skus: [s],
      settings: { mode: "fixture" },
      sources: [{ work: w.id }],
      topics: [],
      accounts: [{ id: "A" }],
      projects: [],
      dialogues: [],
      jobs: [],
      assets: [],
      ledger: [],
    };
    let start = rows.length,
      add = (k, a, b) => rows.push([category + " · " + k, a, b]);
    add("无关内容", discover(d, [{ ...w, title: "天气记录" }]), 0);
    add("缺失证明", !!skuOK(d, { ...s, proof: "" }), false);
    add("匹配", discover(d, [w]), 1);
    add("重复", discover(d, [w]), 0);
    let p = {
      id: "P",
      account: "A",
      rev: 1,
      status: "制作中",
      platform: "抖音",
      sku: s.id,
      fact: s,
      title: g.name,
      body: "包装说明",
      parts: [{ id: "M", ms: 3000, text: "看这里", rev: 1 }],
    };
    d.projects.push(p);
    let u = { id: "U", name: "评估员", role: "负责人" };
    assistant(d, u, {
      action: "suggest",
      id: "P",
      part: "M",
      request: "更短",
      rev: 1,
    });
    let turn = d.dialogues[0];
    add("事实一致", turn.choices[1].text.includes(s.fact), true);
    assistant(d, u, {
      action: "useTurn",
      id: "P",
      turn: turn.id,
      choice: 1,
      rev: 1,
    });
    add("可编辑", p.rev, 2);
    function blocked(copy) {
      try {
        verify(d, copy);
        return false;
      } catch (e) {
        if (e.status === 422) return true;
        throw e;
      }
    }
    add("未核实承诺拦截", blocked({ ...p, body: "百分百有效" }), true);
    add("标记冲突拦截", blocked({ ...p, recheck: "口播与画面冲突" }), true);
    let j = { id: "J", held: 50, status: "执行中", cost: 0 };
    receipt(d, j, 0, "失败");
    receipt(d, j, 0, "失败");
    add("失败重复结算", d.ledger.length, 1);
    stats.push({
      category,
      failed: rows.slice(start).filter(([, a, b]) => a !== b).length,
      ms: +(performance.now() - begin).toFixed(2),
      cost: turn.cost + j.cost,
    });
  }
  return { rows, stats };
}
