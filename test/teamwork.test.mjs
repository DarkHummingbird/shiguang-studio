import test from "node:test";
import assert from "node:assert/strict";
import { client, start, seed, brief } from "./helpers.mjs";
import { pool, uid } from "../api/db.mjs";
import { prepare } from "./channel-helper.mjs";
import { publicationTasks } from "../api/publishing.mjs";

test("发布待办按北京时间到期，投流分开计，撤回后重新提示", () => {
  let d = {
    projects: [{ id: "P", status: "已通过", release: "R", title: "成品" }],
    schedules: [],
    publications: [],
    snapshots: [],
  };
  let at = Date.parse("2026-11-30T16:30:00Z"),
    hour = 3600000,
    tasks = (h) => publicationTasks(d, at + h * hour);
  assert.equal(tasks(0)[0].project, "P");
  d.schedules.push({ id: "S", release: "R", status: "待确认" });
  assert.equal(tasks(0)[0].slot, "S");
  d.schedules[0].status = "已排期";
  assert.equal(tasks(0).length, 0);
  d.publications.push({ id: "N", release: "R", time: "2026-12-01T00:30" });
  assert.equal(tasks(1.99).length, 0);
  assert.equal(tasks(2)[0].sub, "待回填 2h");
  assert.equal(tasks(24)[0].sub, "待回填 2h / 24h");
  assert.equal(tasks(168)[0].missing.length, 3);
  d.snapshots.push({ publication: "N", window: "2h", flow: "自然" });
  assert.equal(tasks(2).length, 0);
  d.publications[0].paid = true;
  assert.equal(tasks(2)[0].sub, "待回填 2h 投流");
  d.snapshots[0].withdrawn = true;
  assert.equal(tasks(2)[0].missing.length, 2);
});
test("协作权限和任务转交", async (t) => {
  const keys = seed(),
    stop = await start();
  t.after(async () => {
    await stop();
    await pool.end();
  });
  let c = await client(keys.林晓),
    op = await client(keys.韩宁),
    m = await client(keys.周然),
    review = await client(keys.陈珂);
  await t.test("稍后不能设为今天，采用后不允许他人跳过", async () => {
    let d = await c.state();
    await op.cmd("decision", { id: "T1", state: "稍后", resume: d.today }, 422);
    await op.cmd("decision", { id: "T1", state: "稍后", resume: "2030-01-01" });
    await op.cmd("decision", { id: "T1", state: "候选" });
    await op.cmd("adopt", { ...brief, variant: "协作" });
    await c.cmd("decision", { id: "T1", state: "跳过" }, 409);
  });
  await t.test(
    "协作者只看到获分派项目，撤回立即生效，主责只收一次通知",
    async () => {
      let login = uid(),
        member = await c.cmd("addMember", {
          name: "新制作",
          role: "制作",
          login,
        }),
        other = await client(login);
      await c.cmd("grant", {
        id: "A0",
        members: (await c.state()).members.map((x) => x.id),
      });
      let p = (await op.state()).projects[0];
      let setup = (rev, collaborators) =>
        op.cmd("projectSetup", {
          ...brief,
          id: p.id,
          rev,
          collaborators,
          goal: "商品点击率",
          target: 30,
        });
      assert.equal((await other.state()).projects.length, 0);
      let r = await setup(p.rev, [member.id]);
      assert.equal((await other.state()).projects[0].id, p.id);
      assert.equal(
        (await m.state()).alerts.filter(
          (a) => a.project === p.id && a.kind === "制作分派",
        ).length,
        1,
      );
      await setup(r.rev, []);
      assert.equal((await other.state()).projects.length, 0);
      assert.equal(
        (await other.state()).alerts.filter((a) => a.project === p.id).length,
        0,
      );
    },
  );
  await t.test("负责人改派保留原因，指定审核人核准必须逐项确认", async () => {
    let [{ id }] = await prepare(c, false);
    const d = await c.state(),
      p = d.projects.find((x) => x.id === id),
      reviewer = (await review.state()).user.id;
    let args = { id, rev: p.rev, reviewer, reason: "值班交接" };
    await op.cmd("reassignReview", args, 403);
    let { rev } = await c.cmd("reassignReview", args);
    await c.cmd("reassignReview", args, 409);
    await c.cmd("approve", { id, rev }, 403);
    await review.cmd("approve", { id, rev, checks: ["商品与规格"] }, 422);
    await review.cmd("approve", {
      id,
      rev,
      checks: [
        "商品与规格",
        "卖点与证明",
        "素材授权",
        "音画或图文",
        "引导与平台",
        "发布账号",
      ],
    });
    const final = await c.state(),
      v = final.versions.find((x) => x.id === p.version);
    assert.equal(v.transfers[0].reason, args.reason);
    assert.equal(v.checks.actor, reviewer);
    assert(final.todos.some((t) => t.project === id));
    const approved = final.projects.find((x) => x.id === id);
    for (let time of ["2036-01-01T00:00", "2026-02-30T13:00"])
      await op.cmd(
        "publish",
        {
          id,
          rev: approved.rev,
          release: approved.release,
          time,
          external: "future",
        },
        422,
      );
  });
});
