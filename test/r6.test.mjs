import test from 'node:test'
import assert from 'node:assert/strict'
import { client, seed, start, team } from './helpers.mjs'
import { prepare, authorize, plan, confirm, cnTime } from './channel-helper.mjs'
import { tickPublishing } from '../api/publishing.mjs'
import { tick } from '../workers/scheduler.mjs'
import { pool, update } from '../api/db.mjs'
test('P1-02/03 双端回执、迟到、自动回收、实验、分摊与权限', async (t) => {
  let k = seed(),
    stop = await start()
  t.after(async () => {
    await stop()
    await pool.end()
  })
  let c = await client(k.林晓),
    op = await client(k.韩宁)
  let [{ id }, { id: note }] = await prepare(c)
  await plan(c, id, {}, 422)
  await authorize(c, 'A0', '2020-12-17')
  await plan(c, id, {}, 422)
  for (let a of ['A0', 'A1']) await authorize(c, a)
  let s = await plan(c, id, { behavior: '超时后成功' })
  await plan(c, id, {}, 422)
  await c.cmd('confirmSlot', { id: s.id, digest: 'stale' }, 422)
  assert.equal((await confirm(c, s)).status, '待核对')
  await confirm(c, s, 422)
  await plan(c, id, { when: cnTime(Date.now() + 120000) }, 422)
  let state = await c.state()
  assert.equal(state.publications.length, 0)
  await Promise.all([
    op.cmd('querySlot', { id: s.id }),
    c.cmd('querySlot', { id: s.id }),
  ])
  state = await c.state()
  assert.equal(state.publications.length, 1)
  assert.equal(state.receipts.length, 1)
  assert.equal(state.receipts[0].queries, 1)
  let other = await plan(c, note, {
    paid: true,
    when: cnTime(Date.now() + 3600000),
  })
  await confirm(c, other)
  await update(team, (d) => {
    let s = d.schedules.find((x) => x.id === other.id)
    s.next = Date.now() - 1000
    s.due = s.next
  })
  await tick(team)
  assert.equal((await c.state()).publications.length, 2)
  let exp = await op.cmd('experiment', {
    a: ['1'],
    b: ['2'],
    hypothesis: '提前商品露出',
    window: '7d',
    source: '模拟平台',
    flow: '自然',
  })
  assert(exp.history[0].reasons.includes('投流条件不一致'))
  assert(exp.history[0].reasons.includes('观察窗未到'))
  await update(team, (d) => {
    for (let i = 0; i < 2; i++) tickPublishing(d, Date.now() + 169 * 3600000)
  })
  state = await c.state()
  assert.equal(state.snapshots.length, 9)
  assert(
    state.snapshots
      .filter((x) => x.flow === '投流')
      .every((x) => x.values.adCost > 0),
  )
  for (let v of ['1', '2']) {
    let r = await c.cmd('fastForward', { id: v, window: '7d' })
    assert.equal(r.count, 0)
  }
  let x = state.snapshots.find(
    (x) => x.window === '7d' && x.publication === '1',
  )
  await c.cmd('correct', {
    id: x.id,
    reason: '订单核对',
    values: { orders: 0 },
  })
  await c.cmd(
    'correct',
    { id: x.id, reason: '过时', values: { orders: 1 } },
    422,
  )
  let history = (await op.cmd('recompute', { id: exp.id })).history
  assert.equal(history.length, 2)
  assert(!history[1].autoWeight)
  assert.equal(history[1].status, '不可直接比较')
  assert(!history[1].reasons.includes('观察窗未到'))
  let j = state.jobs.find((j) => j.project === id && j.cost > 0)
  let allocation = await op.cmd('allocate', {
    job: j.id,
    other: note,
    percent: 33,
  })
  assert.equal(
    allocation.items.reduce((v, x) => v + x.amount, 0),
    50,
  )
  await op.cmd('allocate', { job: j.id, other: note, percent: 50 }, 422)
  let later = await plan(c, id, { when: cnTime(Date.now() + 600000) })
  await confirm(c, later)
  await authorize(c, 'A0', '2000-01-01')
  assert.equal(
    (await c.state()).schedules.find((x) => x.id === later.id).status,
    '已暂停',
  )
  let pending = await plan(c, note, { when: cnTime(Date.now() + 600000) })
  await confirm(c, pending)
  let p = state.projects.find((p) => p.id === note)
  await c.cmd('revise', { id: p.id, rev: p.rev })
  await update(team, (d) => tickPublishing(d, Date.now() + 700000))
  state = await c.state()
  assert.equal(
    state.schedules.find((x) => x.id === pending.id).status,
    '已暂停',
  )
  assert.equal(state.publications.length, 2)
  await c.cmd('grant', { id: 'A0', members: [] })
  await op.cmd('querySlot', { id: s.id }, 403)
  assert.equal((await op.state()).experiments.length, 0)
})
