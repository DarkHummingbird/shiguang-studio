import assert from 'node:assert/strict'
import test from 'node:test'
import { cohort, rehearsal } from '../api/pilot.mjs'
import { publishing, tickPublishing } from '../api/publishing.mjs'
import { fixtureChannel } from '../api/sandbox.mjs'
import { uid } from '../api/db.mjs'
test('试点样例与正式记录隔离，基线两周、试用四周', () => {
  let { before, after } = rehearsal()
  assert.equal(before.weeks, 2)
  assert.equal(after.weeks, 4)
  assert.throws(() => cohort([{ environment: 'real' }]), /只接受样例/)
})
test('模拟迟到回执定时核对，重启重放不重发、不重复回收', () => {
  let s = {
    account: 'A0',
    id: uid(),
    request: uid(),
    release: 'R',
    behavior: '超时后成功',
    status: '待核对',
    next: 1,
  }
  let d = {
    settings: { mode: 'fixture' },
    receipts: [],
    schedules: [s],
    publications: [],
    snapshots: [],
    accounts: [
      { id: 'A0', authorization: { enabled: true, until: '2099-08-01' } },
    ],
  }
  assert.equal(fixtureChannel.publish(d, s, Date.now()).status, 'unknown')
  let copy = structuredClone(d)
  for (let i = 0; i < 3; i++) tickPublishing(copy, Date.now() + 200 * 3600000)
  assert.equal(copy.publications.length, 1)
  assert.equal(copy.receipts.length, 1)
  assert.equal(copy.receipts[0].queries, 1)
  assert.equal(copy.snapshots.length, 3)
  assert.throws(
    () =>
      fixtureChannel.publish(
        { ...d, settings: { mode: 'execute' } },
        s,
        Date.now(),
      ),
    /禁止执行/,
  )
})
test('审核样本须同账号同口径，每组五条前只观察', () => {
  let d = {
    experiments: [],
    accounts: [{ id: 'A0' }],
    publications: [],
    versions: [{ id: 'V', draft: { sku: 'S', format: '图文' } }],
    releases: [{ id: 'R', version: 'V' }],
    snapshots: [],
  }
  for (let i = 0; i < 10; i++) {
    let id = String(i)
    d.publications.push({
      id,
      account: 'A0',
      release: 'R',
      time: '2026-11-01T08:00',
    })
    d.snapshots.push({
      id,
      publication: id,
      source: '人工',
      flow: '自然',
      window: '7d',
      values: { clicks: i, exposure: 100 },
      revision: 1,
    })
  }
  let u = { role: '负责人' },
    b = {
      action: 'experiment',
      hypothesis: '测试商品曝光',
      source: '人工',
      window: '7d',
      flow: '自然',
      a: ['0'],
      b: ['1'],
    }
  assert.equal(publishing(d, u, b).history[0].status, '样本不足，仅观察')
  let result = publishing(d, u, {
    ...b,
    a: ['0', '1', '2', '3', '4'],
    b: ['5', '6', '7', '8', '9'],
  }).history[0]
  assert.equal(result.status, '待人工复核')
  assert.equal(result.sets[0].rate, 0.02)
  assert.equal(result.autoWeight, false)
})
