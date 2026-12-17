import { seed, start, client, brief, team } from './helpers.mjs'
import { pool, update, day } from '../api/db.mjs'
import { work } from '../workers/queue.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
test('撤权、双人复核、并发预算、过期租约、非成员成品访问', async (t) => {
  let keys = seed(),
    stop = await start()
  t.after(async () => {
    await stop()
    await pool.end()
  })
  let a = await client(keys.林晓),
    maker = await client(keys.周然),
    other = await client(seed('blank').林晓)
  await a.cmd('limit', { limit: 1500, dual: true })
  let {
    ids: [id],
  } = await a.cmd('adopt', brief)
  let p = (await a.state()).projects[0]
  let outcomes = await Promise.allSettled(
    p.parts
      .slice(0, 2)
      .map((s) => a.cmd('candidate', { id, rev: 1, slot: s.id })),
  )
  assert.equal(outcomes.filter((o) => o.status === 'fulfilled').length, 1)
  assert.match(
    outcomes.find((o) => o.status === 'rejected').reason.message,
    /预算不足/,
  )
  await update(team, (d) => {
    d.jobs[0].status = '执行中'
    d.jobs[0].lease = Date.now() - 1
  })
  await work(team)
  assert.equal((await a.state()).jobs[0].status, '完成')
  let j = await a.cmd('render', { id, rev: 1 })
  await work(team)
  await a.cmd('submit', { id, rev: 2 })
  await a.cmd('approve', { id, rev: 3 }, 422)
  let review = await client(keys.陈珂)
  await review.cmd('approve', { id, rev: 3 })
  let path = 'output/' + j.id + '/delivery.zip'
  await other(path, undefined, 403)
  await maker(path, undefined, 403)
  await a.cmd('rights', { id: p.parts[0].asset })
  await a(path, undefined, 422)
  await a.cmd('rights', { id: p.parts[0].asset })
  await a(path)
  let job = (await a.state()).jobs.find((x) => x.id === j.id)
  let zip = '.local/files/' + team + '/jobs/' + job.run + '/out/delivery.zip'
  fs.appendFileSync(zip, 'changed')
  await a(path, undefined, 422)
  let release = (await a.state()).releases[0].id
  await a.cmd(
    'publish',
    { id, rev: 4, release, external: 'bad', time: '2026-12-10' },
    422,
  )
  await a('upload?name=broken', Buffer.from('bad-file'), 422)
})
