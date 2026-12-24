import {Graph,Link,Selection,totals,labelOf,format,parse} from './graph'
import {rank} from './layout'
import {Intent,normalize,predict} from './intent'
import {DocumentSource,Hit,retrieve} from './retrieve'
export type Change={id:string;percent:number;backup?:boolean;limits?:Record<string,number>}
export type Backup={id:string;route:string;extra:number;original:number;needed:number}
export type Reading={name:string;value:string;size:number;id:string}
export type Answer={intent:Intent;score:number;examples:number;title:string;description:string;edges:Link[];hits:Hit[];bars:Reading[];selection?:Selection;change?:Change;need?:'node'|'rate'|'docs'|'other';projected?:Graph;backup?:Backup[];lost?:number}
const clean=(s:string)=>normalize(s).replace(/[^\p{L}\d%]+/gu,' ').trim()
export const sources=(g:Graph)=>g.nodes.filter(n=>!g.links.some(e=>e.to===n.id))
export const sinks=(g:Graph)=>g.nodes.filter(n=>!g.links.some(e=>e.from===n.id))
const pretty=(n:number)=>format(Number(n.toPrecision(6)))
export function entities(g:Graph,question:string){
  let q=' '+clean(question)+' '
  const found:{id:string;pos:number}[]=[]
  for(const n of g.nodes.slice().sort((a,b)=>clean(b.label).length-clean(a.label).length)){
    const key=' '+clean(n.label)+' ',pos=q.indexOf(key)
    if(pos<0||key.length===2)continue
    found.push({id:n.id,pos})
    q=q.replaceAll(key,' '+'~'.repeat(key.length-2)+' ')
  }
  return {masked:q.replace(/~+/g,'item'),ids:found.sort((a,b)=>a.pos-b.pos).map(r=>r.id)}
}
export function readRate(text:string){
  const q=normalize(text)
  const rates=Array.from(q.matchAll(/([+-]?\d+(?:[.,]\d+)?)\s*(?:%|percent\b|la suta\b)/g))
  if(rates.length>1||/\b(not|never|unless|nu|instead of|doesnt|wont|isnt)\b/.test(q))return undefined
  const down=/\b(drop|drops|decline|falls?|dips?|fell|down|lower|decreases?|decreased|reduce[ds]?|reduction|shrinks?|cut|cuts|less|lose|loses|losing|loss|lost|scade|reducere|pierdem|fewer|reduced)\b/.test(q)
  const up=/\b(increases?|raise|rises?|higher|grows?|gain|gains|growth|extra|more|up|creste|plus|boost)\b/.test(q)
  if(!rates.length){
    if(/\b(half|halve|halved|jumatate)\b/.test(q))return -50
    if(/\b(double|doubles|dubleaza)\b/.test(q))return 100
    if(!/\d/.test(q)&&/\b(without|stops?|disappear[s]?|remove|losing|lose|offline|unavailable|fails?|closes?|collapses|shuts down|dispare|inchide|pierdem)\b/.test(q))return -100
    return undefined
  }
  if(/\b(?:to|at|pana la)\s*\d+(?:[.,]\d+)?\s*(?:%|percent|la suta)/.test(q)||down&&up)return undefined
  const raw=rates[0][1].replace(',','.')
  const n=Number(raw)
  if(!Number.isFinite(n)||Math.abs(n)>100||(!down&&!up&&!/^[+-]/.test(raw))||up&&n<0||down&&raw[0]==='+')return undefined
  return down?-Math.abs(n):n
}
export function quantum(g:Graph){
  const scale=/^(people|persons?|tickets?|passengers?|trips?|orders?|units?|pax|count|oameni|persoane|bilete|comenzi|visitors?|attendees?|items?|seats?|users?)$/i.test(g.unit)?1:
    /^(eur|usd|gbp|ron|lei|€|\$|£)$/i.test(g.unit)?100:0
  return scale&&g.links.every(e=>Math.abs(e.value*scale-Math.round(e.value*scale))<1e-7)&&g.links.reduce((s,e)=>s+e.value*scale,0)<1e12?scale:0
}
// Largest remainder allocation keeps whole headcounts and money in balance at each split.
export function allocation(edges:Link[],total:number,scale:number){
  if(!edges.length)return []
  const weight=edges.reduce((s,e)=>s+e.value,0)
  const exact=edges.map(e=>e.value/weight*total)
  if(!scale)return exact.map(x=>+x.toPrecision(14))
  const parts=exact.map(x=>Math.floor(x*scale))
  const remaining=Math.round(total*scale)-parts.reduce((s,v)=>s+v,0)
  const order=exact.map((v,i)=>({i,f:v*scale-parts[i]})).sort((a,b)=>b.f-a.f)
  for(let i=0;i<remaining;i++)parts[order[i].i]++
  return parts.map(n=>n/scale)
}
export function impact(g:Graph,change:Change){
  const {id,percent}=change,{cyclic,ranks}=rank(g)
  if(!g.weighted)throw Error('A percentage needs a numeric flow. Import quantities to simulate changes.')
  if(cyclic)throw Error('This diagram contains a loop. A repeated flow needs a separate model. Try tracing a path.')
  if(!Number.isFinite(percent)||percent < -100||percent>100)throw Error('Choose a change from −100% to +100%.')
  if(!sources(g).some(n=>n.id===id))throw Error('Start from an entry point with no incoming routes.')
  const next={...g,links:g.links.map(e=>({...e}))}
  const scale=quantum(g),alternatives:Backup[]=[]
  const originIDs=new Set(sources(g).map(n=>n.id))
  const departing=next.links.filter(e=>e.from===id),out=totals(g,id).outgoing
  const revised=allocation(departing,out*(1+percent/100),scale)
  let lost=0
  departing.forEach((e,i)=>{
    const gap=+(e.value-revised[i]).toPrecision(14)
    e.value=revised[i]
    if(gap<=0)return
    lost+=gap
    const others=next.links.filter(l=>l.to===e.to&&l.from!==id&&originIDs.has(l.from))
    const extras=allocation(others,gap,scale)
    others.forEach((other,j)=>{
      if(extras[j]<=0)return
      const cap=change.limits?.[other.id]??extras[j]
      if(!Number.isFinite(cap)||cap<0)throw Error('Use nonnegative amounts for spare capacity.')
      const extra=Math.min(extras[j],scale?Math.round(cap*scale)/scale:cap)
      alternatives.push({id:other.id,route:labelOf(g,other.from)+' → '+labelOf(g,other.to),extra,needed:extras[j],original:other.value})
      if(change.backup)other.value=+(other.value+extra).toPrecision(14)
    })
  })
  for(const [n] of [...ranks.entries()].sort((a,b)=>a[1]-b[1])){
    const base=totals(g,n)
    if(!base.outgoing||!base.incoming)continue
    const incoming=totals(next,n).incoming
    const ratio=incoming/base.incoming
    if(Math.abs(ratio-1)<1e-12)continue
    if(base.mismatch)throw Error(labelOf(g,n)+' has different incoming and outgoing totals. Balance the routes before projecting through it.')
    const edges=next.links.filter(e=>e.from===n)
    const amounts=allocation(edges,incoming,scale)
    edges.forEach((e,i)=>{
      e.value=amounts[i]
      if(!Number.isFinite(e.value))throw Error('The projected value is too large.')
    })
  }
  if(next.nodes.some(n=>!Number.isFinite(totals(next,n.id).max)))throw Error('The projected total is too large.')
  return {projected:next,alternatives,lost}
}
function trace(g:Graph,start:string,end:string,direct=false){
  const queue=[{id:start,path:[] as Link[]}],seen=new Set([start])
  for(const o of queue){
    if(o.id===end)return o.path
    if(direct&&o.path.length)continue
    for(const e of g.links)if(e.from===o.id&&!seen.has(e.to)){
      seen.add(e.to);queue.push({id:e.to,path:[...o.path,e]})
    }
  }
  return []
}
export function ask(g:Graph,text:string,docs:DocumentSource[]=[],override?:Change):Answer{
  const {masked,ids}=entities(g,text),ml=predict(masked)
  const name=(key:string)=>labelOf(g,key),unit=' '+(/^(eur|ron|gbp|usd)$/i.test(g.unit)?g.unit.toUpperCase():g.unit||'units')
  const result:Answer={...ml,title:'Try a specific question',description:'Ask about a route, an imbalance, or a percentage change at an entry point.',edges:[],hits:[],bars:[],need:'other'}
  const answer=(o:Partial<Answer>):Answer=>({...result,need:undefined,...o})
  const selected=(id:string):Selection=>({type:'node',id})
  const edge=(e:Link):Selection=>({type:'edge',id:e.id})
  const knownRate=readRate(text)
  if(override||ml.intent==='shock'||knownRate!==undefined&&ids.length===1&&!/\b(document|pdf|contract|notes?|plan|says?|clause|documentul|contractul)\b/i.test(text)){
    const id=override?.id??ids[0],percent=override?.percent??knownRate
    if(!g.weighted||rank(g).cyclic)return answer({title:'This needs a weighted, loop-free diagram',description:'Try tracing a route or checking the diagram instead.'})
    if(!override&&(ids.length!==1||!sources(g).some(s=>s.id===id)))return answer({title:'Which entry point changes?',description:'Select one starting point and a percentage. Intermediate totals are calculated from their inputs.',need:'node'})
    if(percent===undefined)return answer({title:'How much should '+name(id)+' change?',description:'Use a signed percentage. A negative number reduces the incoming traffic.',need:'rate',selection:selected(id)})
    const change={id,percent,backup:!!override?.backup&&percent<0,limits:override?.limits}
    let report:ReturnType<typeof impact>
    try{report=impact(g,change)}catch(e){return answer({title:'Simulation paused',description:(e as Error).message})}
    const {projected,alternatives,lost}=report
    const ends=sinks(g)
    const sum=(graph:Graph)=>ends.reduce((n,t)=>n+totals(graph,t.id).incoming,0)
    const before=sum(g),after=sum(projected)
    const bars=ends.map(n=>{
      const a=totals(g,n.id).incoming,b=totals(projected,n.id).incoming,d=b-a
      return {id:n.id,name:n.label,value:(d>0?'+':'')+pretty(d),size:Math.abs(d)}
    }).filter(row=>row.size>1e-9).sort((a,b)=>b.size-a.size)
    const edges=g.links.filter((e,i)=>e.value!==projected.links[i].value)
    const touched=new Set(edges.map(e=>e.to))
    const proof=g.links.filter(e=>touched.has(e.to)||!g.links.some(x=>x.from===e.to))
    const filled=alternatives.reduce((s,e)=>s+e.extra,0)
    const description=change.backup&&lost?'Other routes absorb '+pretty(filled)+' of '+pretty(lost)+unit+'. '+(Math.abs(before-after)<1e-8?'The original exit totals are restored.':'Remaining gap of '+pretty(before-after)+unit+'.'):bars.length?name(id)+' '+(percent>0?'+':'')+pretty(percent)+'%. The largest change is at '+bars[0].name+' ('+bars[0].value.trim()+unit+').':'No change to the final totals.'
    return answer({intent:'shock',title:pretty(before)+' → '+pretty(after)+unit,description,selection:selected(id),edges:proof,bars,change,projected,backup:alternatives,lost})
  }
  if(ml.intent==='audit'){
    const bad=g.nodes.filter(n=>totals(g,n.id).mismatch),loop=rank(g).cyclic
    return answer({title:!g.weighted?'Connections only':bad.length?bad.length+' unbalanced '+(bad.length===1?'node':'nodes'):'Intermediate totals match',description:(loop?'A cycle is present. ':'No cycles found. ')+(!g.weighted?'Add quantities to check balance.':bad.length?'These nodes send a different amount than they receive. Check whether anything is stored or missing.':'Entry and exit points are excluded. This checks arithmetic, not completeness.'),bars:bad.map(n=>{const t=totals(g,n.id);return {name:n.label,id:n.id,value:pretty(t.incoming)+' in · '+pretty(t.outgoing)+' out',size:Math.abs(t.incoming-t.outgoing)}}),selection:bad[0]?selected(bad[0].id):undefined,edges:bad.length?g.links.filter(e=>bad.some(n=>e.from===n.id||e.to===n.id)):g.links})
  }
  if(ml.intent==='rank'){
    if(!g.weighted)return answer({title:'No quantities to rank',description:'The connections here have no weights. Try tracing two named endpoints.'})
    const top=g.links.slice().sort((a,b)=>b.value-a.value).slice(0,5)
    return answer({title:pretty(top[0].value)+unit,description:name(top[0].from)+' → '+name(top[0].to)+' carries the largest recorded amount'+(top[1]?.value===top[0].value?' (tied).':'.'),bars:top.map(l=>({name:name(l.from)+' → '+name(l.to),id:l.id,value:pretty(l.value),size:l.value})),edges:top,selection:edge(top[0])})
  }
  if(ml.intent==='path'){
    if(ids.length!==2)return answer({title:'Name two points to trace',description:'Use two exact labels in travel order. Select an example below.',need:'other'})
    const direct=/\bdirect\b/i.test(text),links=trace(g,ids[0],ids[1],direct)
    return answer({title:links.length?links.length+' '+(links.length===1?'step':'steps')+' from '+name(ids[0]):'No '+(direct?'direct ':'')+'route found',description:links.length?[name(ids[0]),...links.map(e=>name(e.to))].join(' → '):'There is no matching directed path to '+name(ids[1])+'.',edges:links,selection:selected(ids[0]),bars:links.map((e,i)=>({name:name(e.from)+' → '+name(e.to),value:g.weighted?pretty(e.value):String(i+1),id:e.id,size:e.value}))})
  }
  if(ml.intent==='incoming'||ml.intent==='outgoing'){
    const inbound=ml.intent==='incoming'
    if(ids.length!==1)return answer({title:'Which node should I check?',description:'Name one exact label or click the node on the diagram.',need:'other'})
    const list=g.links.filter(e=>(inbound?e.to:e.from)===ids[0]).sort((a,b)=>b.value-a.value)
    const total=list.reduce((s,l)=>s+l.value,0)
    return answer({title:g.weighted?pretty(total)+unit:list.length+' connections',description:(inbound?'Direct inputs to ':'Direct outputs from ')+name(ids[0])+'. '+(list.length?'Shares use only these routes.':'No routes in this direction.'),edges:list,selection:selected(ids[0]),bars:list.map(e=>({name:name(inbound?e.from:e.to),id:e.id,value:g.weighted?pretty(e.value)+' · '+pretty(e.value/total*100)+'%':'link',size:e.value}))})
  }
  const hits=retrieve(text,docs)
  if(ml.intent==='evidence'||hits.length){
    return answer({intent:'evidence',title:hits.length?'From '+hits[0].file:'No matching passage',description:hits.length?'“'+hits[0].text+'”':docs.length?'Try words from the source. I cannot support an answer from these files.':'Add a note or a text-based PDF to search your own sources.',hits,need:hits.length?undefined:'docs'})
  }
  return result
}
export function originalChanged(g:Graph){
  const original=parse(g.input)
  return original.nodes.length!==g.nodes.length||original.links.length!==g.links.length||
    original.nodes.some((n,i)=>g.nodes[i].id!==n.id||g.nodes[i].label!==n.label)||
    original.links.some((v,i)=>{const e=g.links[i];return v.id!==e.id||v.from!==e.from||v.to!==e.to||v.value!==e.value})
}
