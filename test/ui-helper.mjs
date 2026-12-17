import { chromium } from 'playwright'
import { start, base, seed, client } from './helpers.mjs'
import assert from 'node:assert/strict'
export async function exercise(fn) {
  const keys = seed(),
    stop = await start(),
    browser = await chromium.launch({ channel: 'chrome' }),
    p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
    errors = []
  p.on('pageerror', (e) => errors.push(e.message))
  p.setDefaultTimeout(5500)
  let button = (n) => p.getByRole('button', { name: n, exact: true }).first(),
    click = (n) => button(n).click(),
    field = (k) => p.locator('[name="' + k + '"]').first(),
    wait = (n) =>
      p
        .getByText(n, { exact: typeof n === 'string' })
        .first()
        .waitFor()
  try {
    let a = await client(keys.林晓)
    await p.goto(base)
    await field('key').fill(keys.林晓)
    await click('进入拾光')
    await wait('你好，林晓')
    await fn({
      a,
      p,
      click,
      button,
      field,
      wait,
      shot: (n) => p.screenshot({ path: 'docs/' + n + '.png' }),
    })
    assert.deepEqual(errors, [])
  } catch (e) {
    console.error(errors, (await p.locator('body').innerText()).slice(-480))
    throw e
  } finally {
    await browser.close()
    await stop()
  }
}
