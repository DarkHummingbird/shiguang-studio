import { parse } from 'csv-parse/sync'
import { ops, metric } from './core.mjs'
import { uid, valid, check, date, find, hash } from './db.mjs'
export function ingest(d, u, b) {
  if (!['csv', 'withdraw'].includes(b.action)) return null
  check(ops(u))
  if (b.action === 'withdraw') {
    let batch = find(d.batches, b.batch)
    batch.withdrawn = date()
    for (let x of d.snapshots)
      if (x.batch === b.batch) x.withdrawn = batch.withdrawn
    return {}
  }
  let data
  try {
    data = parse(b.csv, {
      trim: true,
      bom: true,
      skip_empty_lines: true,
      relax_column_count: true,
    })
  } catch {
    valid(false, 'CSV 引号或格式不正确')
  }
  let header = data.shift()
  valid(
    header?.length && data.length && data.length <= 3000,
    '需要标题与 1 至 3000 行数据',
  )
  let map = b.map || {},
    cols = [
      'id',
      'window',
      'flow',
      'views',
      'likes',
      'clicks',
      'orders',
      'exposure',
      'retained',
      'saves',
      'refunds',
      'revenue',
      'adCost',
      'comments',
      'shares',
      'praise',
      'completed',
      'platform',
      'account',
      'external',
      ...(d.settings.fields || []).map((x) => x.id),
    ]
  let mapped = cols.map((k) => map[k] ?? header.indexOf(k)).map(Number)
  let used = mapped.filter((i) => i >= 0)
  valid(new Set(used).size === used.length, '同一列不能映射到多个字段')
  let rows = [],
    seen = new Set(),
    batch = uid(),
    pending = []
  for (let [i, line] of data.entries()) {
    try {
      valid(line.length === header.length, '列数不一致')
      let a = Object.fromEntries(cols.map((k, i) => [k, line[mapped[i]]]))
      if (a.external || a.account || a.platform) {
        valid(
          a.external && a.account && a.platform,
          '需同时提供平台、账号、作品编号',
        )
        let matches = d.publications.filter(
          (p) =>
            p.external === a.external &&
            d.accounts.some(
              (x) =>
                x.id === p.account &&
                x.platform === a.platform &&
                (x.id === a.account || x.name === a.account),
            ),
        )
        valid(
          matches.length === 1 && (!a.id || a.id === matches[0].id),
          '发布记录不匹配或有歧义',
        )
        a.id = matches[0].id
      }
      let { row, state } = metric(d, u, a, 'CSV', batch, true),
        key = JSON.stringify([row.publication, row.window, row.flow])
      valid(!seen.has(key), '批内重复或冲突')
      seen.add(key)
      rows.push({
        line: i + 2,
        id: a.id,
        window: a.window,
        state,
        values: row.values,
        revision: row.revision,
      })
      if (state !== '重复') pending.push(row)
    } catch (e) {
      rows.push({ line: i + 2, error: e.message })
    }
  }
  let digest = hash([b.csv, mapped, rows])
  if (b.save) {
    check(digest === b.digest, '数据已更新，请重新预览', 409)
    if (pending.length) {
      d.snapshots.push(...pending)
      d.batches.push({
        id: batch,
        count: pending.length,
        actor: u.name,
        at: date(),
      })
    }
  }
  return { header, cols, rows, digest, count: pending.length, batch }
}
