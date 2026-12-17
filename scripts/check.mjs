import { execFileSync } from 'node:child_process'
import { readdirSync, existsSync } from 'node:fs'
for (let d of ['api', 'workers', 'scripts', 'test'])
  for (let file of readdirSync(d, { recursive: true }))
    if (file.endsWith('.mjs')) execFileSync('node', ['--check', d + '/' + file])
for (let cmd of ['ffmpeg', 'ffprobe', 'initdb', 'pg_ctl', 'python3'])
  execFileSync('which', [cmd])
for (let file of [
  'fixtures/fixture.json',
  'fixtures/voice.m4a',
  'apps/web/atlas.jpg',
  'workers/media/concat_media.py',
  'docs/qwen-showrunner-MIT.txt',
])
  if (!existsSync(file)) throw Error('缺少 ' + file)
console.log('源码、依赖与本地工具检查通过')
