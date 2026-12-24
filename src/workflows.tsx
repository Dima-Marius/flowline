import * as React from 'react'
import {I} from './icons'
import {Modal} from './dialogs'
import {Studio,download} from './project'
import {Graph} from './graph'
import {Process,Rule,Review,Step,compare,showRule,nameOf,locationOf,trace,report} from './workflow'
import {cases,copyReview} from './workflowCases'
import {TextPlan} from './textPlan'
import {RuleForm,SourceForm,StepForm} from './workflowForms'
import {YouTubeForm,YouTubeMark,VideoSource} from './videoUI'
import {clipAt,clock} from './video'

type View='trace'|'steps'|'changes'
type Dialog='new'|'edit'|'fix'|'gallery'|'check'|'add'|'step'|'youtube'|'clip'
type Props={viewText:(p:TextPlan)=>void,studio:Studio,set:(s:Studio)=>void,g:Graph}
const label=(m:Process,id:number)=>id?nameOf(m,id):'END'
function StepCard({s,changed,active,select,time}:{s:Step,changed:boolean,active:boolean,select:()=>void,time?:number}){
  return <button aria-pressed={active} className={'wfStep'+(changed?' revised':'')} onClick={select}>
    <span className="wfNum">{s.id}</span>
    <span className="wfGrow"><strong>{s.title}</strong><small>{s.role||'Unassigned'}{changed&&<em>Changed</em>}{time!==undefined&&<span className="ytTime"><YouTubeMark/>{clock(time)}</span>}</small></span>
    <I name={s.edges.length>1?'split':s.edges[0]?.to===0?'check':'right'} size={18}/>
  </button>
}
export function Workflows({studio,set,g,viewText}:Props){
  const w=studio.workflow??cases[0]
  const {base,draft,tests,changed,skipped}=React.useMemo(()=>compare(w),[w])
  const suggestions=skipped.filter(v=>!tests.some(t=>t.rule.kind==='before'&&t.rule.a===v.rule.a&&t.rule.b===v.rule.b))
  const [dialog,open]=React.useState<Dialog>(),[focus,select]=React.useState<number>(),[version,switchTo]=React.useState<'base'|'draft'>('draft')
  const [view,change]=React.useState<View>('trace'),[index,choose]=React.useState(0),[query,search]=React.useState('')
  const [route,explore]=React.useState<number[]>(),[pending,replace]=React.useState<Review>()
  const surface=React.useRef<HTMLDivElement>(null)
  const m=version==='base'?base:draft
  const test=tests[index],out=test?.[version]
  const path=route??(out?.path.length?out.path:m.start?[m.start]:[])
  const selected=focus??path.find(n=>changed.includes(n))??(w.clips?.length?path.find(n=>clipAt(w,m.byId.get(n))):undefined)??path.at(-1)??m.start
  const item=m.byId.get(selected),current=cases.find(c=>c.base===w.base&&c.draft===w.draft)
  const clip=clipAt(w,item)
  const repair=current?.repair
  const failed=tests.filter(t=>t[version].state==='Fail').length
  const pass=tests.filter(t=>t[version].state==='Pass').length
  const review=tests.length-pass-failed
  const custom=studio.workflow&&!cases.some(c=>JSON.stringify(copyReview(c))===JSON.stringify(w))
  function close(){open(undefined);replace(undefined)}
  function reset(v:View='trace'){change(v);select(undefined);explore(undefined);search('');if(surface.current)surface.current.scrollTop=0}
  function update(a:Review,idx=0){
    set({...studio,workflow:copyReview(a)});close();reset();choose(idx);switchTo('draft')
  }
  function saveRule(r:Rule){
    const checks=w.checks.slice(),at=dialog==='add'?checks.length:index
    checks[at]=r;update({...w,checks},at)
  }
  function follow(next:number[]){
    change('trace');explore(next);select(next.at(-1))
    requestAnimationFrame(()=>{if(surface.current)surface.current.scrollTop=surface.current.scrollHeight})
  }
  function openStep(s:Step){const road=trace(m.reachable,s.id);follow(road.length?road:[s.id])}
  const steps=m.steps.filter(s=>!query||(s.id+' '+s.title+' '+s.role+' '+s.edges.map(e=>e.label).join(' ')+' '+(clipAt(w,s)?.excerpt??'')).toLowerCase().includes(query.toLowerCase()))
  const count=(n:number,s:string)=>n+' '+s+(n===1?'':'s')
  const counts=[count(m.steps.length,'step'),count(m.steps.filter(s=>s.edges.length>1).length,'decision'),count(new Set(m.steps.map(s=>s.role).filter(Boolean)).size,'owner')]
  const result=route?'Exploring a route':out?.state==='Fail'?'Failed check':out?.state==='Pass'?'Passed check':out?'Check needs review':'No checks yet'
  return <div className="labspace wfPage"><div className="wfWrap">
    <div className="wfHead">
      <div>
        <button className="wfCases" onClick={()=>open('gallery')}><I name="table" size={15}/>10 examples<I name="down" size={14}/></button>
        <h1>{w.name}</h1>
        <p>{counts.join('  ·  ')}</p>
      </div>
      <div className="wfRow">
        <button className="outline ytOpen" onClick={()=>open('youtube')}><YouTubeMark/>YouTube</button>
        <button className="outline" onClick={()=>download(report(w),'Workflow-review.md','text/markdown')}><I name="export" size={16}/>Report</button>
        <button className="outline" onClick={()=>open('edit')}><I name="edit" size={16}/>Edit steps</button>
        <button className="primary" onClick={()=>open('new')}><I name="plus" size={17}/>New workflow</button>
      </div>
    </div>
    <div className={'wfGrid'+(clip&&view==='trace'?' ytGrid':'')}>
      <section className="wfPanel">
        <div className="wfBar">
          <div className="wfViews">{([['trace','Route'],['steps','All steps'],['changes','Changes · '+changed.length]] as const).map(([v,n])=>
            <button key={v} aria-pressed={view===v} onClick={()=>reset(v)}>{n}</button>)}</div>
          <div className="wfTabs">{(['base','draft'] as const).map(k=><button key={k} aria-pressed={version===k} onClick={()=>{switchTo(k);reset(view==='changes'?'trace':view)}}>{k==='base'?'Original':'Draft'}</button>)}</div>
        </div>
        {view==='trace'&&<div className={'wfSummary '+(route?'':out?.state??'')}>
          <div><b>{result}</b><p>{route?'Choose a branch to keep walking, or return to the check.':out?.reason??'Add a check to test the draft.'}</p></div>
          {route?<button className="outline small" onClick={()=>reset()}>Back to check</button>:repair&&version==='draft'&&index===0&&out?.state==='Fail'&&<button className="outline small" onClick={()=>open('fix')}>Review fix<I name="arrow" size={15}/></button>}
        </div>}
        {view==='steps'&&<div className="wfSearch"><input placeholder="Find a step, owner or route…" aria-label="Find a step" value={query} onChange={e=>search(e.target.value)}/><small>{steps.length} results</small></div>}
        <div ref={surface} className={'wfSurface '+view}>
          {view==='trace'&&<div className="wfTrack">
            <div className="wfLegend"><span>{route?'Manual route':out?.state==='Fail'?'Evidence route':'Example route'} · {path.length} {path.length===1?'step':'steps'}</span>
              <span>{path[0]===m.start?'Start':'Unreachable'}</span></div>
            {path.map((id,i)=>{
              const s=m.byId.get(id)!,next=path[i+1],chosen=s.edges.find(e=>e.to===next)
              const alternatives=s.edges.filter(e=>e!==chosen&&(e.to||e.label))
              return <div key={i} className="wfStation">
                <div className="wfLane">
                  <StepCard s={s} changed={changed.includes(id)} active={selected===id} select={()=>select(id)} time={clipAt(w,s)?.seconds}/>
                  {alternatives.length>0&&<div className="wfChoices">{alternatives.map((e,j)=><button key={j} disabled={!e.to||!m.byId.has(e.to)||i>=999} onClick={()=>follow([...path.slice(0,i+1),e.to])}>
                    <small>{e.label||'Next'}</small><strong>{e.to?'#'+e.to+'  ':''}{label(m,e.to)}</strong></button>)}</div>}
                </div>
                {chosen&&<div className="wfLink">{chosen.label&&<span>{chosen.label}</span>}</div>}
                {i===path.length-1&&!s.edges.some(e=>e.to)&&<div className="wfEnd">End</div>}
              </div>
            })}
          </div>}
          {view==='steps'&&<div className="wfList">{steps.map(s=>
            <button key={s.id} onClick={()=>openStep(s)}>
              <span className="wfNum">{s.id}</span><span className="wfGrow"><strong>{s.title}</strong><small>{s.role||'Unassigned'} · {locationOf(s)}{!m.reachable.has(s.id)&&' · Unreachable'}{!m.canExit.has(s.id)&&' · No exit'}{clipAt(w,s)&&<span className="ytTime"><YouTubeMark/>{clock(clipAt(w,s)!.seconds)}</span>}</small></span>
              <span className="wfTargets">{s.edges.map(e=>(e.label?e.label+' → ':'')+(e.to||'END')).join(' · ')}</span><I name="right" size={15}/>
            </button>)}</div>}
          {view==='changes'&&<div className="wfDiff">
            <p>Compared by step number. Branches, owners, actions and the starting step are included.</p>
            {skipped.length>0&&<div className="wfShortcuts">
              <b>Steps the draft can now skip</b>
              <p>Each step was required on every original route to the destination shown. Decide whether the shortcut is intentional.</p>
              {skipped.map(({rule,affected})=><div key={rule.a}>
                <strong>{showRule(base,rule)}</strong>
                <small>{affected===1?'1 destination':affected+' destinations · nearest shown'}</small>
                {suggestions.some(v=>v.rule===rule)?<button className="small outline" disabled={tests.length>=40} onClick={()=>update({...w,checks:[...w.checks,rule]},tests.length)}>Track as check</button>:<button className="small" onClick={()=>{choose(tests.findIndex(t=>t.rule.kind==='before'&&t.rule.a===rule.a&&t.rule.b===rule.b));switchTo('draft');reset()}}>Show check</button>}
              </div>)}
            </div>}
            {base.start!==draft.start&&<p>The entry point changed. Automatic shortcut comparison needs the same entry in both versions.</p>}
            {!changed.length&&<p>No structural changes in the draft.</p>}
            {changed.map(id=><div key={id}><b>Step {id} · {!base.byId.has(id)?'Added':!draft.byId.has(id)?'Removed':'Changed'}</b>
              {[base,draft].map((model,i)=><div key={i}><small>{i?'Draft':'Original'}{model.start===id&&' · Start'}</small><code>{model.byId.get(id)?.raw??'—'}</code></div>)}</div>)}
          </div>}
        </div>
        {item&&view==='trace'&&<div className="wfEvidence">
          <div className="wfRow"><b><I name="link" size={14}/>{version==='base'?'Original':'Draft'} · {locationOf(item)}</b>
            {version==='draft'?<button className="small" onClick={()=>open('step')}>Edit step<I name="edit" size={14}/></button>:<button className="small" onClick={()=>open('edit')}>Edit source<I name="edit" size={14}/></button>}
          </div>
          <code>{item.raw}</code>
        </div>}
      </section>
      <aside className="wfPanel wfChecks">
        {clip&&view==='trace'&&<VideoSource clip={clip} edit={()=>open('clip')}/>}
        <div className="wfRow"><h2>Workflow checks</h2><button className="small" onClick={()=>open('add')} disabled={tests.length>=40}><I name="plus" size={15}/>Add check</button></div>
        <div className="wfMeter">{tests.map((t,i)=><i key={i} className={t[version].state}/>)}</div>
        <p className="wfCounts" aria-live="polite">{pass} passed · {failed} failed{review?' · '+review+' to review':''}</p>
        {!!suggestions.length&&<button className="wfFound" onClick={()=>reset('changes')}><I name="split" size={16}/>Review {suggestions.length} untracked {suggestions.length===1?'shortcut':'shortcuts'}<I name="right" size={14}/></button>}
        <div className="wfTests">
          {tests.map((t,i)=><div key={i} className={'wfTest'+(i===index?' active':'')}>
            <button className="wfPick" aria-pressed={i===index} onClick={()=>{choose(i);reset()}}>
              <span className={'wfState '+t[version].state}><I name={t[version].state==='Pass'?'check':t[version].state==='Fail'?'close':'info'} size={15}/></span>
              <span><strong>{showRule(m,t.rule)}</strong><small>{t.base.state} → {t.draft.state}{t.delta&&<em className={t.draft.state}>{t.delta}</em>}</small></span>
            </button>
            <button aria-label={'Edit check '+(i+1)} onClick={()=>{choose(i);reset();open('check')}}><I name="edit" size={15}/></button>
          </div>)}
        </div>
        <div className="wfFoot">
          <b><I name="info" size={15}/>Reading the result</b>
          <p>Switch between the original and draft. Select a step to see its source, or follow a side branch to explore it.</p>
          <p>Each branch is treated as possible. Checks test written routes. They don’t run your systems or evaluate live conditions.</p>
        </div>
      </aside>
    </div>
  </div>
  {(dialog==='youtube'||dialog==='clip')&&<YouTubeForm w={w} editing={dialog==='clip'} item={view==='trace'?item:undefined} custom={!!custom} close={close} create={v=>update(v)} attach={v=>{set({...studio,workflow:copyReview(v)});select(selected);close()}}/>}
  {dialog==='gallery'&&<Modal close={close} title="Explore 10 workflows">
    <div className="wfGallery">
      {pending?<div className="wfForm"><p>Opening {pending.name} replaces the current workflow and its checks. Save your project first to keep them.</p><div className="wfRow"><button onClick={close}>Cancel</button><button className="primary" onClick={()=>update(pending)}>Open example</button></div></div>:
        cases.map((c,i)=><button key={c.name} onClick={()=>custom?replace(c):update(c)}><span className="wfNum"><I name={c.icon}/></span><span><strong>{c.name}</strong><small>{c.question}</small></span><span>{String(i+1).padStart(2,'0')}</span></button>)}
    </div>
  </Modal>}
  {dialog==='step'&&item&&<StepForm m={draft} w={w} s={item} save={v=>update(v,index)} close={close}/>}
  {(dialog==='new'||dialog==='edit'||dialog==='fix')&&<SourceForm viewText={viewText} mode={dialog} w={w} studio={studio} g={g} fix={dialog==='fix'?repair:undefined} save={v=>update(v,dialog==='new'?0:index)} close={close} focus={dialog==='edit'?item:undefined} originalFirst={version==='base'}/>}
  {(dialog==='add'||dialog==='check')&&<RuleForm m={draft} save={saveRule} rule={dialog==='check'?test?.rule:undefined} remove={dialog==='check'?()=>update({...w,checks:w.checks.filter((_,i)=>i!==index)}):undefined} close={close}/>}
  </div>
}
