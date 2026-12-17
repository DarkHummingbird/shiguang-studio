import { discover, feeds } from './flow.mjs'
import { consume, stamp } from './gateway.mjs'
import { uid, day, date, find, valid } from './db.mjs'
import f from '../fixtures/fixture.json' with { type: 'json' }
export const providers = {
  intelligence: 'fixture',
  analysis: 'fixture',
  media: 'fixture',
  publishing: 'disabled',
  metrics: 'manual',
  billing: 'fixture',
}
export function baseline(w) {
  let a = (w.history || []).slice(-10)
  let reason =
    a.length < 5
      ? '同期样本不足 5 条'
      : a.some((v) => v == null) || w.interactions24h == null
        ? '同期数据缺失'
        : ''
  a.sort((a, b) => a - b)
  let m = reason
    ? null
    : (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
  return {
    median24h: m,
    ratio: m ? +(w.interactions24h / m).toFixed(2) : null,
    reason: reason || (m ? '' : '同期中位数为零'),
  }
}
export function signal(d, w) {
  let { ratio } = baseline(w)
  if (
    ratio >= 2 &&
    w.interactions24h >= 100 &&
    d.watch.some(
      (a) => a.on && a.name === w.author && a.platform === w.platform,
    ) &&
    !d.alerts.some((x) => x.work === w.id)
  )
    d.alerts.push({
      id: uid(),
      work: w.id,
      text: w.author + ' · 同期 ' + ratio + ' 倍',
      time: date(),
    })
}
export function extend(d) {
  if ((d.id === 'blank' || d.id.startsWith('empty')) && !d.feeds.length)
    d.feeds.push(...feeds())
  if (d.settings.r2) return
  d.settings.r2 = true
  if (d.id === 'blank' || d.id.startsWith('empty')) return
  d.watch = Array.from({ length: 30 }, (_, i) => ({
    id: 'C' + i,
    name: f.watched[i]?.n || '家清观察员 ' + (i + 1),
    group: f.watched[i]?.group || '日常观察',
    on: f.watched[i]?.on ?? false,
    platform: f.works[i]?.platform || '抖音',
  }))
  for (let i = 8; i < 300; i++) {
    let g = f.works[i % 8],
      a = d.watch[i % 30],
      n = i + 1
    d.works.push({
      id: 'W' + n,
      title: g.title + ' · 案例 ' + n,
      author: a.name,
      platform: a.platform,
      product: g.product,
      img: [0, 1, 2, 3, 12, 13, 14, 15][i % 8],
      history: Array.from({ length: 10 }, (_, j) =>
        i === 8 ? 0 : 120 + j * 20,
      ),
      interactions24h: i % 11 === 0 ? 780 : 90 + i,
      time: new Date(
        Date.parse(f.asOf) - (1 + (i % 30)) * 86400000,
      ).toISOString(),
      original:
        (a.platform === '抖音'
          ? 'https://www.douyin.com/video/'
          : 'https://www.xiaohongshu.com/explore/') +
        'W' +
        n,
    })
    d.sources.push({ id: uid(), work: 'W' + n, kind: '榜单', time: f.asOf })
  }
  for (let w of d.works) signal(d, w)
  for (let [i, name] of [
    '蝉妈妈 API · 榜单',
    '抖音 · 重点关注',
    '小红书 · 普通关注',
  ].entries())
    d.feeds.push({
      id: 'F' + i,
      name,
      hours: [1, 2, 6][i],
      last: date(),
      next: Date.now() + [1, 2, 6][i] * 36e5,
      fail: 0,
      cursor: 0,
    })
}
export function sync(d, f, operation, now = Date.now()) {
  if (operation === '暂停') {
    f.paused = true
    return
  }
  if (operation === '恢复补采') {
    delete f.initial
    delete f.problem
    f.paused = false
    f.fail = 0
  }
  valid(!f.paused, '来源已暂停')
  if (operation === '模拟失败') {
    f.next = now + 60000 * 2 ** f.fail
    if (++f.fail >= 3) {
      f.paused = true
      d.alerts.push({
        id: uid(),
        text: f.name + ' 连续失败 3 次，已暂停 · 缺口自 ' + f.last,
        time: date(),
      })
    }
    return
  }
  let cfg = consume(d, f.id, now)
  let behind = Math.max(
    1,
    Math.floor((now - Date.parse(f.last)) / (36e5 * f.hours)),
  )
  let horizon = behind > 72 ? Date.parse(f.last) + 72 * f.hours * 36e5 : now
  let end =
    f.cursor +
    Math.min(
      72,
      Math.max(1, Math.floor((now - Date.parse(f.last)) / (36e5 * f.hours))),
    )
  let count = 0,
    added = []
  let products = (d.products || []).filter((g) => !g.off)
  for (let n = Math.max(1, f.cursor - 1); n <= end; n++) {
    let id = 'sync-' + f.id + '-' + n
    if (d.works.some((w) => w.id === id)) continue
    let matches = d.watch.filter(
      (x) => x.on && x.platform === (f.id === 'F2' ? '小红书' : '抖音'),
    )
    let a = matches[(n - 1) % matches.length]
    let g = products[(n - 1) % products.length]
    if (!a && g && f.id === 'F0')
      a = { name: '品类榜单', platform: d.accounts[0]?.platform || '抖音' }
    if (!a) continue
    let w = {
      id,
      title:
        (g?.name || '清洁场景') +
        ' · ' +
        ['新手体验', '细节对照', '使用问答'][n % 3] +
        ' 第 ' +
        n +
        ' 期',
      product: g?.id,
      angle: (n - 1 + Number(f.id.slice(1))) % 7,
      author: a.name,
      platform: a.platform,
      img: 0,
      interactions24h: 1080,
      history: [
        ...(d.works.find((x) => x.id === 'W1')?.history || [
          200, 235, 300, 310, 340,
        ]),
      ],
      time: new Date(horizon - (end - n) * f.hours * 36e5).toISOString(),
    }
    stamp(w, cfg)
    d.works.push(w)
    d.sources.push({
      id: uid(),
      work: id,
      kind: f.id === 'F0' ? '榜单' : '竞品动态',
      time: w.time,
    })
    signal(d, w)
    added.push(w)
    count++
  }
  if (d.topics) discover(d, added, now)
  Object.assign(f, {
    last: new Date(horizon).toISOString(),
    fail: 0,
    next: behind > 72 ? now + 60000 : now + f.hours * 36e5,
    cursor: end,
    count,
  })
}
export function links(d, text, save = false) {
  let seen = new Set()
  return text
    .split(/\r?\n/)
    .filter((x) => x.trim())
    .map((line, i) => {
      let raw = line.match(/https?:\/\/[^\s，。！？]+/i)?.[0]
      try {
        let url = new URL(raw),
          host = url.hostname,
          parts = url.pathname.split('/').filter(Boolean),
          ext = parts.at(-1)
        let provider = /(^|\.)chanmama\.com$/.test(host),
          red = /(^|\.)(xiaohongshu|xhslink)\.com$/.test(host),
          short = host === 'v.douyin.com' || host.endsWith('xhslink.com')
        if (
          !(red || provider || /(^|\.)douyin\.com$/.test(host)) ||
          !ext ||
          !/^[-\w]+$/.test(ext) ||
          url.password ||
          url.username
        )
          throw Error()
        let account =
          parts.includes('user') ||
          parts.includes('author') ||
          parts.includes('profile')
        if (
          !short &&
          !provider &&
          ((!account &&
            !parts.some((s) =>
              ['video', 'note', 'explore', 'item'].includes(s),
            )) ||
            parts.length < 2)
        )
          throw Error()
        let platform = red ? '小红书' : '抖音',
          type = account ? '账号主页' : provider ? '服务商详情' : '作品链接'
        let old = account
          ? d.watch.find((a) => a.platform === platform && a.external === ext)
          : d.works.find(
              (w) =>
                w.platform === platform && (w.external === ext || w.id === ext),
            )
        let key = [platform, account, ext, provider].join('/'),
          dup = seen.has(key)
        seen.add(key)
        let state = dup || old ? '合并' : '新增',
          id = old?.id || uid()
        if (save && !dup) {
          if (account) {
            if (!old)
              d.watch.push({
                id,
                name: '导入账号 ' + ext,
                external: ext,
                url: raw,
                group: '新关注',
                on: true,
                platform,
              })
          } else {
            let w = old || {
              id,
              external: ext,
              platform,
              title:
                line.replace(raw, '').trim().slice(0, 120) || '参考作品 ' + ext,
              author: '待补作者',
              time: date(),
            }
            if (!old) d.works.push(w)
            if (provider) w.provider = raw
            else w.original = url.origin + url.pathname
            let kind = provider ? '服务商详情' : '分享链接'
            let src = d.sources.find((s) => s.work === id && s.kind === kind)
            if (!src)
              d.sources.push({ id: uid(), work: id, kind, raw, time: date() })
            else src.raw ??= raw
          }
        }
        return { line: i + 1, raw, type, state, id }
      } catch {
        return { line: i + 1, raw: line, state: '错误' }
      }
    })
}
