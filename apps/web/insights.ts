export function sample(d,days){
const end=Math.max(Date.parse('2026-12-17T08:00:00+08:00'),...d.works.map(w=>Date.parse(w.time)||0))
return d.works.filter(w=>Date.parse(w.time)>=end-days*86400000).sort((a,b)=>Date.parse(b.time)-Date.parse(a.time))}
export function compare(d,ids,days){
let list=sample(d,days)
return ['抖音','小红书'].map(platform=>({platform,rows:d.watch.filter(a=>ids.includes(a.id)&&a.platform===platform).map(a=>{
let works=list.filter(w=>w.author===a.name&&w.platform===platform),values=works.map(w=>w.interactions24h).filter(Number.isFinite).sort((a,b)=>a-b),n=values.length
let items=works.map(w=>d.products.find(g=>g.id===w.product)?.name).filter(Boolean)
return {a,works,n,median:n?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null,products:[...new Set(items)],last:items[0],before:items[1]}})})).filter(g=>g.rows.length)}
export function themes(d,days,platform){
let rows=new Map<string,any[]>()
for(let w of sample(d,days).filter(w=>w.platform===platform)){
let theme=w.title.split(/[，？·]/)[0].trim()
if(!rows.has(theme))rows.set(theme,[])
rows.get(theme)!.push(w)}
return [...rows].map(([theme,list])=>({theme,list,authors:new Set(list.map(w=>w.author)).size,first:list.at(-1).time.slice(0,10)})).sort((a,b)=>b.list.length-a.list.length)}
