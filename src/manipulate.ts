import {Graph,Link,Page,Vertex,labelOf,totals,connected,Placement,changeLink} from './graph'
import {allocation,quantum} from './analyst'

function next(kind:'e'|'n',used:(Link|Vertex)[]){
  let i=1
  while(used.some(v=>v.id===kind+'x'+i))i++
  return kind+'x'+i
}
function checked(g:Graph):Graph{
  if(!g.links.length)throw Error('Keep at least one route in the diagram.')
  if(g.links.length>55||g.nodes.length>32)throw Error('Keep up to 55 connections and 32 nodes.')
  if(g.links.some(e=>!Number.isFinite(e.value)||e.value<=0))throw Error('Each route needs a positive amount.')
  if(g.nodes.some(n=>!Number.isFinite(totals(g,n.id).max)))throw Error('This total is too large to display.')
  return g
}
export function attach(g:Graph,fromLabel:string,toLabel:string,amount:number,split?:string):Page{
  const nodes=[...g.nodes]
  function resolve(s:string){
    const label=s.trim()
    if(!label)throw Error('Choose a name for each end of the connection.')
    let n=nodes.find(x=>x.label===label)
    if(!n){
      if(label.length>100)throw Error('Keep new node names under 101 characters.')
      n={id:next('n',nodes),label}
      nodes.push(n)
    }
    return n.id
  }
  const from=resolve(fromLabel),to=resolve(toLabel),value=g.weighted?amount:1
  if(from===to)throw Error('Pick two different nodes.')
  if(g.links.some(l=>l.from===from&&l.to===to))throw Error('This connection already exists. Edit its value or choose a different destination.')
  let links=g.links.slice()
  if(split!==undefined){
    const e=links.find(e=>e.id===split)
    if(!e||!g.weighted||from!==e.from)throw Error('Choose a weighted route to split.')
    const delta=+(e.value-value).toPrecision(14)
    if(value<=0||value>=e.value||delta===e.value)throw Error('Move part of the total and leave a positive amount on the first route.')
    links=links.map(x=>x===e?{...e,value:delta}:x)
  }
  const id=next('e',links)
  links.push({id,from,to,value,rows:[]})
  return {graph:checked({...g,nodes,links}),selection:{type:'edge',id}}
}
export function removeLink(g:Graph,id:string):Page{
  const links=g.links.filter(e=>e.id!==id)
  const nodes=g.nodes.filter(n=>links.some(l=>l.from===n.id||l.to===n.id))
  const graph=checked({...g,nodes,links})
  return {graph,selection:{type:'edge',id:links[0].id}}
}
export function setAmount(g:Graph,id:string,value:number):Graph{
  const e=g.links.find(e=>e.id===id)
  if(!e||!g.weighted)throw Error('Select a weighted connection.')
  return e.value===value?g:changeLink(g,id,e.from,e.to,value)
}
// Match only this node's outgoing total. A neighbour can still be imbalanced.
export function rebalance(g:Graph,id:string):Graph{
  const t=totals(g,id),edges=connected(g,id).filter(e=>e.from===id)
  if(!t.mismatch)throw Error('The selected node has no imbalance to correct.')
  const amounts=allocation(edges,t.incoming,quantum(g))
  if(amounts.some(n=>n<=0))throw Error('This would empty a route. Adjust the amounts manually.')
  return checked({...g,links:g.links.map(e=>e.from===id?{...e,value:amounts[edges.indexOf(e)]}:e)})
}
export function place(g:Graph,id:string,key:Placement,x:number,y:number):Graph{
  if(![x,y].every(n=>Number.isFinite(n)&&n>=0&&n<=1))throw Error('Keep the node inside the diagram.')
  return {...g,nodes:g.nodes.map(n=>n.id===id?{...n,position:{...n.position,[key]:[x,y]}}:n)}
}
export function autoLayout(g:Graph):Graph{
  return {...g,nodes:g.nodes.map(({id,label})=>({id,label}))}
}
function csvCell(s:string){
  const cell=/^[\s]*[=@+\-]/.test(s)?"'"+s:s
  return '"'+cell.replace(/"/g,'""')+'"'
}
export function exportRoutes(g:Graph){
  const header=['From','To',...(g.weighted?[g.unit||'Value']:[])].map(csvCell).join(',')
  return [header,...g.links.map(e=>[csvCell(labelOf(g,e.from)),csvCell(labelOf(g,e.to)),...(g.weighted?[String(e.value)]:[])].join(','))].join('\r\n')
}
