import { seed, start, client, brief } from './helpers.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
test('R1 · P0-12 / restart / idempotency / upload through analytics', async (t) => {
  let keys = seed(),
    stop = await start()
  t.after(() => stop())
  let op = await client(keys.韩宁),
    maker = await client(keys.周然),
    review = await client(keys.陈珂),
    other = await client(seed('blank').林晓)
  let result = await op.cmd('adopt', brief, 200, 'one'),
    id = result.ids[0]
  assert.deepEqual(await op.cmd('adopt', brief, 200, 'one'), result)
  await op.cmd('adopt', { ...brief, owner: 'U1' }, 409, 'one')
  await other('state?project=' + id, undefined, 403)
  await maker('report', undefined, 403)
  assert((await other.state()).events.some((e) => e.action === '拒绝访问'))
  let a = await maker(
    'upload?name=sample',
    fs.readFileSync('.local/sample/1/out/video.mp4'),
  )
  await other('file/' + a.id, undefined, 403)
  await maker.cmd('attach', { id, rev: 1, asset: a.id })
  await maker.cmd('submit', { id, rev: 2 })
  await maker.cmd('approve', { id, rev: 3 }, 403)
  await review.cmd('approve', { id, rev: 3 })
  let release = (await op.state()).releases[0].id
  await op.cmd('publish', {
    release,
    id,
    rev: 4,
    external: 'DY1',
    time: '2026-12-14T12:00',
  })
  await op.cmd('metric', { id: 1, window: '24h', orders: 0 })
  await stop()
  stop = await start()
  let d = await op.state()
  assert.equal(d.snapshots[0].values.orders, 0)
  assert.equal(d.projects.length, 1)
  assert.equal(d.projects[0].topic, 'T1')
  assert.equal(
    (await client(keys.林晓).then((c) => c.state())).events.filter(
      (x) => x.action === '拒绝访问',
    ).length,
    2,
  )
})
