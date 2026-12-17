import fs from 'node:fs'
import { resolve } from 'node:path'
import { hash, valid, find } from './db.mjs'
// Validate immutable bytes again at hand-off boundaries, including manual registrations.
export function attest(d, p) {
  let file,
    checks = {}
  if (p.output) {
    let job = find(d.jobs, p.output)
    valid(
      job.project === p.id && job.status === '完成' && job.files,
      '合成版本无效',
    )
    for (let [name, sha] of Object.entries(job.files)) {
      file = resolve('.local/files', d.id, 'jobs', job.run, 'out', name)
      valid(
        fs.existsSync(file) && hash(fs.readFileSync(file)) === sha,
        '成品已变更，请重新合成',
      )
      checks[name] = sha
    }
  } else if (p.file) {
    let asset = find(d.assets, p.file)
    file = resolve('.local/files', d.id, asset.file)
    valid(
      fs.existsSync(file) && hash(fs.readFileSync(file)) === asset.sha,
      '上传文件已变更',
    )
    checks[asset.file] = asset.sha
  }
  return Object.fromEntries(Object.entries(checks).sort())
}
