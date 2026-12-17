/* Node 20+；纯内存数据演练，不访问网络、存储或原型。 */
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),d=require('./fixture.json')
const w=d.works[0],h=d.history24h.slice().sort((a,b)=>a-b),median=(h[4]+h[5])/2
assert.equal(median,w.median24h)
assert.equal(w.interactions24h/median,3.6)
let rows=w.source.map(source=>({source,id:w.id}))
assert.equal(new Set(rows.map(o=>o.id)).size,1)
let drafts=new Map()
for(const p of ['抖音','抖音','小红书']) drafts.set([w.id,p,'G1-S1','首稿'].join('/'),{p,version:1})
assert.equal(drafts.size,2)
const [video,note]=drafts.values()
video.version++
assert.equal(note.version,1)
let records=[1,2].map(id=>({id,version:video.version,work:w.id}))
let snapshots=new Map()
const csv=fs.readFileSync(path.join(__dirname,'效果回填.csv'),'utf8').trim().split(/\r?\n/).slice(1)
for(let repeat=0;repeat<2;repeat++)for(let row of csv){
 let [id,window,...values]=row.split(',')
 assert(records.some(r=>r.id===+id)&&['24h','7d'].includes(window)&&values.length===4&&values.every(v=>/^\d+$/.test(v)))
 snapshots.set(id+'/'+window,values.map(Number))
}
assert.equal(snapshots.size,4);assert.equal(snapshots.get('2/24h')[3],0)
const b=d.budget
assert(b.limit-b.settled-b.held<b.request)
assert.equal(b.limit-b.settled-b.receipt,18)
console.log('样例演练通过 · 3 条来源合并至 1 件作品 · 同期 3.6 倍 · 2 份草稿 · 视频 V2 / 图文 V1 · 2 次发布 / 4 份快照 · 预算核对后剩余 18 元')
