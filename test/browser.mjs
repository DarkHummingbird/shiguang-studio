import { seed, start, base } from './helpers.mjs'
import { chromium } from 'playwright'
import assert from 'node:assert/strict'
let keys = seed(),
  stop = await start(),
  browser = await chromium.launch({ channel: 'chrome', headless: true })
try {
  const page = await browser.newPage({
      viewport: { width: 1440, height: 960 },
    }),
    errors = []
  page.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  page.setDefaultTimeout(6000)
  const btn = (n) => page.getByRole('button', { name: n, exact: true }).first(),
    click = (n) => btn(n).click(),
    fill = (k, v) => page.locator('[name="' + k + '"]').fill(v),
    shot = (n) => page.screenshot({ path: 'docs/' + n + '.png' })
  async function login(name) {
    await fill('key', keys[name])
    await click('进入拾光')
    await btn('切换身份').waitFor()
  }
  await page.goto(base)
  await login('韩宁')
  await shot('R1-home')
  await click('采用建稿')
  await click('确认并建稿')
  await btn('打开').waitFor()
  await click('切换身份')
  await login('周然')
  await click('创作中心')
  await click('打开')
  await page
    .locator('input[type=file]')
    .first()
    .setInputFiles('.local/sample/1/out/video.mp4')
  await click('送审')
  await click('锁定并送审')
  await page.getByText('V1 · 待审核', { exact: true }).waitFor()
  await click('切换身份')
  await login('陈珂')
  await click('审核与发布')
  await click('打开')
  await click('审核通过')
  await page.getByText('V1 · 已通过', { exact: true }).waitFor()
  await click('切换身份')
  await login('韩宁')
  await click('审核与发布')
  await click('打开')
  await click('登记发布')
  await fill('external', 'DY-QA')
  await click('保存记录')
  await click('回填')
  await fill('views', '1080')
  await fill('orders', '0')
  await click('保存快照')
  await page.getByText(/浏览 1080/).waitFor()
  await page.reload()
  await page.getByText(/浏览 1080/).waitFor()
  await shot('R1-result')
  await click('追溯项目')
  await click('查看来源')
  await page
    .getByRole('dialog')
    .getByText(/白衬衫/)
    .first()
    .waitFor()
  assert.deepEqual(errors, [])
  console.log('Chrome R1 PASS')
} finally {
  await browser.close()
  await stop()
}
