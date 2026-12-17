import { seed, start, client, brief, team } from './helpers.mjs'
import { work } from '../workers/queue.mjs'
import { pool } from '../api/db.mjs'
import { budget, cell } from '../api/production.mjs'
import { unzipSync } from 'fflate'
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
test('P0-07,08,09,10,11,14 · production and revisions', async (t) => {
  const keys = seed(),
    stop = await start()
  t.after(async () => {
    await stop()
    await pool.end()
  })
  let a = await client(keys.林晓),
    b = await client(keys.周然)
  await a.cmd('limit', { limit: 10000, dual: true })
  await a.cmd('decision', { id: 'T1', state: '跳过' })
  await a.cmd('decision', { id: 'T1', state: '候选' })
  assert.equal(
    (await a.state()).topics.find((t) => t.id === 'T1').status,
    '候选',
  )
  let {
    ids: [video, note],
  } = await a.cmd('adopt', { ...brief, accounts: ['A0', 'A1'] })
  const project = async (id) =>
    (await a.state()).projects.find((x) => x.id === id)
  async function command(id, action, body = {}, status = 200, who = a) {
    let p = await project(id)
    return who.cmd(action, { id, rev: p.rev, ...body }, status)
  }
  let p = await project(video),
    slot = p.parts[2].id
  for (let i = 0; i < 4; i++) {
    await command(video, 'candidate', { slot })
    await work(team)
  }
  let hold = await command(video, 'candidate', { slot, mode: '超时' })
  await work(team)
  assert.equal(budget(await a.state()).free, 1000)
  await command(video, 'candidate', { slot: p.parts[0].id }, 422)
  for (let i = 0; i < 2; i++) await command(video, 'query', { job: hold.id })
  assert.equal(budget(await a.state()).free, 1800)
  let cancel = await command(video, 'candidate', { slot })
  await command(video, 'cancel', { job: cancel.id })
  let fail = await command(video, 'candidate', { slot, mode: '失败' })
  await work(team)
  await command(video, 'again', { job: fail.id })
  await work(team)
  assert.equal(budget(await a.state()).free, 300)
  for (let [id, index] of [
    [video, 2],
    [note, 1],
  ]) {
    let j = await command(id, 'render')
    await work(team)
    let old = await project(id)
    assert.equal(
      old.output,
      j.id,
      JSON.stringify((await a.state()).jobs.find((x) => x.id === j.id)),
    )
    await a('output/' + j.id + '/delivery.zip', undefined, 403)
    await command(id, 'submit', {}, 200, b)
    await command(id, 'reject', { note: '调整第 ' + (index + 1) + ' 处' })
    let fresh = await project(id)
    fresh.parts[index].text = '请先在隐蔽处测试'
    let changed = await command(id, 'save', {
      title: fresh.title,
      body: fresh.body,
      parts: fresh.parts,
    })
    assert.deepEqual(
      changed.parts.map((s) => s.rev),
      index === 2 ? [1, 1, 2] : [1, 2, 1],
    )
    await a.cmd('save', { id, rev: fresh.rev }, 409)
    let next = await command(id, 'render')
    await work(team)
    assert.notEqual(next.id, j.id)
    await command(id, 'submit', { response: '已修改' }, 200, b)
    await command(id, 'approve')
    let files = unzipSync(
      new Uint8Array(await a('output/' + next.id + '/delivery.zip')),
    )
    assert(files[id === video ? 'video.mp4' : '03.png'])
    assert(files['manifest.json'])
    if (id === video) assert.equal((await project(note)).v, 1)
    else {
      let before = (await a.state()).jobs.find((x) => x.id === j.id).files,
        after = (await a.state()).jobs.find((x) => x.id === next.id).files
      assert.equal(before['01.png'], after['01.png'])
      assert.notEqual(before['02.png'], after['02.png'])
      assert.equal(before['03.png'], after['03.png'])
    }
  }
  let release = (await project(video)).release
  for (let external of ['aa', 'bb', 'aa'])
    await command(video, 'publish', {
      release,
      external,
      time: '2026-12-13T10:00',
    })
  let csv =
    fs.readFileSync('fixtures/效果回填.csv', 'utf8').trim() +
    '\n9,7d,1,1,1,1\n1,2h,-1,1,0,0\n,7d,1,1,0,0'
  let preview = await a.cmd('csv', { csv })
  assert.equal(preview.count, 4)
  assert.equal(preview.rows.filter((x) => x.error).length, 3)
  let imported = await a.cmd('csv', { csv, save: true, digest: preview.digest })
  assert.equal((await a.cmd('csv', { csv })).count, 0)
  let d = await a.state()
  assert.equal(d.publications.length, 2)
  assert.equal(d.snapshots.length, 4)
  assert(d.snapshots.some((x) => x.values.orders === 0))
  let corrected = 'id,window,views,likes,clicks,orders\n2,24h,,300,100,1',
    rev = await a.cmd('csv', { csv: corrected })
  assert.equal(rev.rows[0].values.views, 8400)
  await a.cmd('csv', { csv: corrected, save: true, digest: rev.digest })
  await a.cmd('metric', { id: '2', window: '24h', orders: 3 })
  await a.cmd('withdraw', { batch: imported.batch })
  assert.equal(
    (await a.state()).snapshots.filter((x) => !x.withdrawn).length,
    2,
  )
  let t1 = d.topics.find((t) => t.id === 'T1')
  await a.cmd('topic', {
    title: '实验',
    reason: '提前商品展示',
    parent: '1',
    works: t1.works,
    sku: t1.sku,
  })
  let direct = await a.cmd('topic', {
    title: '直创',
    reason: '无来源',
    sku: t1.sku,
  })
  await a.cmd('adopt', { ...brief, topic: direct.id })
  assert.equal(
    (await a.state()).topics.find((x) => x.parent === '1').hypothesis,
    '提前商品展示',
  )
  await command(video, 'revise')
  assert.equal((await a.state()).publications[0].release, release)
})
