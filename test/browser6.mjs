import { exercise } from './ui-helper.mjs'
import { prepare } from './channel-helper.mjs'
import assert from 'node:assert/strict'
import { pool } from '../api/db.mjs'
try {
  await exercise(async ({ a, p, click, field, wait, shot }) => {
    await prepare(a, false)
    await p.setViewportSize({ width: 390, height: 844 })
    await p.reload()
    await click('菜单')
    await click('审核与发布')
    await click('移动审片')
    await wait('通过此版')
    await p.waitForFunction(
      () =>
        Array.from(document.images).every(
          (i) => i.complete && i.naturalWidth > 0,
        ) &&
        Array.from(document.querySelectorAll('video')).every(
          (v) => v.readyState >= 2,
        ),
    )
    assert(await p.evaluate(() => document.documentElement.scrollWidth <= 390))
    await p
      .locator('video')
      .first()
      .evaluate(async (video) => {
        video.muted = true
        await video.play()
      })
    await p.waitForFunction(
      () => document.querySelector('video').currentTime > 0.75,
    )
    await p
      .locator('video')
      .first()
      .evaluate((video) => video.pause())
    await p
      .locator('article section')
      .filter({ has: p.locator('video') })
      .screenshot({ path: 'docs/R6-移动审片.png' })
    await click('通过此版')
    await p.waitForFunction(
      () =>
        Array.from(document.querySelectorAll('button')).filter(
          (x) => x.innerText === '通过此版',
        ).length === 1,
    )
    await click('通过此版')
    await wait('暂无待审作品')
    await p.setViewportSize({ width: 1440, height: 960 })
    await click('系统设置')
    await click('平台授权')
    for (let i = 1; i <= 2; i++) {
      await click('模拟授权')
      await click('确认模拟授权')
      await p.waitForFunction(
        (n) =>
          Array.from(document.querySelectorAll('button')).filter(
            (x) => x.innerText === '重新授权',
          ).length === n,
        i,
      )
    }
    await click('审核与发布')
    await click('发布日历')
    for (let [index, platform] of ['抖音', '小红书'].entries()) {
      await p
        .locator('article section')
        .last()
        .locator('.line')
        .filter({ hasText: platform })
        .getByRole('button', { name: '安排模拟发布' })
        .click()
      if (!index) await field('behavior').selectOption('超时后成功')
      else await field('traffic').selectOption('含投流')
      await click('创建待确认排期')
      await click('核对排期')
      await click('确认模拟发布')
      if (!index) {
        await wait('待核对')
        await click('查询原回执')
      }
      await p.waitForFunction(
        (n) => document.querySelectorAll('article .tag.green').length === n,
        index + 1,
      )
    }
    await shot('R6-双端回执')
    await click('运营分析')
    await click('自动回收')
    for (let i = 1; i <= 2; i++) {
      await click('快进 7d')
      await p.waitForFunction(
        (n) => document.body.innerText.split('全部窗口已回收').length === n + 1,
        i,
      )
    }
    await click('更正')
    await field('reason').fill('订单核对')
    await field('orders').fill('99')
    await click('保存新修订')
    await wait('r2')
    await shot('R6-窗口修订')
    await click('对照实验')
    await click('创建实验')
    await field('group1').selectOption('A')
    await field('group2').selectOption('B')
    await click('建立对照')
    await wait('不可直接比较')
    await wait(/投流条件不一致/)
    await shot('R6-实验')
    await click('成本分摊')
    await click('分摊费用')
    await click('确认分摊')
    await wait(/¥0.25/)
    assert.equal((await a.state()).publications.length, 2)
  })
  console.log('Chrome R6 PASS')
} finally {
  await pool.end()
}
