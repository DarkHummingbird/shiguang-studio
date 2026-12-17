import { scoped } from './ui'
import React, { useState } from 'react'
import { useApp, Form, Line, Pic, file, money, Empty } from './ui'
import { Evidence } from './intel'
import { Sparkles } from 'lucide-react'
export function Ask() {
  const { act, open, ops, d } = useApp()
  if (!ops) return null
  return (
    <button
      className="plain"
      onClick={() => open('蝉妈妈 MCP · 模拟问数', <Query />)}
    >
      <Sparkles />
      情报问数
    </button>
  )
}
export function Query({ initial = null }: any) {
  const { act, open, get, refresh } = useApp(),
    [result, set] = useState<any>(null)
  return (
    <>
      <p>从本团队的授权样本中按标题或作者查询。输入“全部”可不限制关键词。</p>
      <Form
        fields={[
          ['query', '关键词或账号', initial?.query || '咖啡'],
          [
            'platform',
            '平台',
            initial?.platform || '全部',
            ['全部', '抖音', '小红书'],
          ],
          ['days', '近多少天', initial?.days || 7, [7, 30]],
          [
            'minimum',
            '最低同期倍数',
            initial?.minimum || 0,
            'number',
            { min: 0, step: 0.1 },
          ],
        ]}
        submit="查询样本"
        onSave={async (b) => {
          let r = await act('ask', b, true)
          if (r) {
            set(r)
            await refresh()
          }
        }}
      />
      {result && (
        <>
          <div className="note">
            {result.count} 条匹配 · 按{result.order}排序 · 最多显示 20 条<br />
            {result.source} · {new Date(result.at).toLocaleString()}
          </div>
          <div className="row">
            <button onClick={() => act('saveLookup', { id: result.id })}>
              保存条件
            </button>
            <button onClick={() => act('monitor', { id: result.id, on: true })}>
              开启监控
            </button>
          </div>
          {result.items.map((w) => (
            <Line
              key={w.id}
              title={w.title}
              sub={
                w.author + ' · ' + w.platform + ' · ' + (w.interactions ?? '—')
              }
            >
              <button
                onClick={() =>
                  open('作品详情', <Evidence work={get('works', w.id)} />)
                }
              >
                依据
              </button>
            </Line>
          ))}
        </>
      )}
    </>
  )
}
export function Services() {
  const { d, open, act, admin, ops } = useApp()
  return (
    <section>
      <div className="head">
        只读接入与字段授权<span className="tag">模拟环境</span>
      </div>
      {d.connections.map((c) => (
        <Line
          key={c.id}
          title={
            c.name +
            ' · ' +
            (c.mode === 'disabled'
              ? '已关闭'
              : c.until < d.today
                ? '已过期'
                : '本地样本')
          }
          sub={
            '授权至 ' +
            c.until +
            '　' +
            (c.metrics ? '标题与互动' : '仅基础信息') +
            ' · 今日 ' +
            (c.day === d.today ? c.used : 0) +
            ' / ' +
            c.quota +
            (c.last ? ' · 最近读取 ' + new Date(c.last).toLocaleString() : '')
          }
        >
          {admin && (
            <button
              onClick={() =>
                open(
                  c.name,
                  <Form
                    fields={[
                      [
                        'mode',
                        '模式',
                        c.mode,
                        [
                          { id: 'fixture', name: '本地样本' },
                          { id: 'disabled', name: '关闭' },
                        ],
                      ],
                      ['until', '授权到期', c.until, 'date'],
                      [
                        'quota',
                        '每日额度',
                        c.quota,
                        'number',
                        { min: 0, max: 5000 },
                      ],
                      [
                        'scope',
                        '字段范围',
                        c.metrics ? '含互动' : '仅基础',
                        ['含互动', '仅基础'],
                      ],
                    ]}
                    submit="保存配置"
                    onSave={(a) =>
                      act('connection', {
                        ...a,
                        id: c.id,
                        metrics: a.scope === '含互动',
                      })
                    }
                  />,
                )
              }
            >
              配置
            </button>
          )}
          {c.id === 'F3' ? (
            <Ask />
          ) : (
            admin && (
              <button
                onClick={async () => {
                  let r = await act('readPage', { id: c.id, page: c.cursor })
                  if (r)
                    open(
                      '只读同步 · 第 ' + (c.cursor + 1) + ' 页',
                      <>
                        {r.items.map((w) => (
                          <Line
                            key={w.id}
                            title={w.title}
                            sub={
                              <>
                                {w.original}
                                <br />
                                {w.provider}
                                <br />
                                {w.observedAt}
                              </>
                            }
                          />
                        ))}
                        <p>
                          已入热点库 · 作品编号去重 · 下一页{' '}
                          {r.next == null ? '回到首页' : r.next + 1}
                        </p>
                      </>,
                    )
                }}
              >
                同步第 {c.cursor + 1} 页
              </button>
            )
          )}
        </Line>
      ))}
      {ops && (
        <p>问数记录 {d.lookups.length} 次 · 模拟数据不进入正式试点统计</p>
      )}
    </section>
  )
}
const kinds = ['文本策划', '视频理解', '图片', '视频', '声音'],
  prices = [50, 100, 200, 500, 100]
