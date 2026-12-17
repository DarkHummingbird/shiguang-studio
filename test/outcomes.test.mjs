import { matureRows, weeks, scoreFor } from "../api/outcomes.mjs";
import { enrich } from "../api/intel.mjs";
import test from "node:test";
import assert from "node:assert/strict";
test("7 天到期、旧审核版本、分母为零、修订、去重、混投与历史覆盖率", () => {
  let now = Date.parse("2026-12-17T08:00:00+08:00");
  let draft = {
    sku: "S",
    format: "视频",
    platform: "抖音",
    goal: "商品点击率",
    threshold: 500,
  };
  let d = {
    settings: {},
    works: [{ id: "W", platform: "抖音", time: "2026-12-17" }],
    topics: [{ id: "T", works: ["W"], sku: "S" }],
    products: [{ id: "G" }],
    skus: [
      {
        id: "S",
        product: "G",
        fact: "规格",
        proof: "依据",
        until: "2099-01-01",
      },
    ],
    sources: [{ work: "W" }],
    versions: [{ id: "V", draft }],
    releases: [{ id: "R", version: "V" }],
    publications: [],
    snapshots: [],
  };
  for (let i = 0; i < 8; i++) {
    d.publications.push({
      id: i,
      release: "R",
      account: "A",
      external: "E" + i,
      time: "2026-12-10T08:00",
      paid: i === 6,
    });
    d.snapshots.push({
      publication: i,
      revision: 1,
      window: "7d",
      source: "人工",
      flow: "自然",
      values: { clicks: 5, exposure: i === 5 ? 0 : 100 },
    });
  }
  d.publications[7].time = "2026-12-10T08:01";
  d.publications.push({ ...d.publications[1], id: 8 });
  d.snapshots.push(
    { ...d.snapshots[0], revision: 2, values: { clicks: 0, exposure: 100 } },
    {
      ...d.snapshots[1],
      withdrawn: true,
      revision: 2,
      values: { clicks: 0, exposure: 100 },
    },
  );
  assert.equal(matureRows(d, now - 1).length, 0);
  let rows = matureRows(d, now);
  assert.equal(rows.length, 7);
  let natural = weeks(rows).find((g) => g.key.endsWith("自然"));
  assert.deepEqual(
    [natural.total, natural.eligible, natural.passed],
    [6, 5, 4],
  );
  assert.equal(scoreFor(rows, d.topics[0], d.works[0]).value, 80);
  d.publications.forEach((p) => (p.time = "2020-03-01T09:00"));
  enrich(d);
  assert.equal(d.topics[0].coverage, 100);
  d.publications[1].paid = true;
  d.publications[2].paid = true;
  enrich(d);
  assert.equal(d.topics[0].coverage, 85);
});
