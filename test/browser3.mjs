import { seed, start, base, team } from './helpers.mjs'
import { chromium } from 'playwright'
import { spawn } from 'node:child_process'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { unzipSync } from 'fflate'
let keys = seed(),
  stop = await start(),
  browser = await chromium.launch({ channel: 'chrome' }),
  worker = spawn('node', ['workers/queue.mjs'], {
    stdio: 'inherit',
    env: { ...process.env, TEST_SPACE: team },
  })
const p = await browser.newPage({ viewport: { width: 1440, height: 960 } }),
  errors = []
try {
  p.on('pageerror', (e) => {
    console.log(e.message)
    errors.push(e.message)
  })
  p.setDefaultTimeout(12000)
  let btn = (n) => p.getByRole('button', { name: n, exact: true }).first(),
    click = (n) => btn(n).click(),
    fill = (k, v) => p.locator('[name="' + k + '"]').fill(v),
    shot = (n) => p.screenshot({ path: 'docs/R3-' + n + '.png' }),
    wait = (n) => p.getByText(n, { exact: true }).first().waitFor()
  await p.goto(base)
  await fill('key', keys.林晓)
  await click('进入拾光')
  await click('采用建稿')
  await p.getByLabel('小红书 · 日常研究所').check()
  await click('确认并建稿')
  const project = async (n) => {
    await click('创作中心')
    await p
      .locator('.line')
      .filter({ hasText: n })
      .getByRole('button', { name: '打开' })
      .click()
  }
  await project('抖音')
  await click('合成视频')
  await btn('送审').waitFor()
  await p
    .locator('video')
    .first()
    .evaluate(async (v) => {
      v.muted = true
      await v.play()
    })
  await p.waitForFunction(
    () => document.querySelector('video').currentTime > 0.4,
  )
  await shot('video')
  await click('送审')
  await click('锁定并送审')
  await click('批注退回')
  await fill('note', '第 3 镜 · 补充说明')
  await click('确认退回')
  await wait('V2 · 已退回')
  await p.getByRole('button', { name: /第 3 镜/ }).click()
  await p.getByLabel('镜头字幕').fill('使用前先阅读说明')
  await click('保存修改')
  await click('合成视频')
  await click('送审')
  await fill('response', '已更新第 3 镜')
  await click('锁定并送审')
  await click('审核通过')
  await wait('V2 · 已通过')
  let [video] = await Promise.all([
    p.waitForEvent('download'),
    p.getByText('下载交付包 ZIP').first().click(),
  ])
  fs.mkdirSync('.local/交付样例', { recursive: true })
  let zip = fs.readFileSync(await video.path()),
    bundle = unzipSync(zip)
  assert(bundle['captions.srt'] && bundle['video.mp4'] && bundle['cover.png'])
  fs.writeFileSync('.local/交付样例/抖音视频V2.zip', zip)
  fs.writeFileSync('.local/交付样例/抖音视频V2.mp4', bundle['video.mp4'])
  for (let n of ['DY-QA-01', 'DY-QA-02']) {
    await click('登记发布')
    await fill('external', n)
    await click('保存记录')
    await btn('回填').waitFor()
    if (n.endsWith('1')) await project('抖音')
  }
  await click('导入 CSV')
  await p
    .locator('dialog input[type=file]')
    .setInputFiles('fixtures/效果回填.csv')
  await click('预览与校验')
  await click('确认导入 4 条')
  await p
    .getByText(/订单 0/)
    .first()
    .waitFor()
  await shot('csv')
  await click('创建对照选题')
  await click('保存对照选题')
  await p
    .getByText(/对照发布/)
    .first()
    .waitFor()
  await project('小红书')
  await click('生成图文包')
  await click('送审')
  await click('锁定并送审')
  await click('审核通过')
  await wait('V1 · 已通过')
  await shot('note')
  let [download] = await Promise.all([
    p.waitForEvent('download'),
    p.getByText('下载交付包 ZIP').first().click(),
  ])
  assert(fs.statSync(await download.path()).size > 1000)
  let note = fs.readFileSync(await download.path()),
    pages = unzipSync(note)
  assert.deepEqual(
    Object.keys(pages).filter((x) => x.endsWith('.png')),
    ['01.png', '02.png', '03.png'],
  )
  fs.writeFileSync('.local/交付样例/小红书图文V1.zip', note)
  assert.deepEqual(errors, [])
  console.log('Chrome R3 PASS')
} catch (e) {
  console.log((await p.locator('body').innerText()).slice(-500))
  throw e
} finally {
  worker.kill()
  await browser.close()
  await stop()
}
