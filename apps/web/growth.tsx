import { Design } from './design'
import React, { useState } from 'react'
import { api, useApp, Line, Empty, Form, file, Pic } from './ui'
import { Query } from './services'
import { Evidence } from './intel'
import { compare, themes } from './insights'
export function Brief() {
  let { u, d } = useApp()
  return (
    <div className="note">
      {u.role}简报　
      {{
        运营:
          '跟进 ' +
          d.topics.filter((t) => t.status === '候选').length +
          ' 条候选和 ' +
          d.publications.length +
          ' 条发布记录',
        制作:
          '已分配 ' +
          d.projects.filter((p) => p.status !== '已通过').length +
          ' 个制作任务',
        审核人:
          '待审核 ' +
          d.projects.filter((p) => p.status === '待审核').length +
          ' 个版本',
        负责人:
          '在制 ' +
          d.projects.filter((p) => p.status !== '已通过').length +
          ' 个项目 · 关注 ' +
          d.watch.filter((a) => a.on).length +
          ' 个账号',
      }[u.role] || '已登记 ' + d.publications.length + ' 条发布'}
    </div>
  )
}
function Trends() {
  let { d, open } = useApp(),
    [days, set] = useState(7),
    [platform, choose] = useState('小红书')
  let a = themes(d, days, platform)
  return (
    <section>
      <div className="head">
        行业趋势
        <div className="row">
          <select value={platform} onChange={(e) => choose(e.target.value)}>
            <option>小红书</option>
            <option>抖音</option>
          </select>
          <select value={days} onChange={(e) => set(+e.target.value)}>
            <option value="7">近 7 天</option>
            <option value="30">近 30 天</option>
          </select>
        </div>
      </div>
      <p>
        按标题主题聚合，统计截至样本最新时间。首次出现取当前窗口内最早日期。
      </p>
      {a.slice(0, 30).map((x) => (
        <Line
          key={x.theme}
          title={x.theme}
          sub={
            x.first +
            ' · ' +
            x.list.length +
            ' 次提及 · ' +
            x.authors +
            ' 个作者'
          }
        >
          <span className="tag">
            {x.authors > 1 ? '多账号参与' : '单一账号'}
          </span>
          <button
            onClick={() => open('代表作品', <Evidence work={x.list[0]} />)}
          >
            查看代表作
          </button>
        </Line>
      ))}
      {!a.length && <Empty />}
    </section>
  )
}
function Comparison({ profile = false }) {
  let { d, open } = useApp(),
    [ids, pick] = useState<string[]>(
      d.watch.slice(0, profile ? 1 : 2).map((x) => x.id),
    ),
    [days, set] = useState(30)
  let groups = compare(d, ids, days)
  return (
    <>
      <section>
        <div className="head">
          {profile ? '账号画像' : '对标账号 · 选 2–5 个'}
          <select
            aria-label="对比窗口"
            value={days}
            onChange={(e) => set(+e.target.value)}
          >
            <option value="7">近 7 天</option>
            <option value="30">近 30 天</option>
          </select>
        </div>
        {profile ? (
          <select onChange={(e) => pick([e.target.value])}>
            {d.watch.map((x) => (
              <option value={x.id} key={x.id}>
                {x.platform} · {x.name}
              </option>
            ))}
          </select>
        ) : (
          <div className="row">
            {d.watch.map((a) => (
              <button
                key={a.id}
                className={ids.includes(a.id) ? 'sel' : ''}
                disabled={!ids.includes(a.id) && ids.length >= 5}
                onClick={() =>
                  pick(
                    ids.includes(a.id)
                      ? ids.filter((x) => x !== a.id)
                      : [...ids, a.id],
                  )
                }
              >
                {a.name}
              </button>
            ))}
          </div>
        )}
      </section>
      {!profile && ids.length < 2 ? (
        <Empty>至少选择两个账号</Empty>
      ) : (
        <>
          <div className="note">
            分平台展示，不合并排名。中位数仅使用有 24h 互动数据的作品。
          </div>
          {groups.map((g) => (
            <section key={g.platform}>
              <h3>
                {g.platform} · {g.rows.length} 个账号
              </h3>
              <div className="table">
                <table>
                  <thead>
                    <tr>
                      {[
                        '账号',
                        '作品数',
                        '有效样本',
                        '单条互动中位数',
                        '最近推广商品变化',
                        '代表作',
                      ].map((k) => (
                        <th key={k}>{k}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {g.rows.map(({ a, works, n, median, last, before }) => (
                      <tr key={a.id}>
                        <td>{a.name}</td>
                        <td>{works.length}</td>
                        <td>{n}</td>
                        <td>{median ?? '—'}</td>
                        <td>
                          {before && before !== last ? before + ' → ' : ''}
                          {last || '—'}
                        </td>
                        <td>
                          {works.length > 0 && (
                            <button
                              onClick={() =>
                                open(
                                  '代表作',
                                  <Evidence
                                    work={
                                      [...works].sort(
                                        (a, b) =>
                                          b.interactions24h - a.interactions24h,
                                      )[0]
                                    }
                                  />,
                                )
                              }
                            >
                              查看
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {profile &&
                g.rows.map((x) => (
                  <div key={x.a.id}>
                    <p>
                      周均 {((x.works.length * 7) / days).toFixed(1)} 条 ·
                      关联商品 {x.products.join(' / ') || '暂无'}
                    </p>
                    {x.works.slice(0, 10).map((w) => (
                      <Line
                        key={w.id}
                        title={w.title}
                        sub={
                          w.time.slice(0, 10) +
                          ' · ' +
                          (w.interactions24h ?? '—') +
                          ' 互动'
                        }
                      >
                        <button
                          onClick={() =>
                            open('作品详情', <Evidence work={w} />)
                          }
                        >
                          拆解
                        </button>
                      </Line>
                    ))}
                  </div>
                ))}
            </section>
          ))}
        </>
      )}
    </>
  )
}
function Saved() {
  let { d, ops, act, open } = useApp()
  return (
    <section>
      <h3>问数记录与监控</h3>
      <p>
        按原查询条件每小时检查新增匹配，开启后关注结果内的作者，关闭监控保留已有关注。
      </p>
      {!d.lookups.length && <Empty>用顶部情报问数创建第一次查询</Empty>}
      {d.lookups
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((q) => (
          <Line
            key={q.id}
            title={q.query + ' · ' + q.platform}
            sub={
              q.days +
              ' 天 · ' +
              q.count +
              ' 条 · ' +
              (q.on ? '监控中' : q.saved ? '已保存' : '历史查询')
            }
          >
            {ops && (
              <>
                {!q.saved && (
                  <button onClick={() => act('saveLookup', { id: q.id })}>
                    保存条件
                  </button>
                )}
                <button
                  onClick={() => open('按条件问数', <Query initial={q} />)}
                >
                  重新查询
                </button>
                <button onClick={() => act('monitor', { id: q.id, on: !q.on })}>
                  {q.on ? '暂停监控' : '开启监控'}
                </button>
              </>
            )}
          </Line>
        ))}
    </section>
  )
}
function Calendar() {
  let { d, act, ops, open, go } = useApp(),
    [month, set] = useState(d.today.slice(0, 7))
  let start = new Date(month + '-01T12:00:00+08:00'),
    len = new Date(
      Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
    ).getUTCDate(),
    first = start.getUTCDay()
  return (
    <section>
      <div className="head">
        团队交付日历
        <input
          type="month"
          value={month}
          onChange={(e) => e.target.value && set(e.target.value)}
        />
      </div>
      <div className="cal">
        {[...'日一二三四五六'].map((n) => (
          <b key={n}>周{n}</b>
        ))}
        {Array.from({ length: first + len }, (_, i) => {
          let day = month + '-' + String(i - first + 1).padStart(2, '0')
          return (
            <div key={i} className={day === d.today ? 'now' : ''}>
              {i >= first && i - first + 1}
              {d.projects
                .filter((p) => p.due === day)
                .map((p) => (
                  <button
                    key={p.id}
                    onClick={() =>
                      open(
                        '交付任务',
                        <>
                          <h3>{p.title}</h3>
                          <p>
                            {p.platform} · {p.status}
                          </p>
                          <button onClick={() => go(4, 0, p.id)}>
                            打开项目
                          </button>
                          {ops && ['制作中', '已退回'].includes(p.status) && (
                            <Form
                              fields={[['due', '调整截止日期', p.due, 'date']]}
                              submit="调整交付日"
                              onSave={(a) =>
                                act('moveDue', { id: p.id, rev: p.rev, ...a })
                              }
                            />
                          )}
                        </>,
                      )
                    }
                  >
                    {p.platform} · {p.title}
                  </button>
                ))}
            </div>
          )
        })}
      </div>
    </section>
  )
}
function Scripts() {
  let { d } = useApp(),
    [q, set] = useState('')
  return (
    <section>
      <div className="head">
        团队脚本库
        <input
          placeholder="搜索脚本或 SKU"
          onChange={(e) => set(e.target.value)}
        />
      </div>
      <p>从已通过项目分享，在建稿时选用同 SKU 同平台的脚本结构。</p>
      {d.scripts
        .filter((s) => (s.title + s.sku).includes(q))
        .map((s) => (
          <Line
            key={s.id}
            title={s.title}
            sub={
              <>
                {s.platform} · {s.sku} · {s.kinds.join(' → ')}
                <br />
                {s.body}
              </>
            }
          />
        ))}
    </section>
  )
}
export function Variants({ p }: any) {
  let { ops, open, act, go, dirty } = useApp()
  return (
    <div className="row">
      <span className="tag soft">
        {p.mode || p.format} · {p.variant}
      </span>
      <small>{p.tone}</small>
      {ops && (
        <>
          <button
            disabled={dirty}
            onClick={() =>
              open(
                '新建角度变体',
                <Form
                  fields={[
                    ['angle', '开场角度', p.title],
                    ['variant', '独立变体标识', '角度 B'],
                  ]}
                  submit="生成独立草稿"
                  onSave={async (b) => {
                    let r = await act('variant', { id: p.id, ...b })
                    if (r?.ids?.length) go(4, 0, r.ids[0])
                  }}
                />,
              )
            }
          >
            另建变体
          </button>
          {p.status === '已通过' && (
            <button onClick={() => act('shareScript', { id: p.id })}>
              共享脚本
            </button>
          )}
        </>
      )}
    </div>
  )
}
function Templates() {
  let { d, act, open, ops, reviewer, get } = useApp()
  return (
    <>
      <section>
        <div className="head">
          批量套版
          {ops && (
            <button
              className="pri"
              onClick={() =>
                open(
                  '多款商品套版',
                  <Form
                    fields={[
                      [
                        'template',
                        '小红书 3:4 · 900 × 1200',
                        '卖点卡',
                        ['卖点卡', '价格卡'],
                      ],
                    ]}
                    submit="生成待审图片"
                    onSave={(a) =>
                      act('template', {
                        template: a.template,
                        skus: d.skus.filter((s) => a[s.id]).map((s) => s.id),
                      })
                    }
                  >
                    {d.skus
                      .filter((s) => s.image)
                      .map((s) => (
                        <label className="row" key={s.id}>
                          <input type="checkbox" name={s.id} />
                          {get('products', s.product).name} · {s.name}
                        </label>
                      ))}
                  </Form>,
                )
              }
            >
              新建套版
            </button>
          )}
        </div>
        <p>仅使用精确绑定 SKU 的已授权原图。每款分别审核，过期项自动排除。</p>
      </section>
      {d.sheets
        .sort((a, b) => b.at.localeCompare(a.at))
        .map((s) => (
          <section key={s.id}>
            <div className="head">
              {s.by} · {new Date(s.at).toLocaleString()}
              {ops && s.cells.some((c) => c.valid && c.by) && (
                <a href={scoped('/api/sheet/' + s.id + '/download')}>
                  导出通过项
                </a>
              )}
            </div>
            <div className="grid">
              {s.cells.map((c) => (
                <div key={c.id}>
                  {c.valid && (
                    <img src={scoped('/api/sheet/' + s.id + '/' + c.id)} />
                  )}
                  <p>
                    {c.sku} · {c.text}
                  </p>
                  {ops && c.valid && <Design sheet={s} cell={c} />}
                  {ops && c.valid && c.by && (
                    <a
                      href={scoped(
                        '/api/sheet/' + s.id + '/' + c.id + '?export=1',
                      )}
                      download
                    >
                      下载 PNG
                    </a>
                  )}
                  {!c.valid ? (
                    '已失效，请重新套版'
                  ) : reviewer ? (
                    <button
                      onClick={() =>
                        act('sheetReview', { id: s.id, cell: c.id, ok: !c.by })
                      }
                    >
                      {c.by ? '撤回通过' : '核对通过'}
                    </button>
                  ) : c.by ? (
                    '已通过'
                  ) : (
                    '待审核'
                  )}
                </div>
              ))}
            </div>
          </section>
        ))}
    </>
  )
}
function Mapping() {
  let { d, ops, act, open, get } = useApp()
  return (
    <section>
      <h3>店铺映射 · 模拟同步</h3>
      {d.skus.map((s) => (
        <Line
          key={s.id}
          title={get('products', s.product).name + ' · ' + s.name}
          sub={
            Object.entries<any>(s.shop || {})
              .map(
                ([k, v]) =>
                  k +
                  ' ' +
                  v.code +
                  ' · ' +
                  v.status +
                  ' · ¥' +
                  v.price +
                  ' · ' +
                  new Date(v.updated).toLocaleString(),
              )
              .join(' / ') || '未绑定'
          }
        >
          {ops && (
            <button
              onClick={() =>
                open(
                  '同步店铺映射',
                  <Form
                    fields={[
                      ['platform', '店铺', '抖音', ['抖音', '小红书']],
                      ['code', '店铺款号', s.id],
                    ]}
                    submit="绑定并同步"
                    onSave={(a) => act('mapping', { id: s.id, ...a })}
                  />,
                )
              }
            >
              绑定与同步
            </button>
          )}
        </Line>
      ))}
    </section>
  )
}
function Similar() {
  let { d, get } = useApp(),
    [matches, set] = useState<any[]>([]),
    [query, filter] = useState('')
  return (
    <section>
      <h3>查找相似图片</h3>
      <p>
        按名称、标签、商品卖点及同义词匹配，再按画面颜色相似度排序。分数仅反映画面相近程度。
      </p>
      <label>
        商品或场景关键词
        <input
          placeholder="如 便携 主图"
          maxLength={80}
          value={query}
          onChange={(e) => filter(e.target.value)}
        />
      </label>
      <Form
        fields={[
          [
            'id',
            '参考图片',
            '',
            d.assets.filter(
              (a) =>
                a.type === 'image' &&
                !a.revoked &&
                a.until >= d.today &&
                a.right !== '仅供参考',
            ),
          ],
        ]}
        submit="检索相似素材"
        onSave={async (a) =>
          set(await api('similar/' + a.id + '?q=' + encodeURIComponent(query)))
        }
      />
      <div className="grid">
        {matches.map((m) => (
          <div key={m.id}>
            <img src={file(m.id)} />
            <p>
              {get('assets', m.id)?.name} {m.hits?.join(' · ')} · {m.score} 分
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
import { scoped } from './ui'
import { Profiles, BrandActions } from './workspace'
function Access() {
  let { u, d, admin, act, open, go } = useApp(),
    on = d.settings.subscriptions?.[u.id] !== false
  return (
    <>
      {admin && (
        <section>
          <div className="head">
            <h3>{d.name} · 运营账号权限</h3>
            {d.brands.length > 1 && (
              <div className="row">
                <BrandActions />
              </div>
            )}
          </div>
          <p>
            负责人可以访问全部账号。为其他成员选择可访问的账号后，他们仍按各自角色操作。
          </p>
          {!d.accounts.length && (
            <button onClick={() => go(9)}>前往添加运营账号</button>
          )}
          {d.accounts.map((a) => (
            <Line
              key={a.id}
              title={a.name}
              sub={d.members
                .filter(
                  (m) =>
                    !m.disabled &&
                    (m.role === '负责人' ||
                      !a.members ||
                      a.members.includes(m.id)),
                )
                .map((m) => m.name)
                .join('、')}
            >
              <button
                onClick={() =>
                  open(
                    '可访问成员 · ' + a.name,
                    <Form
                      submit="保存访问范围"
                      onSave={(b) =>
                        act('grant', {
                          id: a.id,
                          members: d.members
                            .filter((m) => b[m.id])
                            .map((m) => m.id),
                        })
                      }
                    >
                      负责人始终可访问。未勾选的成员将无法查看该账号项目与记录。
                      {d.members
                        .filter((m) => m.role !== '负责人' && !m.disabled)
                        .map((m) => (
                          <label className="row" key={m.id}>
                            <input
                              type="checkbox"
                              name={m.id}
                              defaultChecked={
                                !a.members || a.members.includes(m.id)
                              }
                            />
                            {m.name} · {m.role}
                          </label>
                        ))}
                    </Form>,
                  )
                }
              >
                调整权限
              </button>
            </Line>
          ))}
        </section>
      )}
      {!admin && (
        <section>
          <h3>
            {d.name} · 我的角色是{u.role}
          </h3>
          <p>我能访问的运营账号</p>
          {d.accounts.map((a) => (
            <Line key={a.id} title={a.name} sub="" />
          ))}
          {!d.accounts.length && (
            <Empty>暂无可访问的运营账号，请联系团队负责人。</Empty>
          )}
        </section>
      )}
      <Profiles />
      <section>
        <Line title="我的竞品动态订阅" sub="关闭后保留系统故障提醒">
          <button onClick={() => act('notifications', { on: !on })}>
            {on ? '取消订阅' : '恢复订阅'}
          </button>
        </Line>
        {admin && (
          <Form
            fields={[
              [
                'policy',
                '审批方式',
                d.settings.dual ? '双人复核' : '允许自审',
                ['允许自审', '双人复核'],
              ],
            ]}
            submit="保存品牌设置"
            onSave={(a) =>
              act('preferences', {
                dual: a.policy === '双人复核',
              })
            }
          />
        )}
      </section>
    </>
  )
}
export const pages = {
  '1/3': Trends,
  '2/2': () => <Comparison profile />,
  '2/3': Comparison,
  '2/4': Saved,
  '3/2': Calendar,
  '3/3': Scripts,
  '4/2': Templates,
  '7/1': Mapping,
  '8/1': Similar,
  '9/4': Access,
}
export function Growth() {
  let { i, j } = useApp(),
    Page = pages[i + '/' + j]
  return <Page />
}
