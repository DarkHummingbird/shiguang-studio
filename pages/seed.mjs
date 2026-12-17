import f from "../fixtures/fixture.json" with { type: "json" };
import { state, init, empty, uid, date, day, find } from "./store.mjs";
import { put, pathOf, canvas, asBlob } from "./platform.mjs";
import { initialize } from "../api/gateway.mjs";
import { extend } from "../api/providers.mjs";
import { adopt, execute, metric } from "../api/core.mjs";
import { growth } from "../api/growth.mjs";
import { production } from "../api/production.mjs";
import { work } from "../workers/queue.mjs";

// Build examples exclusively from the public fixture and illustration atlas.
export async function seed() {
  init();
  const d = empty("demo", f.workspace, {
    limit: 50000,
    dual: false,
    mode: "fixture",
    born: date(),
    seed: 1,
    scenes: true,
  });
  state.teams.demo = d;
  d.members = [
    ...f.members,
    { n: "许文", role: "运营" },
    { n: "许晴", role: "只读" },
  ].map(({ n, role }, i) => ({ name: n, id: "U" + i, role, disabled: false }));
  const blank = (state.teams.blank = empty("blank", "空白团队", {
    ...d.settings,
  }));
  blank.members = structuredClone(d.members);
  initialize(blank);
  extend(blank);
  initialize(d);
  d.accounts = f.accounts.map((name, i) => ({
    id: "A" + i,
    name,
    platform: name.split(" ")[0],
  }));
  const atlas = new Image();
  atlas.src = "./app/atlas.jpg";
  await atlas.decode();
  const pictures = await Promise.all(
    Array.from({ length: 16 }, (_, i) => {
      const c = canvas(400, 400);
      c.getContext("2d").drawImage(
        atlas,
        -400 * (i % 4),
        -400 * Math.floor(i / 4),
      );
      return asBlob(c);
    }),
  );
  const until = String(new Date().getFullYear() + 3) + "-12-31";
  function asset(img, name, sku) {
    const id = uid(),
      file = id + ".png";
    d.assets.push({
      id,
      file,
      sha: put(pathOf(d.id, file), pictures[img]),
      name,
      type: "image",
      right: "自有",
      platform: "全部",
      until,
      ...(sku ? { sku } : { scene: img }),
    });
    return id;
  }
  for (let {
    id,
    n,
    img,
    code,
    price,
    limit,
    variants,
    fact,
    proof,
  } of f.products) {
    d.products.push({ id, name: n, img, code, price, limit });
    for (let s of variants)
      d.skus.push({
        ...s,
        product: id,
        fact,
        proof,
        until,
        rev: 1,
        image: asset(img, n + " · " + s.name, s.id),
        approved: "林晓",
      });
  }
  for (let i of [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15])
    asset(i, "家清示意 · " + i);
  // These assets are built from the public atlas and timing track only.
  for (const [file, name, type, seconds] of [
    ["scene.mp4", "白衬衫去渍 · 参考片段", "video", 6],
    ["voice.m4a", "轻快节奏 · 校时音轨", "audio", 8],
  ]) {
    const response = await fetch("./app/" + file);
    if (!response.ok) continue;
    let samples = [];
    if (type === "video") {
      for (let i of [0, 4, 8]) {
        const image = await createImageBitmap(pictures[i]),
          ctx = canvas(16, 16).getContext("2d");
        ctx.drawImage(image, 0, 0, 16, 16);
        image.close();
        const data = ctx.getImageData(0, 0, 16, 16).data;
        const colors = [0, 0, 0];
        for (let n = 0; n < data.length; n += 4) {
          for (let j = 0; j < 3; j++) colors[j] += data[n + j] / 256;
          colors.push((data[n] + data[n + 1] + data[n + 2]) / 3);
        }
        for (let k = 0; k < 4; k++) samples.push(colors.map(Math.round));
      }
    }
    d.assets.push({
      id: uid(),
      name,
      type,
      file,
      seconds,
      sha: put(pathOf(d.id, file), await response.blob(), { samples }),
      platform: "全部",
      right: "自有",
      until,
    });
  }
  f.asOf = date();
  f.works.forEach(({ source, ...w }, i) => {
    d.works.push({
      ...w,
      img: [0, 1, 2, 3, 12, 13, 14, 15][i],
      time: f.asOf,
      history: i ? Array(10).fill(w.median24h) : f.history24h,
      original:
        (w.platform === "小红书"
          ? "https://www.xiaohongshu.com/explore/"
          : "https://www.douyin.com/video/") + w.id,
    });
    for (let kind of source)
      d.sources.push({ id: uid(), work: w.id, kind, time: f.asOf });
    d.topics.push({
      id: "T" + (i + 1),
      title: w.title,
      works: [w.id],
      sku: w.product + "-S1",
      reason: w.proposal,
      status: "候选",
    });
  });
  extend(d);
  const u = { ...d.members[0], workspace: d.id, team: d.id };
  growth(d, u, {
    action: "template",
    skus: ["G1-S1", "G2-S1"],
    template: "卖点卡",
  });
  function draft(topic, account) {
    const { ids } = adopt(d, u, {
      topic,
      accounts: [account],
      owner: "U2",
      due: day(),
      budget: 6500,
    });
    return find(d.projects, ids[0]);
  }
  draft("T2", "A0");
  draft("T2", "A1");
  for (const [i, t] of ["T3", "T5", "T6"].entries()) {
    const p = draft(t, "A1");
    const cmd = (action, extra = {}) =>
      execute(d, u, { action, id: p.id, rev: p.rev, ...extra });
    production(d, u, { action: "render", id: p.id, rev: p.rev });
    await work(d.id);
    cmd("submit");
    if (i === 0) continue;
    cmd("approve");
    if (i === 1) growth(d, u, { action: "shareScript", id: p.id });
    const id = cmd("publish", {
      release: p.release,
      external: "example-" + i,
      time: new Date(Date.now() - (8 + i) * 86400000).toISOString(),
    }).id;
    for (const [j, window] of ["2h", "24h", "7d"].entries()) {
      const k = [1, 5, 10][j];
      metric(d, u, {
        id,
        window,
        views: k * 315,
        exposure: k * (150 + i * 50),
        clicks: k * (4 + i * 3),
        likes: k * 16,
        orders: k * i,
        saves: k * 5,
        revenue: k * i * 3900,
      });
    }
  }
}
