import * as React from 'react'
import {TextPlan,analyzeText,probablyText} from './textPlan'
import {I} from './icons'
import {Modal} from './dialogs'
import {Studio} from './project'
import {Graph} from './graph'
import {Process,Rule,Kind,Review,anchored,rules,isPair,suggest,readProcess,explicit,limit,Step,check,updateStep} from './workflow'
import {fromPages,workflowFile} from './processImport'
import {defaults,diagramText} from './workflowCases'

export function RuleForm({m,save,close,rule,remove}:{m:Process,save:(r:Rule)=>void,close:()=>void,rule?:Rule,remove?:()=>void}){
  const [kind,pick]=React.useState<Kind>(rule?.kind??'before')
  const [a,first]=React.useState(rule?.a??m.start),[b,last]=React.useState(rule?.b??m.steps.at(-1)?.id??0)
  const [q,type]=React.useState(''),[hint,setHint]=React.useState('')
  const pair=isPair(kind),options=m.steps.map(s=><option key={s.id} value={s.id}>{s.id}. {s.title}</option>)
  function match(){
    const r=suggest(m,q)
    if(!r)return setHint('No clear match. Use words from the two step names, or choose them below.')
    pick('before');first(r.a!);last(r.b!);setHint('Suggested from draft step names. Check both choices before saving.')
  }
  return <Modal title={rule?'Review check':'Add a check'} close={close}>
    <div className="wfForm">
      <label>Describe a requirement<input value={q} maxLength={300} placeholder="Clear rights before publish" onChange={e=>{type(e.target.value);setHint('')}} onKeyDown={e=>{if(e.key==='Enter')match()}}/></label>
      <button className="outline small" onClick={match} disabled={!q.trim()}><I name="spark" size={15}/>Match step names</button>
      {hint&&<p role="status">{hint}</p>}
      <label>Rule<select value={kind} onChange={e=>pick(e.target.value as Kind)}>{Object.entries(rules).map(([v,t])=><option value={v} key={v}>{t}</option>)}</select></label>
      {pair&&<>
        <label>First step<select value={a} onChange={e=>first(Number(e.target.value))}><option value="0">Choose a step</option>{options}</select></label>
        <label>Destination<select value={b} onChange={e=>last(Number(e.target.value))}><option value="0">Choose a step</option>{options}</select></label>
        <p>{kind==='before'?'Any possible path that reaches the destination without the first step fails.':kind==='avoid'?'Even one possible route between these steps fails.':'At least one route must connect these steps.'}</p>
      </>}
      <div className="wfRow">{remove&&<button className="wfDanger" onClick={remove}>Remove check</button>}<span className="wfGrow"/>
        <button onClick={close}>Cancel</button><button className="primary" disabled={pair&&(!m.byId.has(a)||!m.byId.has(b)||a===b)} onClick={()=>save(pair?anchored(m,{kind,a,b}):{kind})}>Save check</button>
      </div>
    </div>
  </Modal>
}

