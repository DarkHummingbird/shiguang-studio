// Deterministic fixture cohort. Never use fixture rows for an operating report.
import { valid } from './db.mjs'
const ratio = (n, d) => (d ? n / d : null)
export function cohort(rows) {
  valid(
    rows.length > 0 && rows.every((x) => x.environment === 'fixture'),
    '试点演练只接受样例',
  )
  const summarize = (items) => {
    let times = items.map((x) => x.minutes).sort((a, b) => a - b),
      n = times.length,
      eligible = items.filter((x) => x.mature)
    let passed = eligible.filter((x) => x.pass).length
    return {
      weeks: new Set(items.map((x) => x.week)).size,
      median: n
        ? (times[Math.floor(n / 2)] + times[Math.floor((n - 1) / 2)]) / 2
        : null,
      rate: ratio(eligible.filter((x) => x.onTime).length, eligible.length),
      passed,
      eligible: eligible.length,
      quality: ratio(passed, eligible.length),
      weekly: ratio(passed, new Set(items.map((x) => x.week)).size),
    }
  }
  let before = summarize(rows.filter((x) => x.week <= 2)),
    after = summarize(rows.filter((x) => x.week > 2))
  return {
    before,
    after,
    environment: 'fixture',
    sufficient:
      before.weeks === 2 && after.weeks === 4 && rows.every((x) => x.mature),
  }
}
export function rehearsal() {
  return cohort(
    Array.from({ length: 6 }, (_, i) =>
      Array.from({ length: 5 + i }, (_, j) => ({
        environment: 'fixture',
        week: i + 1,
        minutes: (i < 2 ? 40 : 29) + (j % 4),
        onTime: (i + j) % 7 !== 0,
        pass: j % 3 !== 1,
        mature: true,
      })),
    ).flat(),
  )
}
