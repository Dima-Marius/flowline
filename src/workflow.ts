import {retrieve} from './retrieve'
import {Clip,clipAt,clock,validClips,watchURL} from './video'

export type Branch={label:string,to:number} // Zero is the explicit END marker
export type Step={id:number,role:string,title:string,raw:string,line:number,page:number,edges:Branch[],implicit:boolean}
export type Process={steps:Step[],byId:Map<number,Step>,issues:string[],inferred:number[],start:number,reachable:Map<number,number>,canExit:Set<number>,unreachable:Step[]}
export type Kind='before'|'avoid'|'reach'|'exit'|'owner'|'coverage'
export const rules:Record<Kind,string>={before:'Must happen before',avoid:'Must never lead to',reach:'Needs a route to',exit:'Every reachable step has a way out',owner:'Every reachable step has an owner',coverage:'Every step is reachable'}
export type Rule={kind:Kind,a?:number,b?:number,anchor?:[string,string]}
export type Review={name:string,base:string,draft:string,checks:Rule[],clips?:Clip[]}
export type Outcome={state:'Pass'|'Fail'|'Review',reason:string,path:number[]}
export const isPair=(kind:Kind)=>['before','avoid','reach'].includes(kind)
export const limit=300100
const validId=(n:unknown)=>Number.isInteger(n)&&Number(n)>0&&Number(n)<=999999
export function validReview(w:Review){
  return !!w&&(w.clips===undefined||validClips(w.clips))&&typeof w.name==='string'&&!!w.name.trim()&&w.name.length<=180&&
    [w.base,w.draft].every(s=>typeof s==='string'&&s.length<=limit)&&Array.isArray(w.checks)&&w.checks.length<=40&&w.checks.every(r=>r&&Object.prototype.hasOwnProperty.call(rules,r.kind)&&
    (!isPair(r.kind)||validId(r.a)&&validId(r.b)&&r.a!==r.b)&&(!r.anchor||Array.isArray(r.anchor)&&r.anchor.length===2&&r.anchor.every(t=>typeof t==='string'&&t.length<=500)))
}
export const locationOf=(s:Step)=>'p. '+s.page+' · line '+s.line
export function updateStep(source:string,step:Step,extra?:{title:string,role:string,branch:number}){
  const m=readProcess(source)
  const lines=source.split(/\r?\n/)
  const position=lines.indexOf(step.raw)
  if(m.byId.get(step.id)?.raw!==step.raw||position<0)throw Error('The step has changed. Reopen this editor.')
  const make=(id:number,role:string,title:string,edges:Branch[])=>{
    if(!title.trim()||/[|→\r\n]|->/.test(title+role))throw Error('Give the step a name without arrows or vertical bars.')
    if(!edges.length||edges.some(e=>/[:;→\r\n]|->/.test(e.label)||edges.length>1&&!e.label.trim()))throw Error('Give each branch a unique label without arrows, colons or semicolons.')
    return id+'. '+(role.trim()?role.trim()+' | ':'')+title.trim()+' -> '+edges.map(e=>(e.label.trim()?e.label.trim()+': ':'')+(e.to||'END')).join('; ')
  }
  const routes=step.edges.map(e=>({...e}))
  if(extra){
    if(!routes[extra.branch])throw Error('Choose a branch.')
    const id=Math.max(...m.byId.keys())+1
    if(id>999999||m.steps.length>=500)throw Error('No more step numbers are available.')
    lines.push(make(id,extra.role,extra.title,[{label:'',to:routes[extra.branch].to}]))
    routes[extra.branch].to=id
  }
  lines[position]=make(step.id,step.role,step.title,routes)
  const output=lines.join('\n'),checked=readProcess(output)
  if(checked.issues.length)throw Error(checked.issues[0])
  return output
}
export const nameOf=(m:Process,id?:number)=>m.byId.get(id??0)?.title??'Step '+id
export const showRule=(m:Process,r:Rule)=>{
  if(!isPair(r.kind))return rules[r.kind]
  const [a,b]=r.anchor??[nameOf(m,r.a),nameOf(m,r.b)]
  return a+({before:' before ',avoid:' must never lead to ',reach:' needs a route to '} as Partial<Record<Kind,string>>)[r.kind]+b
}
// Breadth-first traversal stores just a predecessor per vertex. Labels are possible choices,
// never executable expressions. Excluding one vertex gives a witness that bypasses it.
function walk(byId:Process['byId'],start:number,skip?:number){
  const prev=new Map<number,number>()
  if(!byId.has(start)||start===skip)return prev
  prev.set(start,0)
  for(const id of prev.keys()){
    for(const {to} of byId.get(id)!.edges)if(to!==skip&&byId.has(to)&&!prev.has(to))prev.set(to,id)
  }
  return prev
}
export function trace(prev:Map<number,number>,id:number){
  if(!prev.has(id))return []
  const path=[]
  for(let n=id;n;n=prev.get(n)!)path.push(n)
  return path.reverse()
}
export function readProcess(source:string):Process{
  const steps:Step[]=[],byId=new Map<number,Step>(),issues:string[]=[],inferred:number[]=[]
  let page=1,line=0
  if(source.length>limit)issues.push('Use a shorter file, up to 300,000 characters.')
  for(const raw of source.slice(0,limit).split(/\r?\n/)){
    line++
    const text=raw.trim()
    if(text==='--- page ---'){page++;line=0;continue}
    if(!text||text.startsWith('#'))continue
    const warn=(msg:string)=>issues.push('Page '+page+', line '+line+' · '+msg)
    if(steps.length>=500||issues.length>=100){warn('Stopped reading. Use up to 500 steps and fix earlier issues.');break}
    if(text.length>2000){warn('Line too long. Put each step on its own line.');continue}
    const match=text.match(/^(?:step\s+)?(\d{1,6})[.:)]\s*(.+)$/i)
    if(!match){warn('Expected a numbered step. Check “'+text.slice(0,75)+'”.');continue}
    const id=Number(match[1])
    if(!id||byId.has(id)){warn('Use a unique positive step number. Found '+id+'.');continue}
    const parts=match[2].split(/\s*(?:->|→)\s*/)
    const labels=parts[0].split('|').map(v=>v.trim())
    const title=labels.at(-1)!,role=labels.length>1?labels[0]:''
    if(!title||title.length>500||labels.length>2||role.length>150||parts.length>2){warn('Use one action with one arrow and optional owner.');continue}
    const edges:Branch[]=[],implicit=parts.length===1
    if(implicit){
      inferred.push(id)
      if(/\b(if|otherwise|unless|go to|goto|return to|repeat|skip|else|stop|jump|except)\b/i.test(title))warn('Write the conditional routes explicitly.')
    }else{
      const destinations=parts[1].split(';')
      for(const token of destinations){
        const branch=token.trim().match(/^(?:([^:;]+):\s*)?(?:step\s+)?([1-9]\d{0,5}|end)\.?$/i)
        const label=branch?.[1]?.trim()??''
        if(!branch||destinations.length>1&&!label||label.length>160||edges.some(e=>e.label.toLowerCase()===label.toLowerCase())){
          warn('Use a step number, END, or distinct routes like yes: 2; no: 3.');break
        }
        edges.push({label,to:/^end$/i.test(branch[2])?0:Number(branch[2])})
      }
    }
    const step={id,title,role,raw,line,page,edges,implicit}
    steps.push(step);byId.set(id,step)
  }
  if(!steps.length)issues.push('Add numbered instructions to map a workflow.')
  const incoming=new Map<number,number[]>(),canExit=new Set<number>()
  steps.forEach((s,i)=>{
    if(s.implicit)s.edges.push({label:'',to:steps[i+1]?.id??0})
    for(const {to} of s.edges){
      if(!to)canExit.add(s.id)
      else if(!byId.has(to))issues.push(locationOf(s)+' · Step '+s.id+' points to missing step '+to+'.')
      else {if(!incoming.has(to))incoming.set(to,[]);incoming.get(to)!.push(s.id)}
    }
  })
  for(const id of canExit)for(const parent of incoming.get(id)??[])canExit.add(parent)
  const start=steps[0]?.id??0,reachable=walk(byId,start)
  return {steps,byId,issues,inferred,start,reachable,canExit,unreachable:steps.filter(s=>!reachable.has(s.id))}
}
export function explicit(source:string,m:Process){
  if(m.issues.length)throw Error('Resolve document issues first.')
  let index=0
  return source.split(/\r?\n/).map(line=>{
    if(!line.trim()||line.trim()==='--- page ---'||line.trim().startsWith('#'))return line
    const s=m.steps[index++]
    return s.implicit?line.trimEnd()+' -> '+(s.edges[0].to||'END'):line
  }).join('\n')
}
export function anchored(m:Process,r:Rule):Rule{
  return isPair(r.kind)&&m.byId.has(r.a!)&&m.byId.has(r.b!)?{...r,anchor:[nameOf(m,r.a),nameOf(m,r.b)]}:r
}
export function check(m:Process,r:Rule):Outcome{
  const result=(state:Outcome['state'],reason:string,path:number[]=[]):Outcome=>({state,reason,path})
  const review=(s:string)=>result('Review',s)
  const {byId,reachable}=m
  if(m.issues.length||m.inferred.length)return review('Confirm all routes and resolve document issues before running checks.')
  const path=(n:number)=>trace(reachable,n)
  const stop=Array.from(reachable.keys()).find(n=>byId.get(n)!.edges.some(e=>!e.to))
  const example=path(stop??m.start)
  if(r.kind==='coverage'){
    const s=m.unreachable[0]
    return s?result('Fail',m.unreachable.length+' unreachable. No route from the start to “'+s.title+'”.',[s.id]):result('Pass','All '+m.steps.length+' steps are reachable from the start.',example)
  }
  if(r.kind==='owner'||r.kind==='exit'){
    const owner=r.kind==='owner',bad=Array.from(reachable.keys()).filter(id=>owner?!byId.get(id)!.role:!m.canExit.has(id))
    const n=bad[0]
    return n?result('Fail','“'+nameOf(m,n)+'” '+(owner?'has no owner.':'has no route to END.')+' '+bad.length+' affected.',path(n)):
      result('Pass',owner?'All reachable steps have owners.':'Every reachable step can reach END. A loop could still repeat.',example)
  }
  const a=r.a!,b=r.b!
  if(!byId.has(a)||!byId.has(b)||a===b)return review('Missing or identical endpoints. Choose two different steps.')
  if(r.anchor&&(r.anchor[0]!==nameOf(m,a)||r.anchor[1]!==nameOf(m,b)))return review('A rule endpoint was renamed or renumbered. Review the step names and reselect them.')
  if(r.kind==='before'){
    if(!reachable.has(b))return review('The destination is unreachable. Check its incoming routes.')
    const bypass=trace(walk(byId,m.start,a),b)
    return bypass.length?result('Fail','“'+nameOf(m,b)+'” can happen without “'+nameOf(m,a)+'”.',bypass):
      result('Pass','All routes to “'+nameOf(m,b)+'” include “'+nameOf(m,a)+'” first.',path(b))
  }
  if(!reachable.has(a))return review('The starting step of this rule is unreachable.')
  const leg=trace(walk(byId,a),b),route=leg.length?path(a).concat(leg.slice(1)):path(a)
  const ok=r.kind==='reach'?!!leg.length:!leg.length
  return result(ok?'Pass':'Fail',(leg.length?'A route exists':'No route exists')+' from “'+nameOf(m,a)+'” to “'+nameOf(m,b)+'”.',route)
}
export function changes(base:Process,draft:Process){
  return [...new Set([...base.byId.keys(),...draft.byId.keys()])].filter(id=>{
    const a=base.byId.get(id),b=draft.byId.get(id)
    return !a||!b||a.title!==b.title||a.role!==b.role||JSON.stringify(a.edges)!==JSON.stringify(b.edges)||(id===base.start)!==(id===draft.start)
  })
}
// An action is mandatory for a destination iff the destination is unreachable
// after removing that action. Compare only stable, reachable identities. Keep
// one nearest witness per bypassed action so a long tail does not flood the UI.
export function shortcuts(base:Process,draft:Process){
  const found:{rule:Rule,affected:number}[]=[]
  if([base,draft].some(m=>m.issues.length||m.inferred.length)||base.start!==draft.start)return found
  const same=(id:number)=>base.reachable.has(id)&&base.byId.get(id)?.title===draft.byId.get(id)?.title
  for(const a of base.reachable.keys()){
    if(!same(a)||a===base.start)continue
    const old=walk(base.byId,base.start,a),next=walk(draft.byId,draft.start,a)
    const targets=Array.from(next.keys()).filter(b=>b!==a&&!old.has(b)&&same(b))
    if(targets.length)found.push({rule:anchored(base,{kind:'before',a,b:targets[0]}),affected:targets.length})
  }
  return found
}
export function compare(w:Review){
  const base=readProcess(w.base),draft=readProcess(w.draft)
  const tests=w.checks.map(rule=>{
    const r=rule.anchor?rule:anchored(base,rule)
    const a=check(base,r),b=check(draft,r)
    const delta=a.state==='Pass'&&b.state==='Fail'?'New failure':a.state==='Fail'&&b.state==='Pass'?'Fixed':''
    return {rule:r,base:a,draft:b,delta}
  })
  const changed=changes(base,draft)
  const skipped=changed.length?shortcuts(base,draft):[]
  return {base,draft,tests,changed,skipped}
}
// Use local retrieval to find candidate endpoints. Only a user-confirmed pair becomes a rule.
export function suggest(m:Process,question:string){
  const pair=question.trim().split(/\s+(?:must\s+(?:come|happen)\s+)?before\s+/i)
  if(pair.length!==2)return
  const files=m.steps.map(s=>({name:String(s.id),pages:[s.title]}))
  const [a,b]=pair.map(q=>Number(retrieve(q,files,1)[0]?.file))
  if(a&&b&&a!==b)return anchored(m,{kind:'before',a,b})
}
export function report(w:Review){
  const {base,draft,tests,changed,skipped}=compare(w)
  const quote=(s:string)=>'    '+s.replace(/[\n\r]/g,' ')
  const rows=['# Flowline workflow review','',quote(w.name),'','First listed step starts each version. Routes are possibilities. Conditions, timing and concurrent execution are not evaluated. Passing an exit check means a way out exists.','',
    '## Changes by step number','',...changed.flatMap(n=>[quote('Original · '+(base.byId.get(n)?.raw??'—')),quote('Draft    · '+(draft.byId.get(n)?.raw??'—')),''])]
  if(skipped.length)rows.push('## Newly bypassable steps','','These are structural differences. Decide which requirements apply.','',
    ...skipped.map(v=>quote(showRule(base,v.rule)+' · '+v.affected+' affected destinations')),'')
  for(const k of ['base','draft'] as const){
    const m=k==='base'?base:draft
    rows.push('## '+(k==='base'?'Original':'Draft'),'',
      m.steps.length+' steps. Entry '+m.start+'. '+m.unreachable.length+' unreachable. '+m.inferred.length+' inferred routes.','',...m.issues.map(quote),'')
    if(w.clips?.length){
      for(const s of m.steps){
        const c=clipAt(w,s)
        if(c)rows.push('[Step '+s.id+' · YouTube '+clock(c.seconds)+']('+watchURL(c)+')','',quote(s.title),'')
      }
    }
    tests.forEach(t=>{
      const o=t[k]
      rows.push('### '+o.state+(k==='draft'&&t.delta?' · '+t.delta:''),'',quote(showRule(m,t.rule)),quote(o.reason),'',
        ...o.path.map(n=>{const s=m.byId.get(n)!;return quote(locationOf(s)+'  '+s.raw)}),'')
    })
  }
  return rows.join('\n')
}
