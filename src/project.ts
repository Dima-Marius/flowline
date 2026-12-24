import {TextPlan,validTextPlan} from './textPlan'
import {Review,validReview} from './workflow'
import {Graph, History, Page, changeLink, parse, labelOf, totals} from './graph'
import {Plan, validatePlan, readClause} from './model'
import {DocumentSource,checkDocs} from './retrieve'
export type Revision={before:Plan;after:Plan;quote:string;when:string}
export type Scenario={name:string;from:string;to:string;offset:string;unit:string;delta:number}
export type Studio={text?:TextPlan;workflow?:Review;plan:Plan; log:Revision[]; paused:boolean;watch:string;scenarios?:Scenario[];docs?:DocumentSource[]}
export type Workspace={state:History;studio:Studio}
export function move(g:Graph,id:string,value:number,counter:string):Graph{
  const e=g.links.find(n=>n.id===id)
  if(!e||!g.weighted)throw Error('Select a weighted link.')
  const changed=changeLink(g,id,e.from,e.to,value)
  if(!counter)return changed
  const other=g.links.find(x=>x.id===counter&&x.to===e.to&&x.id!==e.id)
  if(!other)throw Error('Choose a second source for this destination.')
  const next=Number((other.value-(value-e.value)).toPrecision(14))
  if(next<=0)throw Error('This change would empty the other route. Keep both values positive.')
  return changeLink(changed,other.id,other.from,other.to,next)
}
export function differences(before:Graph,after:Graph){
  const key=(g:Graph)=>new Map(g.links.map(e=>[JSON.stringify([labelOf(g,e.from),labelOf(g,e.to)]),e.value]))
  const a=key(before),b=key(after)
  return [...new Set([...a.keys(),...b.keys()])].filter(k=>a.get(k)!==b.get(k)).map(k=>({route:JSON.parse(k).join(' → '),before:a.get(k),after:b.get(k)}))
}
// Match by label and unit. Imported row order (and therefore generated IDs) can change.
export function replay(g:Graph,r:Scenario){
  if(!g.weighted||g.unit!==r.unit)throw Error('The units do not match this scenario.')
  const source=parse(g.input)
  function match(from:string){
    const find=(graph:Graph)=>graph.links.find(l=>labelOf(graph,l.from)===from&&labelOf(graph,l.to)===r.to)
    const link=find(g),original=find(source)
    if(!original||!link)throw Error('Missing source route from '+from+' to '+r.to+'.')
    if(link.id!==original.id||link.value!==original.value)throw Error('This route already has edits. Undo them or review a fresh file before replaying.')
    return link
  }
  const link=match(r.from),other=r.offset?match(r.offset).id:''
  const value=Number((link.value+r.delta).toPrecision(14))
  const graph=move(g,link.id,value,other)
  if(value===link.value)throw Error('The change is too small to display.')
  return {id:link.id,value,other,graph}
}
export function refresh(g:Graph,raw:string){
  const next=parse({title:g.input.title,raw,mapping:g.mapping})
  if(g.kind!==next.kind||JSON.stringify(g.fields)!==JSON.stringify(next.fields)||g.weighted!==next.weighted||g.unit!==next.unit)
    throw Error('The columns, format or units changed. Re-map this source through Import data before applying it.')
  const diffs=differences(g,next)
  return {next,diffs,same:raw.trim()===g.input.raw.trim()||(!diffs.length&&JSON.stringify(g.rows.map(r=>r.text).sort())===JSON.stringify(next.rows.map(r=>r.text).sort()))}
}
function packet({graph:g,selection}:Page){
  return {input:g.input,labels:g.nodes.map(n=>n.label),edges:g.links.map(e=>[e.from,e.to,e.value,e.note??null]),selection,
    nodeIds:g.nodes.map(n=>n.id),linkIds:g.links.map(e=>e.id),positions:g.nodes.map(n=>n.position??null)}
}
export function saveProject({state,studio}:Workspace){
  return JSON.stringify({format:'flowline-2',past:state.past.map(packet),here:packet(state.here),future:state.future.map(packet),studio})
}
function must(ok:unknown):asserts ok {if(!ok)throw Error('This file has invalid or incomplete Flowline data. The open project was left unchanged.')}
function restorePage(doc:ReturnType<typeof packet>):Page{
  const {input,labels,edges,selection}=doc
  must(typeof input.raw==='string'&&typeof input.title==='string'&&(!input.mode||['note','cafe'].includes(input.mode)))
  if(input.mapping)must(['from','to','value'].every(k=>Number.isSafeInteger((input.mapping as any)[k]))&&typeof input.mapping.header==='boolean')
  const graph=parse(input)
  const nodeIds=doc.nodeIds??graph.nodes.map(n=>n.id),linkIds=doc.linkIds??graph.links.map(e=>e.id)
  must(Array.isArray(nodeIds)&&Array.isArray(linkIds)&&nodeIds.length<=32&&linkIds.length<=55&&linkIds.length>0)
  must(new Set(nodeIds).size===nodeIds.length&&new Set(linkIds).size===linkIds.length)
  must(Array.isArray(labels)&&labels.length===nodeIds.length&&labels.every(x=>typeof x==='string'&&x.trim())&&new Set(labels).size===labels.length)
  must(Array.isArray(edges)&&edges.length===linkIds.length)
  must(!doc.positions||Array.isArray(doc.positions)&&doc.positions.length===nodeIds.length)
  const original=graph.nodes
  graph.nodes=nodeIds.map((id,i)=>{
    must(typeof id==='string'&&(original.some(n=>n.id===id)||/^nx[1-9]\d?$/.test(id)))
    const position=doc.positions?.[i]
    if(position!=null){
      must(typeof position==='object'&&!Array.isArray(position))
      for(const [key,p] of Object.entries(position)){
        must(['wide','stack','network','ring'].includes(key)&&Array.isArray(p)&&p.length===2&&p.every(v=>Number.isFinite(v)&&v>=0&&v<=1))
      }
    }
    return {id,label:labels[i],...(position?{position}:{})}
  })
  const ids=new Set(graph.nodes.map(n=>n.id)),pairs=new Set<string>()
  const sourceLinks=graph.links
  graph.links=linkIds.map((id,i)=>{
    const e=sourceLinks.find(e=>e.id===id)
    must(typeof id==='string'&&(!!e||/^ex[1-9]\d?$/.test(id)))
    const [from,to,value,note]=edges[i],key=from+'-'+to
    must(ids.has(String(from))&&ids.has(String(to))&&typeof from==='string'&&typeof to==='string'&&from!==to&&!pairs.has(key))
    pairs.add(key)
    must(typeof value==='number'&&Number.isFinite(value)&&value>0&&(graph.weighted||value===1))
    must(note===null||typeof note==='string'&&note===e?.note)
    return {id,rows:e?.rows??[],from,to,value,note:typeof note==='string'?note:undefined}
  })
  must(graph.nodes.every(n=>{const t=totals(graph,n.id);return t.max>0&&Number.isFinite(t.max)}))
  must(selection.type==='edge'?graph.links.some(e=>e.id===selection.id):selection.type==='node'&&ids.has(selection.id))
  return {graph,selection}
}
export function openProject(text:string):Workspace{
  must(text.length<=24000000)
  const {format,past,here,future,studio}=JSON.parse(text)
  must(format==='flowline-2'&&Array.isArray(past)&&Array.isArray(future)&&past.length+future.length<=30)
  validatePlan(studio.plan)
  if(studio.docs!==undefined)checkDocs(studio.docs)
  if(studio.workflow!==undefined)must(validReview(studio.workflow))
  if(studio.text!==undefined)must(validTextPlan(studio.text))
  if(studio.scenarios!==undefined){
    const rules=studio.scenarios
    must(Array.isArray(rules)&&rules.length<=12)
    for(const r of rules){
      must([r.name,r.from,r.to,r.offset,r.unit].every(x=>typeof x==='string'))
      must(r.name.trim()&&r.name.length<=60&&r.from&&r.to&&r.from!==r.to&&r.from!==r.offset&&Number.isFinite(r.delta)&&r.delta!==0)
    }
    must(new Set(rules.map(r=>r.name)).size===rules.length)
  }
  must(Array.isArray(studio.log)&&studio.log.length<=40&&typeof studio.paused==='boolean'&&typeof studio.watch==='string'&&studio.watch.length<=1200)
  for(const entry of studio.log){
    must(typeof entry.quote==='string'&&typeof entry.when==='string')
    validatePlan(entry.before);validatePlan(entry.after)
  }
  return {state:{past:past.map(restorePage),here:restorePage(here),future:future.map(restorePage)},studio}
}
export function accept(s:Studio,quote:string,basis:Plan,when:string):Studio{
  if(s.paused)throw Error('Resume this watch before reviewing a change.')
  const next=readClause(quote,s.plan)
  if(next.threshold===s.plan.threshold&&next.surcharge===s.plan.surcharge)return s
  if(basis!==s.plan)throw Error('The plan changed. Review the quote again.')
  return {...s,plan:next,log:[{before:s.plan,after:next,quote,when},...s.log].slice(0,40)}
}
export function download(data:string,name:string,type='application/json'){
  const url=URL.createObjectURL(new Blob([data],{type}))
  const a=document.createElement('a');a.href=url;a.download=name;a.click()
  setTimeout(()=>URL.revokeObjectURL(url),2000)
}