type EditProps={viewText:(p:TextPlan)=>void,originalFirst:boolean,w:Review,studio:Studio,g:Graph,mode:'new'|'edit'|'fix',fix?:string,focus?:Step,save:(w:Review)=>void,close:()=>void}
export function SourceForm({viewText,w,studio,g,mode,fix,focus,save,close,originalFirst}:EditProps){
  const fresh=mode==='new'
  const [name,title]=React.useState(fresh?'':w.name)
  const [original,base]=React.useState(fresh?'':w.base)
  const [draft,revise]=React.useState(fresh?'':fix??w.draft)
  const [stage,choose]=React.useState<'draft'|'base'>(fresh||originalFirst?'base':'draft')
  const [notice,note]=React.useState(''),[busy,loading]=React.useState(false)
  const input=React.useRef<HTMLInputElement>(null),area=React.useRef<HTMLTextAreaElement>(null)
  const current=stage==='base'?original:draft
  const m=React.useMemo(()=>readProcess(current),[current])
  const write=stage==='base'?base:revise
  React.useEffect(()=>{
    const el=area.current
    if(el&&focus){
      const offset=current.split(/\r?\n/).slice(0,current.split(/\r?\n/).findIndex(s=>s===focus.raw)).join('\n').length
      el.focus();el.setSelectionRange(offset?offset+1:0,offset+focus.raw.length+(offset?1:0))
      el.scrollTop=Math.max(0,el.value.slice(0,offset).split('\n').length*21-70)
    }
  },[])
  const upload=async(file:File)=>{
    loading(true);note('')
    try{
      const data=await workflowFile(file)
      write(data)
      if(!name.trim())title(file.name.slice(0,180))
      note(/\.(bpmn|xml)$/i.test(file.name)?'Converted to numbered steps. Check ordering, lane names and branch labels. BPMN expressions are ignored.':'Loaded '+file.name+'. Verify the extracted text and any page breaks.')
    }catch(err){note((err as Error).message)}finally{loading(false)}
  }
  const both=[original,draft||original].map(readProcess)
  const ok=both.every(model=>model.steps.length>0&&model.issues.length===0&&model.inferred.length===0)
  return <Modal title={fresh?'New workflow':mode==='fix'?'Review proposed fix':'Edit workflow'} close={close}>
    <div className="wfForm wfSourceForm">
      {mode==='fix'&&<p>Preview the example repair below. Apply it to the draft to rerun every check.</p>}
      <label>Workflow name<input maxLength={180} value={name} onChange={e=>title(e.target.value)} placeholder="My workflow"/></label>
      <div className="wfRow">
        <div className="wfTabs">{(['base','draft'] as const).map(k=><button key={k} disabled={busy} aria-pressed={stage===k} onClick={()=>{choose(k);note('')}}>{k==='base'?'Original':'Draft'}</button>)}</div>
        <span className="wfGrow"/>
        <input hidden aria-label="Upload workflow file" ref={input} type="file" accept=".txt,.md,.pdf,.bpmn,.xml" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=''}}/>
        <button className="outline small" disabled={busy} onClick={()=>input.current?.click()}><I name="upload" size={15}/>{busy?'Reading…':'Load file'}</button>
        <select aria-label="Use another source" disabled={busy} value="" onChange={e=>{
          const key=e.target.value
          if(key==='')return
          if(key==='other'){write(stage==='base'?draft:original);note('Copied the other version into this editor.');return}
          const d=studio.docs?.[Number(key)]
          if(d){write(fromPages(d.pages));if(!name)title(d.name);note('Review the extracted text from '+d.name+'.')}
          else {write(diagramText(g));if(!name)title(g.input.title.slice(0,180));note('Using diagram routes only. Check the first step, route labels, owners and exits. Numeric weights are ignored.')}
        }}><option value="">Copy from…</option><option value="other">{stage==='base'?'Draft':'Original'}</option><option value="diagram">Current diagram</option>{studio.docs?.map((d,i)=><option key={i} value={i}>{d.name}</option>)}</select>
      </div>
      <p>Paste numbered steps or load TXT, Markdown, a text PDF or a BPMN file. The first step starts the process. Use the same step numbers in both versions.</p>
      <textarea ref={area} spellCheck={false} aria-label="Workflow instructions" disabled={busy} value={current} maxLength={limit} placeholder={stage==='draft'&&fresh?'Optional. Leave blank to copy the original.':'1. Studio | Receive cut -> 2\n2. Director | Review -> approve: 3; revise: 1\n3. Editor | Publish -> END'} onChange={e=>{write(e.target.value);note('')}}/>
      <p className="wfHelp">Use <code>1. Owner | Action -&gt; 2</code> or <code>2. Review -&gt; yes: 3; no: 1</code>. End with <code>-&gt; END</code>. Start comments with #. Keep <code>--- page ---</code> for page breaks.</p>
      {notice&&<p role="status">{notice}</p>}
      {!!current&&<div className="wfValidation">
        <b>{m.steps.length} steps · {m.issues.length} issues · {m.inferred.length} inferred routes</b>
        {!!m.issues.length&&<div role="alert">{m.issues.slice(0,8).map((t,i)=><div key={i}>{t}</div>)}</div>}
        {!!m.inferred.length&&!m.issues.length&&<><p>Steps {m.inferred.slice(0,15).join(', ')}{m.inferred.length>15?'…':''} have no arrows. Check that they continue in list order and the last leads to END.</p><button className="outline small" onClick={()=>write(explicit(current,m))}>Insert inferred arrows</button></>}
      </div>}
      {!ok&&probablyText(current)&&current.length<=300000&&<button className="outline" onClick={()=>viewText(analyzeText(current,name))}>Map as ordinary text</button>}
      {!ok&&!!original&&<p>Finish the {both[0].issues.length||both[0].inferred.length?'original':'draft'} before testing.</p>}
      {fresh&&studio.workflow&&<p>Applying replaces the active workflow. Save the project first to keep both.</p>}
      <div className="wfRow"><span className="wfGrow"/><button onClick={close}>Cancel</button>
        <button className="primary" disabled={busy||!ok} onClick={()=>save({name:name.trim()||'My workflow',base:original,draft:draft||original,checks:fresh?defaults:w.checks,clips:fresh?undefined:w.clips})}>{mode==='fix'?'Apply fix & retest':'Run checks'}</button>
      </div>
    </div>
  </Modal>
}
export function StepForm({w,m,s,save,close}:{w:Review,m:Process,s:Step,save:(next:Review)=>void,close:()=>void}){
  const [step,edit]=React.useState(s)
  const [extra,insert]=React.useState<{branch:number,title:string,role:string}>()
  const preview=React.useMemo(()=>{
    try{
      const draft=updateStep(w.draft,step,extra)
      const next=readProcess(draft)
      const tests=w.checks.map(r=>check(next,r))
      return {draft,passed:tests.filter(t=>t.state==='Pass').length,review:tests.filter(t=>t.state==='Review').length,unreachable:next.unreachable.length}
    }catch(e){return {error:(e as Error).message}}
  },[step,extra,w])
  const options=m.steps.map(t=><option key={t.id} value={t.id}>{t.id}. {t.title}</option>)
  return <Modal title={'Edit draft step '+step.id} close={close}><div className="wfForm wfStepForm">
    <label>Action<input value={step.title} maxLength={500} onChange={e=>edit({...step,title:e.target.value})}/></label>
    <label>Owner<input value={step.role} maxLength={150} onChange={e=>edit({...step,role:e.target.value})}/></label>
    <div className="wfRow"><b>Outgoing routes</b><span className="wfGrow"/><button className="small outline" onClick={()=>edit({...step,edges:[...step.edges,{label:'',to:0}]})}><I name="plus" size={14}/>Add branch</button></div>
    {step.edges.map((edge,i)=>{
      const change=(v:typeof edge)=>edit({...step,edges:step.edges.map((old,j)=>j===i?v:old)})
      return <div key={i} className="wfRouteEdit">
        <label>Branch {i+1}<input value={edge.label} placeholder={step.edges.length>1?'Required':'Optional'} maxLength={160} onChange={e=>change({...edge,label:e.target.value})}/></label>
        <label>Destination {i+1}<select value={edge.to} onChange={e=>change({...edge,to:Number(e.target.value)})}><option value={0}>END</option>{options}</select></label>
        <button className="small" title="Insert a step on this branch" aria-label={'Insert on branch '+(i+1)} onClick={()=>insert({branch:i,title:'',role:''})}><I name="plus" size={16}/></button>
        <button className="small" aria-label={'Remove branch '+(i+1)} disabled={step.edges.length===1} onClick={()=>{insert(undefined);edit({...step,edges:step.edges.filter((_,j)=>i!==j)})}}><I name="trash" size={15}/></button>
      </div>
    })}
    {extra&&<div className="wfInsert"><div className="wfRow"><b>New step on branch {extra.branch+1}</b><button className="small" onClick={()=>insert(undefined)}>Cancel insertion</button></div>
      <label>New action<input maxLength={500} value={extra.title} onChange={e=>insert({...extra,title:e.target.value})}/></label>
      <label>New owner<input maxLength={150} value={extra.role} onChange={e=>insert({...extra,role:e.target.value})}/></label>
    </div>}
    <p>Use + beside a destination to insert an action on that route. Edits affect only the draft.</p>
    {w.clips?.some(c=>c.step===s.id&&c.title===s.title)&&step.title.trim()!==s.title&&<p>Renaming this step hides its video link in the draft. Link the video again after verifying the new action.</p>}
    <div className="wfValidation" role="status">{preview.error??(preview.passed+' of '+w.checks.length+' checks pass · '+preview.review+' need review · '+preview.unreachable+' unreachable steps')}</div>
    <div className="wfRow"><span className="wfGrow"/><button onClick={close}>Cancel</button><button className="primary" disabled={!preview.draft||preview.draft===w.draft} onClick={()=>preview.draft&&save({...w,draft:preview.draft})}>Apply & retest</button></div>
  </div></Modal>
}
