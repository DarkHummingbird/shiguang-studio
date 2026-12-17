import { evaluate } from './quality.mjs'
import { contract } from './runtime.mjs'
import { rehearsal } from './pilot.mjs'
import { check, valid, find, day, date, uid, hash } from './db.mjs'
import { admin, ops, txt, integer, make, verify, allowed } from './core.mjs'
import { budget, receipt } from './production.mjs'
import { baseline } from './providers.mjs'
import f from '../fixtures/fixture.json' with { type: 'json' }
export const channels = [
  '蝉妈妈 API',
  '抖音授权数据',
  '小红书授权数据',
  '蝉妈妈 MCP',
]
export function initialize(d) {
  for (let [i, name] of channels.entries()) {
    let id = 'F' + i
    if (!d.connections.some((x) => x.id === id))
      d.connections.push({
        id,
        name,
        mode: 'fixture',
        until: '2028-12-31',
        quota: 200,
        metrics: true,
        cursor: 0,
        used: 0,
      })
  }
}
export function consume(d, id, now = Date.now()) {
  contract(d, 'intel', { id })
  let c = find(d.connections, id)
  let today = new Date(now + 28800000).toISOString().slice(0, 10)
  if (c.day !== today) {
    c.day = today
    c.used = 0
  }
  valid(c.mode === 'fixture', '模拟服务已关闭')
  valid(c.until >= today, '只读授权已过期')
  valid(c.used < c.quota, '当日查询额度已用完')
  c.used++
  c.last = new Date(now).toISOString()
  return c
}
export function stamp(w, c) {
  w.original ??=
    (w.platform === '抖音'
      ? 'https://www.douyin.com/video/'
      : 'https://www.xiaohongshu.com/explore/') + w.id
  if (c.id === 'F0')
    w.provider = 'https://fixture.invalid/chanmama/detail/' + w.id
  w.observedAt = c.last
  w.providerId = c.id
  w.environment = 'fixture'
  if (!c.metrics) {
    delete w.interactions24h
    delete w.history
  }
  return w
}
export function lookup(d, b) {
  let cfg = consume(d, 'F3'),
    query = txt(b.query),
    platform = b.platform || '全部'
  valid(['全部', '抖音', '小红书'].includes(platform), '平台无效')
  let days = integer(+b.days || 7, 30),
    minimum = Number(b.minimum || 0)
  valid(
    [7, 30].includes(days) && Number.isFinite(minimum) && minimum >= 0,
    '查询条件无效',
  )
  valid(cfg.metrics || minimum === 0, '缺少互动数据授权')
  const cutoff =
    Math.max(
      Date.parse(f.asOf),
      ...d.works.map((w) => Date.parse(w.time) || 0),
    ) -
    days * 86400000
  let rows = d.works
    .filter(
      (w) =>
        (platform === '全部' || platform === w.platform) &&
        Date.parse(w.time) >= cutoff &&
        (query === '全部' || (w.author + w.title).includes(query)) &&
        (!minimum || baseline(w).ratio >= minimum),
    )
    .sort((a, b) =>
      cfg.metrics
        ? (b.interactions24h ?? -1) - (a.interactions24h ?? -1)
        : Date.parse(b.time) - Date.parse(a.time),
    )
  let result = {
    id: uid(),
    query,
    platform,
    minimum,
    days,
    at: date(),
    source: cfg.name,
    environment: 'fixture',
    order: cfg.metrics ? '24h 互动量' : '发布时间',
    count: rows.length,
    items: rows.slice(0, 20).map((w) => ({
      id: w.id,
      title: w.title,
      author: w.author,
      platform: w.platform,
      original: w.original,
      provider: w.provider,
      at: w.time,
      interactions: cfg.metrics ? w.interactions24h : null,
    })),
  }
  d.lookups.push(result)
  return result
}
export const prices = {
  文本策划: 50,
  视频理解: 100,
  图片: 200,
  视频: 500,
  声音: 100,
}
function eligible(d, p) {
  return !d.settings.pilot || d.settings.pilot === p.account
}
export function simulatedModel(d, p, kind) {
  contract(d, ['文本策划', '视频理解'].includes(kind) ? 'analysis' : 'media', p)
  let s = find(d.skus, p.sku),
    g = find(d.products, s.product)
  let good = d.assets.filter((a) => allowed(a, p))
  if (kind === '文本策划')
    return {
      text:
        (p.profile?.values.opening || p.title) +
        '\n' +
        g.name +
        '，' +
        s.name +
        '。' +
        s.fact +
        '。' +
        g.limit +
        '。' +
        (p.profile?.values.ending || ''),
      tone: p.tone,
      profile: p.profile,
      reference: s.proof,
    }
  if (kind === '视频理解') {
    let w = d.works.find(
      (w) =>
        p.sources.includes(w.id) &&
        w.analysis &&
        allowed(
          find(d.assets, w.analysis.id),
          { sku: null, platform: w.platform },
          '分析',
        ),
    )
    return {
      text: w
        ? w.analysis.frames
            .map((f) => f.at + 's · 亮度 ' + f.brightness)
            .join(' / ')
        : '仅根据标题策划，缺少授权分析片段',
      reference: w?.id || p.title,
    }
  }
  if (kind === '声音')
    return {
      text: '预录示例 · 先看衣物洗护标识。按照包装说明操作。',
      type: 'audio',
    }
  let selected = good.find((a) => a.id === s.image)
  valid(selected, '请先绑定可用 SKU 原图')
  return {
    text:
      kind === '图片'
        ? '选用当前款式原图，叠加已核实卖点'
        : '以三镜结构演示商品，确认后在项目中本地合成',
    asset: selected.id,
    type: kind === '图片' ? 'image' : 'video',
    reference: s.id,
  }
}
export function gateway(d, u, b) {
  switch (b.action) {
    case 'connection': {
      check(admin(u))
      let c = find(d.connections, b.id)
      valid(
        ['fixture', 'disabled'].includes(b.mode) &&
          /^\d{4}-\d\d-\d\d$/.test(b.until),
        '只接受模拟或关闭模式',
      )
      Object.assign(c, {
        mode: b.mode,
        metrics: b.metrics === true,
        until: b.until,
        quota: integer(+b.quota, 5000),
      })
      return { id: c.id }
    }
    case 'readPage': {
      check(admin(u))
      let c = consume(d, b.id)
      valid(c.id !== 'F3', '请使用问数')
      let page = integer(b.page, 5),
        platform = c.id === 'F2' ? '小红书' : '抖音',
        items = []
      for (let i = 0; i < 4; i++) {
        let n = page * 4 + i,
          id = 'fixture-' + c.id + '-' + n,
          w = d.works.find((x) => x.id === id)
        let a = f.works.filter((x) => x.platform === platform)[i]
        let row = stamp(
          {
            id,
            platform,
            time: new Date(Date.parse(f.asOf) - n * 3600000).toISOString(),
            title: a.title + ' · 只读样本 ' + (n + 1),
            author: a.author,
            interactions24h: a.interactions24h + n,
            history: Array(10).fill(a.median24h),
          },
          c,
        )
        if (!w) d.works.push(row)
        else {
          if (!c.metrics) {
            delete w.interactions24h
            delete w.history
          }
          Object.assign(w, row)
        }
        if (!d.sources.some((x) => x.work === id && x.kind === c.name))
          d.sources.push({
            id: uid(),
            kind: c.name,
            work: id,
            time: date(),
            environment: 'fixture',
          })
        items.push(row)
      }
      c.cursor = (page + 1) % 6
      c.page = page
      return { items, next: page < 5 ? page + 1 : null }
    }
    case 'ask':
      check(ops(u))
      return lookup(d, b)
    case 'pilot': {
      check(admin(u))
      if (b.account) find(d.accounts, b.account)
      d.settings.pilot = b.account || null
      d.settings.modelsOff = !!b.off
      return {}
    }
    case 'evaluate': {
      check(admin(u))
      let rows = [
        [
          '互动倍数',
          baseline({ history: f.history24h, interactions24h: 1080 }).ratio,
          3.6,
        ],
        [
          '零基准',
          baseline({ history: Array(10).fill(0), interactions24h: 1080 }).ratio,
          null,
        ],
        [
          '跨款拦截',
          allowed(
            { right: '自有', until: '2099-01-01', platform: '全部', sku: '10' },
            { sku: '1' },
          ),
          false,
        ],
        [
          '过期拦截',
          allowed({ right: '自有', until: '2000-01-01', platform: '全部' }, {}),
          false,
        ],
      ]
      let categories = [
        ...new Set(d.products.map((x) => x.category).filter(Boolean)),
      ].slice(0, 12)
      let audit = evaluate(
        categories.length ? categories : ['家清', '数码', '美妆', '食品'],
      )
      rows.push(...audit.rows)
      let previous = d.evaluations
        .slice()
        .sort((a, b) => b.at.localeCompare(a.at))[0]
      let e = {
        id: uid(),
        at: date(),
        rows,
        stats: audit.stats,
        previous: previous?.id,
        regressions: rows
          .filter(
            ([k, a, b]) =>
              a !== b &&
              previous?.rows.some(([name, x, y]) => k === name && x === y),
          )
          .map((x) => x[0]),
        environment: 'fixture',
        version: 'SG-fixture-1',
        cohort: rehearsal(),
      }
      d.evaluations.push(e)
      return e
    }
    case 'model': {
      let p = find(d.projects, b.id)
      check(make(u, p))
      valid(eligible(d, p) && !d.settings.modelsOff, '不在模型试点范围')
      check(b.rev === p.rev, '项目已变化', 409)
      verify(d, p)
      valid(['制作中', '已退回'].includes(p.status), '版本已锁定')
      valid(
        !['视频', '声音'].includes(b.kind) || p.format === '视频',
        '请选择视频项目',
      )
      valid(Object.hasOwn(prices, b.kind), '模型类型错误')
      let held = prices[b.kind]
      valid(
        b.quote === held && Math.min(budget(d, p).free, budget(d).free) >= held,
        '报价变化或预算不足',
      )
      let id = uid(),
        job = {
          id,
          kind: '模型试用',
          model: b.kind,
          project: p.id,
          at: date(),
          version: p.v,
          actor: u.name,
          inputRev: p.rev,
          environment: 'fixture',
          provider: 'SG-fixture-1',
          status: '执行中',
          digest: hash([p, b.kind]),
          held,
          cost: 0,
          estimate: held,
        }
      let start = performance.now()
      job.proposal = simulatedModel(d, p, b.kind)
      job.elapsedMs = Math.ceil(performance.now() - start)
      d.jobs.push(job)
      d.ledger.push({
        id: uid(),
        job: id,
        type: '预占',
        amount: held,
        currency: 'CNY',
        at: job.at,
      })
      job.external = 'mock-' + id
      job.bill = {
        receiptId: job.external,
        minor: held,
        currency: 'CNY',
        at: date(),
      }
      receipt(d, job, held, '完成')
      return { id }
    }
    case 'applyModel': {
      let j = find(d.jobs, b.job),
        p = find(d.projects, j.project)
      check(make(u, p))
      valid(
        j.kind === '模型试用' &&
          j.proposal &&
          p.rev === j.inputRev &&
          ['制作中', '已退回'].includes(p.status),
        '建议已过时，请重新生成',
      )
      verify(d, p)
      if (j.model === '文本策划') p.body = j.proposal.text
      else if (j.model === '声音') {
        valid(p.format === '视频', '声音仅适用于视频')
        p.voice = null
      } else if (j.proposal.asset) {
        valid(allowed(find(d.assets, j.proposal.asset), p), '原图授权已失效')
        let part = p.parts[Math.min(1, p.parts.length - 1)]
        valid(!part.locked && part.method !== '实拍', '该镜头为锁定或实拍镜头')
        part.asset = j.proposal.asset
        part.text = p.fact.fact
        part.rev++
      } else valid(false, '分析建议仅供参考')
      if (j.model === '视频' && p.parts.length > 1) {
        p.parts[0].kind = '问题场景'
        p.parts[0].rev++
        p.parts[1].kind = '实物近景'
      }
      j.applied = date()
      p.output = null
      p.file = null
      p.rev++
      return { id: p.id }
    }
    case 'reconcile': {
      check(admin(u))
      let j = find(d.jobs, b.job)
      valid(j.bill, '暂无回执')
      let row = d.ledger.find((x) => x.job === j.id && x.type === '结算')
      valid(
        row &&
          row.amount === j.bill.minor &&
          row.currency === j.bill.currency &&
          j.external === j.bill.receiptId,
        '回执与账本不符',
      )
      j.checked ??= date()
      return { id: j.id }
    }
    default:
      return null
  }
}
