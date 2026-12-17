import { brief } from './helpers.mjs'
import { work } from '../workers/queue.mjs'
import { team } from './helpers.mjs'
import assert from 'node:assert/strict'
export async function prepare(c, approve = true) {
  let { ids } = await c.cmd('adopt', { ...brief, accounts: ['A0', 'A1'] })
  for (let id of ids) {
    await c.cmd('model', { id, rev: 1, kind: '文本策划', quote: 50 })
    await c.cmd('render', { id, rev: 1 })
    await work(team)
    let p = (await c.state()).projects.find((p) => p.id === id)
    assert(p.output)
    await c.cmd('submit', { id, rev: p.rev })
    if (approve) await c.cmd('approve', { id, rev: p.rev + 1 })
  }
  return ids.map((id) => ({ id }))
}
export const cnTime = (ms) => new Date(ms + 28800000).toISOString().slice(0, 16)
export async function authorize(c, id, until = '2028-12-31') {
  return c.cmd('authorize', { id, enabled: true, until })
}
export async function plan(c, id, changes = {}, status = 200) {
  let p = (await c.state()).projects.find((p) => p.id === id)
  let s = await c.cmd(
    'schedule',
    { id, release: p.release, behavior: '成功', when: '立即', ...changes },
    status,
  )
  if (status === 200)
    return (await c.state()).schedules.find((x) => x.id === s.id)
}
export async function confirm(c, s, status = 200) {
  return c.cmd('confirmSlot', { id: s.id, digest: s.digest }, status)
}
