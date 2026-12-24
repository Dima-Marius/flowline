import {words} from './intent'
import {Graph,parse} from './graph'

export type Point={label:string;line:number;task?:number}
export type Topic={label:string;first:number;last:number;points:Point[]}
export type Task={id:number;name:string;time:string;optional:boolean;done:boolean;line:number;repeat:'Once'|'Daily'|'Weekly'|'Unspecified';edited?:boolean;quantity?:string;price?:string}
export type Forecast={days:string;count:string;unit:string;currency:string;includeOptional:boolean}
export type TextPlan={source:string;title:string;topics:Topic[];tasks:Task[];example:boolean;warnings:string[];forecast:Forecast}

export function probablyText(source:string){
  const first=source.trim().split('\n')[0]
  if(!first||/^[{[]|->|=>|→|\t|^https?:\/\//.test(first))return false
  if(/^#{1,6}\s/.test(first)||/^\s*[-*•] /.test(first))return true
  const lines=source.trim().split(/\r?\n/).filter(s=>s.trim()).slice(0,8)
  if(/[,;]/.test(first)){
    const sep=first.includes(';')?';':','
    if(lines.length>1&&lines.every(l=>l.split(sep).length===first.split(sep).length)&&!lines.some(l=>/[.!?]\s*$/.test(l)&&l.length>60))return false
    if(lines.length===1&&(!/[.!?]\s*$/.test(first)&&words(first).length<10||/,\s*[\d.]+\s*$/.test(first)))return false
  }
  return /\p{L}/u.test(source)&&(lines.length>1||words(first).length>=3)
}

export const clean=(s:string)=>s.trim().replace(/^#{1,6}\s+|^[-*•+]\s+(?:\[[ xX]\]\s*)?|^\d{1,3}[.)]\s+/,'')
  .replace(/\*\*|__|\x60/g,'').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/\s+/g,' ').trim()
const shorten=(s:string,n=54)=>s.length<=n?s:s.slice(0,n-1).replace(/\s+\S*$/,'')+'…'
const initial=(s:string)=>s.slice(0,1).toUpperCase()+s.slice(1)
const concise=(s:string)=>initial(s.replace(/^(?:(?:i|we)\s+(?:will\s+|plan to\s+|should\s+|must\s+|need to\s+)?|please\s+)(?:also\s+|carefully\s+|regularly\s+)*/i,'').replace(/[.:;]$/,'').trim())

// Small local multinomial Naive Bayes classifier. It ranks candidate actions in
// prose. It cannot change a number, assign a time, or authorize an action.
const training=[
 ['I will measure each portion','I will also check the door','We will review the results','I will regularly monitor progress','We must confirm the guests','Alex will call the driver','I need to buy supplies','They should contact the producer','Replace the filter daily','Clean the equipment weekly','Check all tools every day','Prepare the materials','Send a photo to the client','I will observe changes','Review and approve the order','Please arrange a meeting','Remember to collect the package','Track the budget each week','I plan to call them','We should follow up tomorrow','Organize the supplies','Review assignments every morning','I will book the tickets','Mara needs to send a message','I must check the inventory'],
 ['The goal is to create a better experience','This plan focuses on quality','A good routine will help prevent errors','Large quantities are important','The park is open every day','This is a good starting point','The product contains several elements','They are based on our recommendations','I prefer using different methods','The example could be useful','Systems change over time','An introduction to music','Plants need water to grow','The purpose is to explain the process','Daily visits are welcome','I may also consider another option','Our aim is to understand the situation','We have an example schedule','The results will be published next month','The room is available','Costs depend on the weight','My plan will focus on sustainability','The outcome is not guaranteed','They know when to expect changes','The site offers online lessons']
]
function fit(){
  const features=(s:string)=>{
    const a=words(s).slice(0,18)
    return [...a,'^'+a[0],...a.slice(1).map((w,i)=>a[i]+' '+w)]
  }
  const vocab=new Set<string>()
  const data=training.map(samples=>{
    const counts=new Map<string,number>()
    let total=0
    for(const text of samples)for(const token of features(text)){vocab.add(token);counts.set(token,(counts.get(token)??0)+1);total++}
    return {counts,total}
  })
  return (s:string)=>{
    const x=features(s).filter(k=>vocab.has(k))
    const [a,b]=data.map(({counts,total})=>x.reduce((sum,k)=>sum+Math.log((1+(counts.get(k)??0))/(total+vocab.size)),0))
    return 1/(1+Math.exp(b-a))
  }
}
const actionScore=fit()
const timeRE=/\b(?:(?:[01]?\d|2[0-3]):[0-5]\d(?:[ \t]*[ap]\.?m\.?)?|(?:0?[1-9]|1[0-2])[ \t]*[ap]\.?m\.?)(?!\w)/gi
const optionalRE=/\b(optional(?:ly)?|if (?:needed|necessary|required|desired|possible|available)|as (?:needed|required)|when necessary|if time permits|may also|could also)\b/i
export function time24(s:string){
  const match=s.match(/^(\d{1,2})(?::(\d\d))?\s*([ap])?m?$/)
  if(!match)return ''
  let h=Number(match[1])
  if(match[3]){
    if(h===0||h>12)return ''
    h=h%12+(match[3]==='p'?12:0)
  }
  return String(h).padStart(2,'0')+':'+(match[2]||'00')
}
const recurrence=(s:string):Task['repeat']=>/\b(?:every day|each day|daily|every morning|each morning|every night)\b/i.test(s)?'Daily':/\b(?:weekly|each week|every week)\b/i.test(s)?'Weekly':'Unspecified'
const safety=/\b(?:avoid|never|not|cannot|don't|mustn’t|without|no more|no less|shouldn't|mustn't|do not)\b/i
const splitSentences=(s:string)=>s.replace(/\b([ap])\.m\./gi,'$1m').split(/(?<=[.!?])\s+(?=[\p{Lu}\d])/u).map(x=>x.trim()).filter(Boolean)
function timedName(sentence:string,t:string){
  const [before,after]=sentence.split(t)
  const left=before.replace(/\s*(?:\bat|\bfrom)?\s*\(?\s*$/i,'').trim()
  const right=after.replace(/^[)\s:,\-–—]+/,'').trim()
  if(!left||/^(?:morning|afternoon|evening|night|noon|breakfast|lunch|dinner)$/i.test(left)&&right)return right||left||'Scheduled item'
  if(!right||right==='.')return left
  if(/^(?:if |when |unless |on |every |by |before |after |mon|tue|wed|thu|fri|sat|sun)/i.test(left))return left+' '+right
  return left+' · '+right
}
function extractTasks(lines:string[],warnings:string[]){
  const tasks:Task[]=[],notes:Task[]=[]
  let context=''
  const add=(name:string,time:string,line:number,repeat:Task['repeat'],optional:boolean)=>{
    name=shorten(name.trim().replace(/[.;]+$/,''),240)
    if(!name)return
    const list=time?tasks:notes
    if(list.length<501)list.push({id:tasks.length+notes.length+1,name:initial(name),time,line,repeat,optional,done:false})
  }
  for(const [i,raw] of lines.entries()){
    if(!raw.trim())continue
    if(/^#{1,6}\s+/.test(raw.trim())){context=clean(raw);continue}
    const text=clean(raw)
    for(const sentence of splitSentences(text)){
      const matches=Array.from(sentence.matchAll(timeRE))
      if(matches.length){
        // Avoid presenting two independent events for one time range.
        const range=matches.length===2&&/^\s*(?:to|until|[-–—])\s*$/i.test(sentence.slice(matches[0].index!+matches[0][0].length,matches[1].index!))
        if(range||matches.length>1&&!/[;,]/.test(sentence)){
          warnings.push('Line '+(i+1)+' contains multiple times. Review it before adding a task.');continue
        }
        const pieces=matches.length===1?[sentence]:sentence.split(/[;,]\s*(?=(?:at\s+)?\d)/i)
        if(matches.length!==pieces.length){warnings.push('Check the time references on line '+(i+1)+'.');continue}
        for(const [j,match] of matches.entries()){
          const t=time24(match[0].replace(/\./g,'').toLowerCase())
          if(!t){warnings.push('Check the time on line '+(i+1)+'.');continue}
          const label=timedName(pieces[j],match[0])
          const rep=recurrence(pieces[j])
          add(label,t,i+1,rep==='Unspecified'?recurrence(context):rep,optionalRE.test(pieces[j])||/^(if|unless)\b/i.test(pieces[j]))
        }
      }else if(!safety.test(sentence)&&!/\b(?:may|might|could|depending on|will be|will help|will focus|for example)\b/i.test(sentence)){
        for(const part of sentence.split(/\s+and\s+(?=regularly |daily |weekly |every |then )/i)){
          const action=concise(part).replace(/^regularly\s+/i,'')
          const explicit=/^(?:i|we|[\p{Lu}][\p{L}-]+)\s+(?:will|must|need(?:s)? to|should)\s+/iu.test(part)||/^\s*[-*]\s+\[[ xX]\]/.test(raw)
          const recurring=recurrence(part)!=='Unspecified'||/\bregularly\b/i.test(part)
          if(action.length>2&&(explicit&&actionScore(part)>.48||recurring&&actionScore(part)>.6||actionScore(part)>.91||/^\s*[-*]\s+\[[ xX]\]/.test(raw))){
            if(notes.length<501&&!notes.some(n=>n.name.toLowerCase()===action.toLowerCase())){
              add(initial(action),'',i+1,recurrence(part),optionalRE.test(part))
              if(/^\s*[-*]\s+\[[xX]\]/.test(raw))notes[notes.length-1].done=true
            }
          }
        }
      }
    }
    if(!text.match(timeRE))context=(context+' '+text).slice(-470)
  }
  if(tasks.length+notes.length>500)warnings.push('Only the first 500 tasks are shown, prioritizing timed entries.')
  return [...tasks.sort((a,b)=>a.time.localeCompare(b.time)),...notes].slice(0,500)
}
const filler=new Set(words('it its my for from their this with that these those your each they will into also our and the are was should have all about when them then more were there her his only which to a of is on in'))
const keyTokens=(s:string)=>new Set(words(s).filter(w=>w.length>2&&!filler.has(w)))
type Group={label:string,first:number,last:number}
function sectionGroups(lines:string[],titleIndex:number,warnings:string[]){
  const headings:Group[]=[]
  for(const [i,raw] of lines.entries()){
    if(i===titleIndex)continue
    const s=raw.trim()
    const heading=/^#{1,6}\s+/.test(s)||/^\d{1,3}[.)]\s+\D/.test(s)&&s.length<85&&!/[.!?]$/.test(s)&&!!lines[i+1]?.trim()&&!/^\d+[.)]\s/.test(lines[i+1])||
      /^(?:\*\*)?[\p{L}][\p{L} '\-]{1,60}:(?:\*\*)?$/u.test(s)&&!/\bexample|could be|such as/i.test(s)
    if(heading&&clean(s)){if(headings.length)headings.at(-1)!.last=i;headings.push({label:clean(s).replace(/^\d+[.)]\s*|:$/g,''),first:i+1,last:lines.length})}
  }
  const main=headings.filter(h=>!/^(?:intro(?:duction)?|overview|conclusion|summary)$/i.test(h.label))
  if(main.length&&main.length<headings.length)warnings.push('Introductory or closing sections remain searchable in the source.')
  let groups=main.length?main:headings
  if(!groups.length){
    const populated=lines.map((l,i)=>({l,i})).filter(({l,i})=>l.trim()&&i!==titleIndex)
    let prev=-2
    for(const {i} of populated){
      if(i!==prev+1||i-groups.at(-1)!.first>=5)groups.push({label:'',first:i+1,last:i+1})
      else groups.at(-1)!.last=i+1
      prev=i
    }
  }
  if(!groups.length)groups.push({label:'',first:1,last:lines.length})
  if(groups.length>40){
    warnings.push('Showing the first 40 topics. You can search the complete original.')
    groups=groups.slice(0,40)
  }
  return groups
}
function keyTitle(s:string){
  const hit=s.match(/^(.{3,42}?)\s+(?:is|are|describes?|means?|refers? to|includes?|carry|provide[s]?|will|must|can)\s/i)
  return shorten(hit?.[1]??s.split(/[.,:!?]/)[0],46)||'Notes'
}
// Extractive highlights use within-section term frequency and document frequency.
// Keep original line references, even after a user rewrites the displayed labels.
function highlight(sentence:string){
  const s=concise(sentence)
  const cap=sentence.match(/\b(no more than|at most|up to|at least|maximum of|minimum of|less than|more than)\s+[\d,.]+\s*%?/i)
  if(cap)return shorten(initial(sentence.split(/\s(?:will|should|must|are|is|can|have)\b/i)[0].slice(0,30))+' · '+cap[0].trim())
  if(safety.test(s))return shorten(s)
  const detail=s.match(/(?:include a combination of |include |such as |based on |containing |appropriate for )(.{5,55})(?:$|, which\b)/i)
  return initial(shorten(detail?.[1]??s.split(/\s(?:to make sure|rather than|that contains|to ensure|in order to|to encourage|which is|and discuss)\s/i)[0],56))
}
export function analyzeText(source:string,title=''):TextPlan{
  if(typeof source!=='string'||!source.trim())throw Error('Paste a paragraph or upload a text document first.')
  if(source.length>300000)throw Error('Use up to 300,000 characters.')
  const lines=source.split(/\r?\n/)
  const warnings:string[]=[]
  const first=lines.findIndex(s=>s.trim())
  const one=lines[first].trim()
  const titleIndex=/^#\s/.test(one)||one.length<85&&/^[\p{L}]/u.test(one)&&!/[.?!:]$/.test(one)&&!one.match(timeRE)&&lines.slice(first+1).some(l=>l.trim())&&!lines[first+1]?.trim()?first:-1
  const name=title.trim()||(titleIndex!==-1?clean(one).replace(/^(?:a |an )?\d+[- ]word plan for /i,''):keyTitle(clean(one)))
  const tasks=extractTasks(lines,warnings)
  const groups=sectionGroups(lines,titleIndex,warnings)
  const freq=new Map<string,number>()
  const sections=groups.map(g=>{
    const rows:{sentence:string;line:number;tokens:Set<string>}[]=[]
    const counts=new Map<string,number>()
    for(let n=g.first+(g.label?1:0);n<=g.last;n++){
      for(const sentence of splitSentences(clean(lines[n-1]))){
        if(!sentence||sentence.endsWith(':'))continue
        const tokens=keyTokens(sentence)
        for(const t of tokens)counts.set(t,(counts.get(t)??0)+1)
        rows.push({sentence,line:n,tokens})
      }
    }
    for(const t of counts.keys())freq.set(t,(freq.get(t)??0)+1)
    return {g,rows,counts}
  })
  const topics=sections.map(({g,rows,counts})=>{
    const timed=tasks.filter(t=>t.time&&t.line>=g.first&&t.line<=g.last)
    const points:Point[]=[]
    if(timed.length>=2){
      for(const t of timed.slice(0,3))points.push({label:t.time+' · '+shorten(t.name,32),line:t.line,task:t.id})
    }else{
      const best=rows.map(({sentence,line,tokens},index)=>{
        const importance=Array.from(tokens).reduce((n,t)=>n+(1+Math.log(counts.get(t)!))*Math.log(1+groups.length/freq.get(t)!),0)/Math.max(1,tokens.size)
        return {label:highlight(sentence),line,index,score:importance+(/[\d%]|\b(?:must|avoid|never|daily|weekly|regularly|will include|will observe|when necessary)\b/i.test(sentence)?2:0)+1/(1+index)}
      }).filter(v=>v.label).sort((a,b)=>b.score-a.score)
      for(const {line,label} of best.slice(0,2).sort((a,b)=>a.index-b.index))points.push({line,label})
    }
    return {...g,label:shorten(g.label||keyTitle(rows[0]?.sentence??'Notes'),80),points}
  })
  const example=/\b(?:example|sample|proposed|possible|illustrative|suggested)\s+(?:daily\s+|feeding\s+)?(?:schedule|routine|plan|itinerary)\b/i.test(source)
  if(example)warnings.unshift('These times come from an example schedule. Verify them before exporting.')
  if(tasks.some(t=>!t.time))warnings.push('Some actions have no time. They stay off the calendar until you assign one.')
  if(!tasks.length)warnings.push('No clear actions found. Select a passage to add one.')
  const cats=/\bcats?\b/i.test(source)&&/\b(?:feed|feeding|meals?|food)\b/i.test(source)
  return {title:shorten(name||'Untitled notes',160),source,topics,tasks,example,warnings:warnings.slice(0,15),
    forecast:{days:'30',unit:cats?'cats':'people',count:'',currency:'€',includeOptional:false}}
}

// All calculated values belong to a scenario. They do not overwrite source facts.
export const ordered=(p:TextPlan)=>[...p.tasks].sort((a,b)=>(a.time||'z').localeCompare(b.time||'z'))
export function visiblePoints(p:TextPlan,topic:Topic){
  return topic.points.flatMap(point=>{
    if(!point.task)return [point]
    const task=p.tasks.find(t=>t.id===point.task)
    return task?[{...point,label:(task.time?task.time+' · ':'')+shorten(task.name,32)}]:[]
  })
}
export function editTask(p:TextPlan,task:Task){
  const found=p.tasks.some(t=>t.id===task.id)
  return {...p,tasks:found?p.tasks.map(t=>t.id===task.id?task:t):[...p.tasks,task]}
}
export function removeTask(p:TextPlan,id:number){
  return {...p,tasks:p.tasks.filter(t=>t.id!==id),topics:p.topics.map(t=>({...t,points:t.points.filter(v=>v.task!==id)}))}
}
export function validTextPlan(p:TextPlan){
  const str=(s:string,n:number)=>typeof s==='string'&&s.length<=n
  if(!p||!str(p.source,300000)||!p.source.trim()||!str(p.title,160)||!p.title.trim()||typeof p.example!=='boolean')return false
  const lines=p.source.split(/\r?\n/).length
  const line=(n:number)=>Number.isInteger(n)&&n>=1&&n<=lines
  const f=p.forecast
  const numeric=(s?:string)=>s===undefined||typeof s==='string'&&s.length<=18
  return !!f&&str(f.days,18)&&str(f.count,18)&&['cats','people','items'].includes(f.unit)&&['€','$','RON'].includes(f.currency)&&typeof f.includeOptional==='boolean'&&
    Array.isArray(p.warnings)&&p.warnings.length<=16&&p.warnings.every(s=>str(s,300))&&
    Array.isArray(p.tasks)&&p.tasks.length<=500&&p.tasks.every(t=>t&&Number.isSafeInteger(t.id)&&t.id>=1&&t.id<=999999&&(line(t.line)||t.line===0)&&str(t.name,240)&&!!t.name.trim()&&
      str(t.time,5)&&(!t.time||/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t.time))&&['Daily','Once','Weekly','Unspecified'].includes(t.repeat)&&
      typeof t.done==='boolean'&&typeof t.optional==='boolean'&&(t.edited===undefined||typeof t.edited==='boolean')&&numeric(t.quantity)&&numeric(t.price))&&
    new Set(p.tasks.map(t=>t.id)).size===p.tasks.length&&
    Array.isArray(p.topics)&&p.topics.length>0&&p.topics.length<=40&&p.topics.every(t=>t&&str(t.label,100)&&line(t.first)&&line(t.last)&&t.first<=t.last&&
      Array.isArray(t.points)&&t.points.length<=6&&t.points.every(v=>v&&str(v.label,240)&&line(v.line)&&(v.task===undefined||p.tasks.some(a=>a.id===v.task))))
}

const readNumber=(s:string|undefined,whole=false,max=1000000)=>{
  if(!s||!(whole?/^\d+$/:/^\d+(?:[.,]\d+)?$/).test(s.trim()))return undefined
  const n=Number(s.replace(',','.'))
  return n>max||n<0||whole&&n===0?undefined:n
}
export function estimate(p:TextPlan){
  const f=p.forecast,days=readNumber(f.days,true,3660),count=readNumber(f.count,true,10000)
  const daily=p.tasks.filter(t=>t.time&&t.repeat==='Daily')
  const included=daily.filter(t=>!t.optional||f.includeOptional)
  const entries=included.map(task=>{
    const quantity=readNumber(task.quantity),price=readNumber(task.price)
    const per=quantity&&days?quantity*days:undefined
    const total=per&&count?per*count:undefined
    const cost=total&&price!==undefined?total*price/(f.unit==='cats'?1000:1):undefined
    return {task,per,total,cost}
  })
  const units=entries.length&&entries.every(x=>x.total!==undefined)?entries.reduce((n,x)=>n+x.total!,0):undefined
  const cost=entries.length&&entries.every(x=>x.cost!==undefined)?entries.reduce((n,x)=>n+x.cost!,0):undefined
  return {days,count,daily,entries,units,cost,visits:days&&entries.length?days*entries.length:undefined}
}
export const amount=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:2})
export function checklist(p:TextPlan){
  const tasks=ordered(p).map(t=>'- ['+(t.done?'x':' ')+'] '+[t.time||'No time',t.name,t.repeat,t.optional?'Optional':'',t.line?'Line '+t.line:'Added manually',t.edited?'Edited':''].filter(Boolean).join(' · '))
  return [p.title,'',p.example?'Based on a sample schedule. Check times and conditions.':'',...tasks,'','Topics','',...p.topics.flatMap(t=>[t.label,...visiblePoints(p,t).map(point=>'  - '+point.label+' (line '+point.line+')'),''])].join('\n')
}
export function shopping(p:TextPlan){
  const f=p.forecast,e=estimate(p)
  if(!e.units||!e.count)throw Error('Fill in the quantities first.')
  const unit=f.unit==='cats'?' g':' units'
  return [p.title+' · supply estimate',e.count+' '+f.unit+' · '+e.days+' days',f.includeOptional?'Optional entries included daily':'Optional entries excluded','',
    ...e.entries.map(x=>x.task.time+'  '+x.task.name+' · '+amount(x.total!)+unit+(x.cost===undefined?'':' · '+f.currency+' '+amount(x.cost))),
    '',e.cost===undefined?'Missing prices. No total cost calculated.':'Estimated total cost '+f.currency+' '+amount(e.cost),
    'Uses your quantities for daily timed entries. Check the original plan before using these figures.'].join('\n')
}
function icsText(s:string){
  return s.replace(/\\/g,'\\\\').replace(/\r\n?|\n/g,'\\n').replace(/[,;]/g,'\\$&')
}
function fold(s:string){
  const enc=new TextEncoder()
  let out='',length=0
  for(const ch of s){
    const size=enc.encode(ch).length
    if(length+size>75){out+='\r\n ';length=1}
    out+=ch;length+=size
  }
  return out
}
export function calendar(p:TextPlan,date:string,includeOptional:boolean,until:string){
  const dates=[date,until]
  if(dates.some(d=>!/^\d{4}-\d\d-\d\d$/.test(d)||isNaN(Date.parse(d))||new Date(d).toISOString().slice(0,10)!==d)||until<date)throw Error('Choose a valid start and end date.')
  const days=Math.round((Date.parse(until)-Date.parse(date))/86400000)+1
  if(days>366)throw Error('Choose a period up to 366 days.')
  const stamp=new Date().toISOString().slice(0,19).replace(/[-:]/g,'')+'Z'
  const out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Flowline//Text plan//EN','CALSCALE:GREGORIAN']
  const tasks=ordered(p).filter(t=>t.time&&(!t.optional||includeOptional))
  if(!tasks.length)throw Error('Select at least one timed item.')
  for(const t of tasks){
    const count=t.repeat==='Daily'?days:t.repeat==='Weekly'?Math.ceil(days/7):1
    out.push('BEGIN:VEVENT','UID:'+Date.now()+'-'+t.id+'@flowline.local','DTSTAMP:'+stamp,
      'DTSTART:'+date.replace(/-/g,'')+'T'+t.time.replace(':','')+'00',
      'SUMMARY:'+icsText((t.optional?'Optional · ':'')+t.name),'DESCRIPTION:'+icsText(p.title+(t.line?' · line '+t.line:'')))
    if(count>1)out.push('RRULE:FREQ='+t.repeat.toUpperCase()+';COUNT='+count)
    out.push('END:VEVENT')
  }
  out.push('END:VCALENDAR','')
  return out.map(fold).join('\r\n')
}
// The diagram editor has a 32-node limit. Keep the whole text plan separate.
export function diagramCopy(p:TextPlan):Graph{
  const topics=p.topics.slice(0,31)
  const seen=new Set<string>()
  function unique(s:string){
    const label=shorten(s.replace(/[\n\r]+/g,' ').trim(),46)||'Note'
    let name=label,i=2
    while(seen.has(name))name=label+' ('+(i++)+')'
    seen.add(name);return name
  }
  const root=unique(p.title),branches=topics.map(t=>unique(t.label))
  const records=branches.map(to=>({From:root,To:to}))
  for(let n=0;n<6;n++)topics.forEach((topic,i)=>{
    const point=visiblePoints(p,topic)[n]
    if(point&&seen.size<32)records.push({From:branches[i],To:unique(point.label)})
  })
  return parse({title:p.title,raw:JSON.stringify(records)})
}
