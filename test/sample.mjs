import { render } from '../workers/media/render.mjs'
import sharp from 'sharp'
import { mkdirSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
let base = '.local/sample'
mkdirSync(base, { recursive: true })
let assets = []
for (let i of [0, 4, 8, 10]) {
  let file = i + '.png'
  await sharp('apps/web/atlas.jpg')
    .extract({
      left: (i % 4) * 400,
      top: Math.floor(i / 4) * 400,
      width: 400,
      height: 400,
    })
    .toFile(base + '/' + file)
  assets.push({ id: i, file, type: 'image' })
}
let p = {
  format: '视频',
  title: '白衬衫沾上咖啡',
  body: '只作合成测试',
  parts: [0, 4, 8].map((asset, i) => ({
    asset,
    text: ['白衬衫沾上咖啡', '先看面料说明', '局部预处理'][i],
    ms: 3000,
  })),
}
for (let i of [1, 2]) {
  p.parts[2].asset = i === 1 ? 8 : 10
  await render(base + '/' + i, p, assets, base)
}
let frames = (i) =>
  execFileSync('ffmpeg', [
    '-v',
    'error',
    '-i',
    base + '/' + i + '/out/video.mp4',
    '-map',
    '0:v',
    '-f',
    'framemd5',
    '-',
  ])
    .toString()
    .split('\n')
    .filter((x) => x.startsWith('0,'))
let a = frames(1),
  b = frames(2)
assert.equal(a.length, 225)
assert.deepEqual(a.slice(0, 150), b.slice(0, 150))
assert.notDeepEqual(a.slice(150), b.slice(150))
await render(base + '/note', { ...p, format: '图文' }, assets, base)
console.log('视频 225 帧，前 150 帧一致，最后 75 帧序列改变，PNG 完成')
