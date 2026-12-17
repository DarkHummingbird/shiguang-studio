import { seed, start, client, brief } from './helpers.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
test('R4 只读分页、字段、过期、MCP、试点与模拟结算', async (t) => {
  let k = seed(),
    stop = await start()
  t.after(stop)
  let c = await client(k.林晓),
    op = await client(k.韩宁)
  let cfg = {
    id: 'F0',
    mode: 'fixture',
    quota: 2,
    until: '2028-12-31',
    metrics: false,
  }
  await op.cmd('connection', cfg, 403)
  await c.cmd('connection', { ...cfg, mode: 'execute' }, 422)
  await c.cmd('connection', cfg)
  for (let i = 0; i < 2; i++) {
    let r = await c.cmd('readPage', { id: 'F0', page: 0 })
    assert.equal(r.items.length, 4)
    assert(
      r.items.every((w) => !w.interactions24h && w.original !== w.provider),
    )
  }
  assert.equal((await c.state()).works.length, 304)
  await c.cmd('readPage', { id: 'F0', page: 1 }, 422)
  await c.cmd('connection', { ...cfg, id: 'F3', until: '2000-01-01' })
  await op.cmd('ask', { query: '咖啡' }, 422)
  await c.cmd('connection', { ...cfg, id: 'F3', metrics: true })
  assert(
    (await op.cmd('ask', { query: '咖啡', minimum: 3 })).items.some(
      (w) => w.id === 'W1',
    ),
  )
  let {
    ids: [id],
  } = await c.cmd('adopt', brief)
  await c.cmd('pilot', { account: 'A1' })
  let input = { id, rev: 1, kind: '文本策划', quote: 50 }
  await op.cmd('model', input, 422)
  await c.cmd('pilot', { account: 'A0' })
  for (let [kind, quote] of Object.entries({
    文本策划: 50,
    视频理解: 100,
    图片: 200,
    视频: 500,
    声音: 100,
  })) {
    let job = await c.cmd(
      'model',
      { ...input, kind, quote },
      200,
      encodeURIComponent(kind),
    )
    await c.cmd(
      'model',
      { ...input, kind, quote },
      200,
      encodeURIComponent(kind),
    )
    await c.cmd('reconcile', { job: job.id })
  }
  let d = await c.state()
  assert.equal(d.jobs.length, 5)
  assert.equal(d.ledger.filter((l) => l.type === '结算').length, 5)
  let job = d.jobs.find((j) => j.model === '文本策划').id
  await op.cmd('applyModel', { job })
  await op.cmd('applyModel', { job }, 422)
  assert((await c.cmd('evaluate', {})).rows.every(([, a, b]) => a === b))
})
