import { initialize } from '../api/gateway.mjs'
import { entry } from './entry.mjs'
import { extend } from '../api/providers.mjs'
import { pool, hash, uid, update, date } from '../api/db.mjs'
import fs from 'node:fs'
import f from '../fixtures/fixture.json' with { type: 'json' }
import sharp from 'sharp'
process.umask(0o077)
for (const n of fs
  .readdirSync('migrations')
  .filter((n) => n.endsWith('.sql'))
  .sort())
  await pool.query(fs.readFileSync('migrations/' + n, 'utf8'))
const keys = process.argv[2]
    ? '.local/' + process.argv[2] + '.json'
    : '.local/login.json',
  logins = fs.existsSync(keys) ? JSON.parse(fs.readFileSync(keys)) : {}
for (const team of process.argv[2] ? [process.argv[2]] : ['demo', 'blank']) {
  if (!/^[a-z0-9]+$/.test(team)) throw Error('空间名需为小写字母或数字')
  let demo = team !== 'blank' && !team.startsWith('empty')
  fs.mkdirSync('.local/files/' + team, { recursive: true })
  await pool.query(
    'insert into teams values($1,$2,$3) on conflict do nothing',
    [
      team,
      demo ? f.workspace : '空白团队',
      { limit: 50000, dual: false, mode: 'fixture', born: date() },
    ],
  )
  logins[team] ??= {}
  for (let [i, m] of [
    ...f.members,
    { n: '许文', role: '运营' },
    { n: '许晴', role: '只读' },
  ].entries()) {
    let secret = (logins[team][m.n] ??= uid())
    await pool.query(
      'insert into members values($1,$2,$3,$4,$5) on conflict do nothing',
      [team, 'U' + i, m.n, m.role, hash(secret)],
    )
  }
  fs.writeFileSync(keys, JSON.stringify(logins, null, 2))
  await update(team, async (d) => {
    initialize(d)
    if (d.settings.seed) return
    d.settings.seed = 1
    if (!demo) return
    d.accounts = f.accounts.map((name, i) => ({
      id: 'A' + i,
      name,
      platform: name.split(' ')[0],
    }))
    for (let g of f.products) {
      d.products.push({
        id: g.id,
        name: g.n,
        img: g.img,
        code: g.code,
        price: g.price,
        limit: g.limit,
      })
      for (let [i, v] of g.variants.entries()) {
        let id = uid(),
          file = id + '.png'
        let buf = await sharp('apps/web/atlas.jpg')
          .extract({
            left: (g.img % 4) * 400,
            top: 400,
            width: 400,
            height: 400,
          })
          .png()
          .toBuffer()
        fs.writeFileSync('.local/files/' + team + '/' + file, buf)
        d.assets.push({
          id,
          sku: v.id,
          file,
          sha: hash(buf),
          name: g.n + ' · ' + v.name + '示意图',
          type: 'image',
          right: '自有',
          platform: '全部',
          until: '2028-12-31',
        })
        d.skus.push({
          ...v,
          product: g.id,
          fact: g.fact,
          proof: g.proof,
          until: '2028-12-31',
          rev: 1,
          image: id,
          approved: '林晓',
        })
      }
    }
    for (let [i, w] of f.works.entries()) {
      let { source, ...work } = w
      d.works.push({
        ...work,
        img: [0, 1, 2, 3, 12, 13, 14, 15][i],
        history: i ? Array(10).fill(w.median24h) : f.history24h,
        time: f.asOf,
        original:
          (i && w.platform === '小红书'
            ? 'https://www.xiaohongshu.com/explore/'
            : 'https://www.douyin.com/video/') + w.id,
      })
      for (let kind of source)
        d.sources.push({ id: uid(), work: w.id, kind, time: f.asOf })
      d.topics.push({
        id: 'T' + (i + 1),
        title: w.title,
        works: [w.id],
        sku: w.product + '-S1',
        reason: w.proposal,
        status: '候选',
      })
    }
  })
  await update(team, async (d) => {
    extend(d)
    if (!demo || d.settings.scenes) return
    for (let i of [0, 1, 2, 3, 8, 9, 10, 11, 12, 13, 14, 15]) {
      let id = uid(),
        file = id + '.png'
      let buf = await sharp('apps/web/atlas.jpg')
        .extract({
          left: (i % 4) * 400,
          top: Math.floor(i / 4) * 400,
          width: 400,
          height: 400,
        })
        .png()
        .toBuffer()
      fs.writeFileSync('.local/files/' + team + '/' + file, buf)
      d.assets.push({
        id,
        scene: i,
        file,
        sha: hash(buf),
        name: '家清示意 · ' + i,
        type: 'image',
        right: '自有',
        platform: '全部',
        until: '2028-12-31',
      })
    }
    d.settings.scenes = true
  })
}
if (!process.argv[2]) entry(logins)
console.log('拾光 · 数据库就绪，登录码见 .local/login.json')
await pool.end()
