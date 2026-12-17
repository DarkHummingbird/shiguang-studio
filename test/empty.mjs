import { seed, start, base } from './helpers.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
let empty = 'empty' + Date.now(),
  keys = seed(empty),
  stop = await start(),
  browser = await chromium.launch({ channel: 'chrome' }),
  worker = spawn('node', ['workers/queue.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, TEST_SPACE: empty },
  })
const p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
  errors = []
try {
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  p.setDefaultTimeout(8000)
  let btn = (n) => p.getByRole('button', { name: n, exact: true }).first(),
    click = (n) => btn(n).click(),
    fill = (k, v) => p.locator('[name="' + k + '"]').fill(v),
    wait = (n) => p.getByText(n, { exact: true }).first().waitFor()
  await p.goto(base + '/#login/' + keys.林晓)
  await click('系统设置')
  await click('添加运营账号')
  await fill('name', '新账号')
  await p.locator('dialog .pri').click()
  await wait('抖音 · 新账号')
  await click('商品中心')
  await click('添加商品')
  await fill('name', '白色毛巾')
  await fill('code', 'T-01')
  await fill('fact', '棉质')
  await fill('proof', '水洗标')
  await p.locator('dialog .pri').click()
  await btn('直接创作').waitFor()
  await click('素材中心')
  await click('上传素材')
  await p.locator('[name=media]').setInputFiles('.local/sample/0.png')
  await p.locator('select[name=sku]').selectOption({ index: 1 })
  await p.locator('dialog .pri').click()
  await wait('0.png')
  await click('商品中心')
  await click('编辑证据')
  await click('更新证据')
  await click('直接创作')
  await fill('title', '毛巾使用指南')
  await click('保存选题')
  await click('采用建稿')
  await click('确认并建稿')
  await click('打开')
  await click('合成视频')
  await click('送审')
  await click('锁定并送审')
  await click('审核通过')
  await click('登记发布')
  await fill('external', 'QA-empty')
  await click('保存记录')
  await click('回填')
  await fill('orders', '0')
  await click('保存快照')
  await p.getByText(/订单 0/).waitFor()
  await click('追溯项目')
  await click('查看来源')
  await p.getByRole('dialog').getByText('毛巾使用指南').waitFor()
  assert.deepEqual(errors, [])
  console.log('Chrome blank PASS')
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-450))
  throw e
} finally {
  worker.kill()
  await browser.close()
  await stop()
}
