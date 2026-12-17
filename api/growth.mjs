import { uid, valid, check, hash, date, day, find } from './db.mjs'
import { ops, admin, allowed, txt, skuOK, adopt, make } from './core.mjs'
import { hasAccount } from './permissions.mjs'
import { lookup } from './gateway.mjs'
import { label } from '../workers/media/render.mjs'
import { zipSync } from 'fflate'
import fs from 'node:fs'
import sharp from 'sharp'
export function storyboard(mode, p, d, b) {
  let product = find(d.products, p.fact.product),
    fact = p.fact.fact
  let copy = {
    达人体验: ['日常遇到的困扰', '展示商品细节', '记录真实体验'],
    剧情带货: ['突发状况', '寻找处理方法', '回到生活场景'],
    双人广告: ['甲 · 提问', '乙 · 展示', '甲 · 确认限制'],
    视频笔记: ['封面提问', '步骤演示', '收藏提醒'],
    参考改编: ['重写场景', '原创演示', '核对证据'],
    图文教程: ['封面', '操作步骤', '使用限制'],
    商品演示: ['问题开场', '商品近景', '使用提醒'],
  }
  valid(Object.hasOwn(copy, mode), '不支持的创作模式')
  valid(
    !['达人体验', '剧情带货', '双人广告'].includes(mode) || p.format === '视频',
    '该模式需要视频',
  )
  let kinds = copy[mode]
  if (b.script) {
    let ref = find(d.scripts, b.script)
    check(
      ref.sku === p.sku && ref.platform === p.platform,
      '脚本仅适用于相同款式和平台',
    )
    kinds = ref.kinds
    p.script = b.script
  }
  p.mode = mode
  p.tone = d.settings.tone || '清楚、克制'
  for (let [i, part] of p.parts.entries()) part.kind = kinds[i] || part.kind
  if (['达人体验', '剧情带货', '双人广告', '视频笔记'].includes(mode)) {
    let [one, two, three] = p.parts
    one.text = {
      达人体验: '今天试用' + product.name,
      剧情带货: '出门前才发现问题，怎么办？',
      双人广告: '甲：' + p.title,
      视频笔记: '先收藏这份' + product.name + '使用笔记',
    }[mode]
    if (b.angle) one.text = txt(b.angle, 160)
    two.text = (mode === '双人广告' ? '乙：' : '') + product.name + ' · ' + fact
    three.text = (mode === '双人广告' ? '甲：' : '') + product.limit
    p.body =
      p.parts.map((s) => s.kind + '　' + s.text).join('\n') + '\n' + p.body
  }
}
import { z } from 'zod'
const pct = z.number().int().min(0).max(100)
function impression(d, s, template, layout) {
  let g = find(d.products, s.product),
    a = find(d.assets, s.image)
  valid(
    (template !== '价格卡' || !g.priceUntil || g.priceUntil >= day()) &&
      skuOK(d, s) &&
      a.sku === s.id &&
      a.type === 'image' &&
      allowed(a, { sku: s.id, platform: '小红书' }),
    '原图、证据或小红书授权不可用',
  )
  let text =
    template === '价格卡'
      ? g.name + ' · ' + s.name + ' ¥' + g.price
      : g.name + ' · ' + s.fact
  return {
    sku: s.id,
    template,
    text,
    rev: s.rev,
    asset: a.id,
    sha: a.sha,
    font: 'PingFang SC / Songti SC',
    width: 900,
    height: 1200,
    fit: 'cover',
    renderer: layout ? 'SG3' : 'SG2',
    ...(layout
      ? {
          layout: z
            .tuple([
              pct,
              pct,
              pct.min(30),
              pct.min(5).max(95),
              pct.min(10).max(26),
              z.string().regex(/^#[0-9a-f]{6}$/i),
            ])
            .parse(layout),
        }
      : {}),
  }
}
function current(d, c) {
  try {
    return (
      hash(impression(d, find(d.skus, c.sku), c.template, c.layout)) ===
      c.digest
    )
  } catch {
    return false
  }
}
export function sheetView(d) {
  for (let s of d.sheets) for (let c of s.cells) c.valid = current(d, c)
}
export function design(d, c, layout) {
  valid(current(d, c) && !!layout, '原图或变量已变化，请重新套版')
  let x = impression(d, find(d.skus, c.sku), c.template, layout)
  return { ...x, id: uid(), digest: hash(x) }
}
export async function picture(d, c) {
  valid(current(d, c), '原图或变量已变化，需重新套版')
  let a = find(d.assets, c.asset),
    buf = fs.readFileSync('.local/files/' + d.id + '/' + a.file)
  valid(hash(buf) === a.sha, '素材文件已变化')
  if (c.layout) {
    let [x, y, w, pos, size, background] = c.layout,
      width = c.width,
      height = c.height
    let layer = await sharp(buf)
      .rotate()
      .resize(Math.round((width * w) / 100), Math.round((height * w) / 100), {
        fit: 'inside',
      })
      .png()
      .toBuffer({ resolveWithObject: true })
    return sharp({ create: { width, height, channels: 3, background } })
      .composite([
        {
          input: layer.data,
          left: Math.round(((width - layer.info.width) * x) / 100),
          top: Math.round(((height - layer.info.height) * y) / 100),
        },
        { input: await label({ text: c.text, size, y: pos }, width, height) },
      ])
      .png()
      .toBuffer()
  }
  return sharp(buf)
    .resize(c.width, c.height)
    .composite([
      {
        input: await label(
          { text: c.text, size: 19, y: 76 },
          c.width,
          c.height,
        ),
      },
    ])
    .png()
    .toBuffer()
}
export async function packageSheet(d, u, id) {
  check(ops(u))
  let cells = find(d.sheets, id).cells.filter((c) => c.by && current(d, c))
  valid(cells.length, '没有可用的审核通过项')
  let files = {}
  for (let c of cells)
    files[c.sku + '-' + c.template + '.png'] = await picture(d, c)
  files['manifest.json'] = Buffer.from(JSON.stringify(cells, null, 2))
  return Buffer.from(zipSync(files, { level: 1 }))
}
export async function similarity(d, id, q = '') {
  valid(typeof q === 'string' && q.length <= 80, '关键词过长')
  let terms = q
    .toLowerCase()
    .split(/[\s,，]+/)
    .filter(Boolean)
  const groups = [
    ['户外', '出门', '旅行', '出行', '便携'],
    ['洗涤', '清洁', '去污', '清洗', '洗衣'],
    ['特写', '细节', '近景'],
    ['封面', '首图', '主图'],
    ['厨房', '餐厨', '灶台'],
    ['演示', '教程', '步骤', '用法'],
  ]

  let chosen = find(d.assets, id)
  valid(chosen.type === 'image', '请选择图片')
  const data = []
  for (let a of d.assets.filter(
    (a) =>
      a.type === 'image' &&
      allowed(a, { sku: a.sku, platform: a.platform }, '分析'),
  )) {
    let s = d.skus.find((x) => x.id === a.sku),
      g = d.products.find((x) => x.id === s?.product)
    let content = [
      a.name,
      a.tags,
      a.scene,
      a.note,
      s?.name,
      s?.fact,
      g?.name,
      g?.category,
    ]
      .join(' ')
      .toLowerCase()
    let hits = terms.filter((t) =>
      (groups.find((g) => g.includes(t)) || [t]).some((k) =>
        content.includes(k),
      ),
    )
    if (terms.length && !hits.length && a.id !== id) continue
    let pixels = await sharp('.local/files/' + d.id + '/' + a.file)
      .resize(8, 8)
      .removeAlpha()
      .toColourspace('srgb')
      .raw()
      .toBuffer()
    data.push({ id: a.id, pixels, hits })
  }
  let ref = find(data, id)
  return data
    .filter((a) => a !== ref)
    .map((a) => ({
      id: a.id,
      hits: a.hits,
      score: Math.round(
        100 *
          (1 -
            a.pixels.reduce((s, v, i) => s + Math.abs(v - ref.pixels[i]), 0) /
              a.pixels.length /
              255),
      ),
    }))
    .sort((a, b) => b.hits.length - a.hits.length || b.score - a.score)
    .slice(0, 6)
}
export function growth(d, u, b) {
  if (b.action === 'preferences') {
    check(admin(u))
    if (b.tone != null) {
      d.settings.tone = txt(b.tone)
      d.settings.prefRev = (d.settings.prefRev || 0) + 1
    }
    d.settings.dual = b.dual === true
    return {}
  }
  if (b.action === 'grant') {
    check(admin(u))
    let a = find(d.accounts, b.id)
    valid(Array.isArray(b.members), '请选择成员')
    a.members = [...new Set(b.members.map((id) => find(d.members, id).id))]
    return { id: a.id }
  }
  if (b.action === 'notifications') {
    d.settings.subscriptions ??= {}
    d.settings.subscriptions[u.id] = !!b.on
    return {}
  }
  if (b.action === 'sheetReview') {
    check(admin(u) || u.role === '审核人')
    let sheet = find(d.sheets, b.id)
    valid(!b.ok || !d.settings.dual || sheet.by !== u.name, '需要另一名审核人')
    let cell = find(sheet.cells, b.cell)
    valid(current(d, cell), '已失效，需重新套版')
    cell.by = b.ok ? u.name : null
    cell.at = date()
    return { id: b.id }
  }
  if (
    ![
      'template',
      'sheetDesign',
      'saveLookup',
      'monitor',
      'variant',
      'mapping',
      'moveDue',
      'shareScript',
    ].includes(b.action)
  )
    return null
  check(ops(u))
  switch (b.action) {
    case 'saveLookup':
    case 'monitor': {
      let q = find(d.lookups, b.id)
      q.saved = true
      if (b.action === 'monitor') {
        q.on = !!b.on
        q.next = Date.now() + 3600000
        q.seen = q.items.map((w) => w.id)
        for (let item of q.items) {
          let a = d.watch.find(
            (a) => a.platform === item.platform && a.name === item.author,
          )
          if (!a && q.on && item.author !== '待补作者')
            d.watch.push({
              id: uid(),
              name: item.author,
              platform: item.platform,
              on: true,
              group: '问数监控',
            })
          else if (a && q.on) a.on = true
        }
      }
      return { id: q.id }
    }
    case 'sheetDesign': {
      check(ops(u))
      let old = find(find(d.sheets, b.id).cells, b.cell)
      check(old.digest === b.digest, '版本已变化', 409)
      let sheet = {
        id: uid(),
        at: date(),
        by: u.name,
        cells: [design(d, old, b.layout)],
        parent: old.id,
      }
      d.sheets.push(sheet)
      return { id: sheet.id }
    }
    case 'template': {
      valid(
        Array.isArray(b.skus) && b.skus.length > 0 && b.skus.length <= 12,
        '请选择 1 至 12 款',
      )
      valid(['价格卡', '卖点卡'].includes(b.template), '模板无效')
      let cells = [...new Set(b.skus)].map((id) => {
        let x = impression(d, find(d.skus, id), b.template)
        return { ...x, id: uid(), digest: hash(x) }
      })
      let sheet = { id: uid(), at: date(), cells, by: u.name }
      d.sheets.push(sheet)
      return { id: sheet.id }
    }
    case 'mapping': {
      let s = find(d.skus, b.id)
      valid(['抖音', '小红书'].includes(b.platform), '请选择对应店铺')
      let code = txt(b.code)
      valid(
        !d.skus.some(
          (x) => x.id !== s.id && x.shop?.[b.platform]?.code === code,
        ),
        '店铺款号已绑定其他款式',
      )
      s.shop ??= {}
      s.shop[b.platform] = {
        code,
        updated: date(),
        status: find(d.products, s.product).off ? '下架' : '在售',
        price: find(d.products, s.product).price,
        environment: 'fixture',
      }
      return { id: s.id }
    }
    case 'shareScript': {
      let p = find(d.projects, b.id)
      valid(p.status === '已通过', '请选择已批准版本')
      let item = d.scripts.find((s) => s.version === p.version)
      if (!item) {
        item = {
          id: uid(),
          title: p.title,
          sku: p.sku,
          account: p.account,
          platform: p.platform,
          mode: p.mode,
          version: p.version,
          kinds: p.parts.map((s) => s.kind),
          body: p.body,
        }
        d.scripts.push(item)
      }
      return { id: item.id }
    }
    case 'moveDue': {
      let p = find(d.projects, b.id)
      valid(
        ['制作中', '已退回'].includes(p.status) &&
          /^\d{4}-\d\d-\d\d$/.test(b.due),
        '已锁定或日期错误',
      )
      check(p.rev === b.rev, '草稿已更新', 409)
      p.due = b.due
      p.rev++
      return { id: p.id }
    }
    case 'variant': {
      let p = find(d.projects, b.id),
        t = find(d.topics, p.topic)
      valid(t.sku === p.sku, '选题款式已变更，请先核对')
      let variant = txt(b.variant)
      valid(variant !== p.variant, '请指定新的变体标识')
      let result = adopt(d, u, {
        angle: txt(b.angle, 160),
        ...p,
        kpiId: p.kpi?.id,
        threshold: p.threshold == null ? null : p.threshold / 100,
        accounts: [p.account],
        title: txt(b.angle),
        variant,
        mode: p.mode,
        topic: p.topic,
      })
      return result
    }
  }
}
export function monitorTick(d, now) {
  for (let q of d.lookups.filter((q) => q.on && q.next <= now)) {
    try {
      let result = lookup(d, q)
      d.lookups.pop()
      let fresh = result.items.filter((x) => !q.seen.includes(x.id))
      if (fresh.length)
        d.alerts.push({
          id: uid(),
          time: date(),
          text: q.query + ' · 新增匹配 ' + fresh.length + ' 条',
          work: fresh[0].id,
        })
      q.seen = [...new Set([...q.seen, ...fresh.map((w) => w.id)])]
      q.last = result.at
      q.next = now + 3600000
    } catch (e) {
      if (!e.status) throw e
      q.on = false
      d.alerts.push({
        id: uid(),
        text: '监控暂停 · ' + e.message,
        time: date(),
      })
    }
  }
}
