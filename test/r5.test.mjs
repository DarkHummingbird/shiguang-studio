import { seed, start, client, brief } from './helpers.mjs'
import { compare, themes } from '../apps/web/insights.ts'
import { unzipSync } from 'fflate'
import assert from 'node:assert/strict'
import test from 'node:test'
import fs from 'node:fs'
test('P1-01 分平台样本、独立变体、脚本与权限、批量图逐格失效', async (t) => {
  let k = seed(),
    stop = await start()
  t.after(stop)
  let c = await client(k.林晓),
    op = await client(k.韩宁),
    r = await client(k.陈珂)
  let d = await c.state(),
    groups = compare(d, ['C0', 'C1', 'C2'], 30)
  assert.equal(groups.length, 2)
  assert(
    groups.every((g) =>
      g.rows.every((x) => x.works.every((w) => w.platform === g.platform)),
    ),
  )
  assert(themes(d, 30, '小红书').length > 0)
  let mock = {
    works: [1, 3, 8, 20].map((v, i) => ({
      time: '2026-12-17',
      platform: '抖音',
      author: i ? 'b' : 'a',
      interactions24h: v,
    })),
    watch: [
      { id: 'a', platform: '抖音', name: 'a' },
      { id: 'b', platform: '抖音', name: 'b' },
    ],
    products: [],
  }
  assert.deepEqual(
    compare(mock, ['a', 'b'], 7)[0].rows.map((x) => [x.n, x.median]),
    [
      [1, 1],
      [3, 8],
    ],
  )
  let q = await op.cmd('ask', { query: '咖啡' })
  await op.cmd('monitor', { id: q.id, on: true })
  let {
    ids: [id, note],
  } = await op.cmd('adopt', {
    ...brief,
    accounts: ['A0', 'A1'],
    mode: '双人广告',
  })
  await op.cmd('variant', { id, variant: 'B', angle: '问题前置' })
  await op.cmd('moveDue', { id, rev: 1, due: '2026-12-28' })
  let video = await op.cmd('adopt', {
    ...brief,
    accounts: ['A1'],
    mode: '视频笔记',
  })
  d = await c.state()
  assert.equal(d.projects.find((p) => p.id === video.ids[0]).format, '视频')
  assert.equal(d.projects.find((p) => p.id === note).rev, 1)
  assert.equal(d.projects.find((p) => p.id === id).parts[1].kind, '乙 · 展示')
  let asset = await c(
    'upload?name=sample',
    fs.readFileSync('.local/sample/1/out/video.mp4'),
  )
  await c.cmd('attach', { id, rev: 2, asset: asset.id })
  await c.cmd('submit', { id, rev: 3 })
  await r.cmd('approve', { id, rev: 4 })
  let script = await c.cmd('shareScript', { id })
  await c.cmd('adopt', { ...brief, variant: '复用', script: script.id })
  await c.cmd('grant', { id: 'A0', members: ['U3'] })
  assert(!(await op.state()).projects.some((p) => p.account === 'A0'))
  await op.cmd('adopt', brief, 403)
  await op.cmd('mapping', { id: 'G1-S1', code: 'sku-1', platform: '抖音' })
  await op.cmd('mapping', { id: 'G1-S2', code: 'sku-1', platform: '抖音' }, 422)
  let sheet = await op.cmd('template', {
    template: '价格卡',
    skus: ['G1-S1', 'G1-S2'],
  })
  let cells = (await c.state()).sheets[0].cells
  await op.cmd(
    'sheetReview',
    { id: sheet.id, cell: cells[0].id, ok: true },
    403,
  )
  for (let item of cells)
    await r.cmd('sheetReview', { id: sheet.id, cell: item.id, ok: true })
  await c.cmd('rights', { id: cells[0].asset })
  let out = unzipSync(
    new Uint8Array(await op('sheet/' + sheet.id + '/download')),
  )
  assert.deepEqual(
    Object.keys(out).filter((n) => n.endsWith('.png')),
    ['G1-S2-价格卡.png'],
  )
  assert((await op('similar/' + cells[1].asset)).length)
})