export function ModelPanel({ p }: any) {
  let { d, act, dirty, open } = useApp()
  return (
    <section>
      <div className="head">
        模型试用<span className="tag">固定候选 · 模拟计价</span>
      </div>
      <div className="row">
        {kinds.map((kind, i) => (
          <button
            disabled={dirty}
            key={kind}
            onClick={() =>
              open(
                kind + ' · 模拟服务',
                <Form
                  submit="确认试用"
                  onSave={() =>
                    act('model', {
                      id: p.id,
                      rev: p.rev,
                      kind,
                      quote: prices[i],
                    })
                  }
                >
                  <p>
                    {p.title} · {p.sku} · V{p.v}
                  </p>
                  <div className="note">
                    本次 1 份 · 预占 {money(prices[i])} · 项目上限{' '}
                    {money(p.budget)}
                    。使用已授权的样例素材或规则，不连接厂商。视频建议采用后需手动合成。
                  </div>
                </Form>,
              )
            }
          >
            {kind} · {money(prices[i])}
          </button>
        ))}
      </div>
      {d.jobs
        .filter((j) => j.project === p.id && j.proposal)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 6)
        .map((j) => (
          <Line
            key={j.id}
            title={j.model + ' · ' + j.proposal.text}
            sub={(j.proposal.reference || j.provider) + ' · 修订 ' + j.inputRev}
          >
            {j.proposal.asset && (
              <img width="65" src={file(j.proposal.asset)} />
            )}
            {j.model === '声音' && (
              <audio controls src={scoped('/api/voice')} />
            )}
            {j.applied ? (
              <span className="tag green">已采用</span>
            ) : (
              p.rev === j.inputRev &&
              j.model !== '视频理解' && (
                <button
                  disabled={dirty}
                  onClick={() => act('applyModel', { job: j.id })}
                >
                  采用建议
                </button>
              )
            )}
          </Line>
        ))}
    </section>
  )
}
export function Pilot() {
  let { d, admin, act, open } = useApp(),
    jobs = d.jobs.filter((j) => j.bill),
    ev = d.evaluations.sort((a, b) => b.at.localeCompare(a.at))[0]
  return (
    <>
      <section>
        <div className="head">
          模型与试点范围<span className="tag">仅模拟</span>
        </div>
        <p>真实试点未启动。模拟记录单独存储，不计算实际经营提升。</p>
        {admin && (
          <Form
            fields={[
              [
                'account',
                '试用账号',
                d.settings.pilot || 'all',
                [{ id: 'all', name: '全部样例账号' }, ...d.accounts],
              ],
              [
                'switch',
                '模拟调用',
                d.settings.modelsOff ? '关闭' : '开启',
                ['开启', '关闭'],
              ],
            ]}
            submit="保存范围"
            onSave={(a) =>
              act('pilot', {
                account: a.account === 'all' ? null : a.account,
                off: a.switch === '关闭',
              })
            }
          />
        )}
        {admin && (
          <button onClick={() => act('evaluate')}>运行固定评估集</button>
        )}
        {ev && (
          <>
            <p>
              {ev.version} · {new Date(ev.at).toLocaleString()}
            </p>
            {ev.stats && (
              <>
                <p>
                  按当前商品品类抽取最多 12 组固定模拟用例。
                  {ev.previous
                    ? '对比上次，新增失败 ' + ev.regressions.length + ' 项'
                    : '首次记录'}
                </p>
                {ev.stats.map((x) => (
                  <p key={x.category}>
                    {x.category} · 失败 {x.failed} 项 · {x.ms} ms · 模拟成本{' '}
                    {money(x.cost)}
                  </p>
                ))}
              </>
            )}
            {ev.cohort && (
              <>
                <h3>六周演练 · 固定样本</h3>
                <p>使用固定样本对比前后三周，便于核对指标计算方式。</p>
                {['before', 'after'].map((k, i) => {
                  let x = ev.cohort[k]
                  return (
                    <Line
                      key={k}
                      title={
                        (i ? '模拟试用' : '人工基线') + ' · ' + x.weeks + ' 周'
                      }
                      sub={
                        '选题中位数 ' +
                        x.median +
                        ' 分钟 · 按时回收 ' +
                        (x.rate * 100).toFixed(1) +
                        '% · 周均达标 ' +
                        x.weekly.toFixed(1) +
                        ' 条 · 达标率 ' +
                        (x.quality * 100).toFixed(1) +
                        '%'
                      }
                    />
                  )
                })}
              </>
            )}
            {ev.rows.map(([k, a, b]) => (
              <Line
                key={k}
                title={k}
                sub={'预期 ' + String(b) + ' · 实测 ' + String(a)}
              >
                <span className="tag">{a === b ? '通过' : '失败'}</span>
              </Line>
            ))}
          </>
        )}
      </section>
      <section>
        <div className="head">
          模拟对账 · {money(jobs.reduce((s, j) => s + j.cost, 0))}
          <span className="tag">
            {jobs.filter((j) => j.applied).length} / {jobs.length} 已采用
          </span>
        </div>
        {!jobs.length && <Empty>从制作中的项目发起模型试用</Empty>}
        {jobs.map((j) => (
          <Line
            key={j.id}
            title={j.model + ' · ' + money(j.cost)}
            sub={j.external + ' · ' + j.elapsedMs + ' ms'}
          >
            {j.checked ? (
              <span className="tag green">已核对</span>
            ) : (
              admin && (
                <button onClick={() => act('reconcile', { job: j.id })}>
                  核对回执
                </button>
              )
            )}
          </Line>
        ))}
      </section>
    </>
  )
}
