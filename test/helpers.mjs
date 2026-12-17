import { readFileSync } from 'node:fs'
import { spawn, execFileSync } from 'node:child_process'
import { once } from 'node:events'
import assert from 'node:assert/strict'
export const port = 21000 + (process.pid % 20000),
  base = 'http://127.0.0.1:' + port,
  team = 'qa' + process.pid + 'x' + Date.now()
export function seed(t = team) {
  if (t === 'blank') return JSON.parse(readFileSync('.local/login.json'))[t]
  execFileSync('node', ['scripts/init.mjs', t])
  return JSON.parse(readFileSync('.local/' + t + '.json'))[t]
}
export async function start() {
  const child = spawn('node', ['api/server.mjs'], {
    env: { ...process.env, PORT: port },
    stdio: ['ignore', 'pipe', 'inherit'],
  })
  await once(child.stdout, 'data')
  return async () => {
    child.kill()
    await once(child, 'exit')
  }
}
export async function client(key) {
  let cookie = ''
  async function call(path, body, status = 200, id = crypto.randomUUID()) {
    let r = await fetch(base + '/api/' + path, {
      method: body ? 'POST' : 'GET',
      headers: {
        cookie,
        'X-Studio': '1',
        'Content-Type': Buffer.isBuffer(body)
          ? 'application/octet-stream'
          : 'application/json',
        'Idempotency-Key': id,
      },
      body: Buffer.isBuffer(body) ? body : JSON.stringify(body),
    })
    if (r.headers.get('set-cookie'))
      cookie = r.headers.get('set-cookie').split(';')[0]
    if (r.status !== status)
      assert.fail(
        path +
          ' ' +
          r.status +
          ' wanted ' +
          status +
          ' ' +
          (await r.text()).slice(0, 180),
      )
    return r.headers.get('content-type')?.includes('json')
      ? r.json()
      : r.arrayBuffer()
  }
  await call('login', { key })
  return Object.assign(call, {
    cmd: (action, b, status, id) =>
      call('command', { ...b, action }, status, id),
    state: () => call('state'),
  })
}
export const brief = {
  topic: 'T1',
  accounts: ['A0'],
  owner: 'U2',
  budget: 10000,
  due: '2026-12-21',
}
