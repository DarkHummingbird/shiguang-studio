import { hash, uid, date, valid } from './db.mjs'
// This adapter owns a simulated remote receipt store. It never performs I/O.
export const fixtureChannel = {
  publish(d, s, now) {
    valid(d.settings.mode === 'fixture', '当前环境禁止执行')
    let r = d.receipts.find((r) => r.request === s.request)
    if (!r) {
      r = {
        id: uid(),
        request: s.request,
        environment: 'fixture',
        account: s.account,
        release: s.release,
        at: new Date(now).toISOString(),
        externalId: 'SIM-' + hash([d.id, s.request]).slice(0, 20),
        status: s.behavior === '明确失败' ? 'failed' : 'complete',
        queries: 0,
      }
      d.receipts.push(r)
    }
    return s.behavior === '超时后成功' ? { status: 'unknown' } : r
  },
  query(d, s) {
    const r = d.receipts.find((x) => x.request === s.request)
    if (!r) return { status: 'unknown' }
    r.queries++
    return r
  },
  metrics(pub, window, flow) {
    let seed = parseInt(hash(pub.external).slice(0, 6), 16),
      scale = { '2h': 1, '24h': 5, '7d': 9 }[window],
      views = (flow === '投流' ? 80 : 310 + (seed % 400)) * scale
    let exposure = Math.floor(views * 0.73),
      clicks = Math.floor((exposure * (2 + (seed % 5))) / 100),
      orders = Math.floor(clicks / 9)
    return {
      views,
      likes: Math.floor(views * 0.07),
      exposure,
      clicks,
      orders,
      retained: Math.floor(views * 0.65),
      saves: Math.floor(views * 0.04),
      refunds: Math.floor(orders / 8),
      revenue: orders * 4900,
      adCost: flow === '投流' ? scale * 850 : 0,
    }
  },
}
