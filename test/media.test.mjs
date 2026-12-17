import test from 'node:test'
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import { render } from '../workers/media/render.mjs'
import { upload, probe } from '../api/files.mjs'
import assert from 'node:assert/strict'
import { cell } from '../api/production.mjs'
import { allowed } from '../api/core.mjs'
test('混合帧率与静音输入、损坏片段、款式 1 / 10 与按格摘要', async () => {
  let dir = '.local/mixed'
  fs.mkdirSync(dir, { recursive: true })
  let assets = [24, 30, 50].map((fps, i) => {
    let file = i + '.mp4'
    execFileSync('ffmpeg', [
      '-v',
      'error',
      '-y',
      '-f',
      'lavfi',
      '-i',
      'color=c=orange:s=160x240:r=' + fps,
      '-t',
      '1',
      '-an',
      '-c:v',
      'libx264',
      dir + '/' + file,
    ])
    return { id: i, type: 'video', file }
  })
  let p = {
    title: '测试',
    format: '视频',
    sku: '1',
    fact: { name: '款式 1', rev: 1 },
    parts: assets.map((a) => ({
      asset: a.id,
      ms: 1000,
      text: '第 ' + a.id + ' 镜',
    })),
  }
  await render(dir, p, assets, dir)
  let info = probe(dir + '/out/video.mp4')
  assert.equal(info.streams[0].nb_frames, '75')
  assert.equal(info.streams[1].codec_name, 'aac')
  assert.equal(info.streams[2].codec_name, 'mov_text')
  assert.throws(
    () => upload({ team: 'blank' }, Buffer.from('broken'), {}),
    /无法读取/,
  )
  let a = {
      id: 'x',
      right: '自有',
      platform: '全部',
      until: '2099-01-01',
      sku: '10',
    },
    b = { ...a, id: 'y', sku: '1' }
  for (let rows of [
    [a, b],
    [b, a],
  ])
    assert.deepEqual(
      rows.filter((x) => allowed(x, p)),
      [b],
    )
  assert(!allowed({ ...b, until: '2020-01-01' }, p))
  assert(!allowed({ ...b, right: '仅分析' }, p))
  let digest = cell(p, p.parts[0], a)
  assert.notEqual(
    cell({ ...p, fact: { ...p.fact, rev: 2 } }, p.parts[0], a),
    digest,
  )
  assert.notEqual(cell(p, p.parts[0], { ...a, sha: 'changed' }), digest)
})
