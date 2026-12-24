import * as React from 'react'
import {I} from './icons'
import {TextPlan,analyzeText} from './textPlan'
import {Modal} from './dialogs'
import {Diagram} from './diagram'
import {Graph, History, Selection, labelOf, parse, totals, format} from './graph'
import {scan} from './extract'
import {Studio,Workspace,saveProject,openProject,download,move,differences,refresh,accept,replay} from './project'
import {clause,odds,readClause,Plan,euro,signed,quoteImpact} from './model'

export function NoteImport({close,load,viewText}:{viewText:(p:TextPlan)=>void;close:()=>void;load:(g:Graph)=>void}){
  const [raw,set]=React.useState('Mara sends the mix to Dan. Dan sends it to Ioana. Ioana may send it to the label. She emailed it to Luca.')
  const [excluded,omit]=React.useState<number[]>([])
  const found=scan(raw),approved=found.map((v,i)=>v.from&&!excluded.includes(i)?i+1:0).filter(Boolean)
  const [error,setError]=React.useState('')
  return <Modal title="Read a handoff note" close={close}>
    <p className="sub">Experimental · A local classifier spots simple English handoffs. Rules extract names. Review each proposal before drawing.</p>
    <textarea aria-label="Handoff note" rows={4} value={raw} maxLength={4000} onChange={ev=>{set(ev.target.value);omit([]);setError('')}}/>
    {raw.trim()&&<button className="small outline" onClick={()=>viewText(analyzeText(raw))}>Map as ordinary text</button>}
    <div className="proposals">{found.map((r,i)=><div className="proposed" key={i}>
      {r.from?<label className="checkbox"><input type="checkbox" checked={!excluded.includes(i)} onChange={()=>omit(excluded.includes(i)?excluded.filter(n=>n!==i):[...excluded,i])}/>{r.from} → {r.to}</label>:<strong>{r.reason}</strong>}
      <p>{r.text}</p>
    </div>)}</div>
    {error&&<p role="alert">{error}</p>}
    <div className="actions"><button onClick={close}>Cancel</button><button disabled={!approved.length} className="primary" onClick={()=>{try{load(parse({raw,title:'Handoff note',mode:'note',approved}))}catch(e){setError((e as Error).message)}}}>Draw selected ({approved.length})</button></div>
  </Modal>
}

export function Project({close,workspace,restore}:{close:()=>void;workspace:Workspace;restore:(w:Workspace)=>void}){
  const [file,review]=React.useState<Workspace>(),[error,set]=React.useState('')
  const input=React.useRef<HTMLInputElement>(null)
  return <Modal title="Your project" close={close}>
    <p className="sub">Save your diagram, source rows, undo history, attached document text, text maps, checklists and estimates, named scenarios, workflow versions and checks, video links and selected captions, venue settings and reviewed quotes. Earlier imports may be included. Treat this file as private. Unsaved previews are excluded.</p>
    <div className="projectMenu">
      <button className="outline" onClick={()=>download(saveProject(workspace),'Flowline-project.json')}><I name="export"/>Save project</button>
      <input hidden ref={input} aria-label="Load project file" type="file" accept=".json" onChange={async ev=>{
        const f=ev.target.files?.[0];if(!f)return
        try{
          if(f.size>24000000)throw Error('Use a project under 24 MB.')
          review(openProject(await f.text()));set('')
        }catch{review(undefined);set('This is not a valid Flowline project. Your current work is unchanged.')}
      }}/>
      <button onClick={()=>input.current?.click()} className="outline"><I name="folder"/>Open project</button>
    </div>
    {file&&<div className="notice">Open <b>{file.state.here.graph.input.title}</b> with {file.state.here.graph.nodes.length} nodes? This replaces the open workspace. Save your current project first if needed.</div>}
    {error&&<p role="alert">{error}</p>}
    <div className="actions"><button onClick={close}>Close</button>{file&&<button className="primary" onClick={()=>restore(file)}>Open saved copy</button>}</div>
  </Modal>
}
type StudioProps={studio:Studio;set:(s:Studio)=>void}
type Preview=ReturnType<typeof replay>
export function Branch({state,done,close,studio,set,preview}:StudioProps&{state:History;done:(g:Graph,s:Selection)=>void;close:()=>void;preview?:Preview}){
  const g=state.here.graph
  const [id,choose]=React.useState(preview?.id||g.links.find(e=>e.id===state.here.selection.id)?.id||g.links[0].id)
  const e=g.links.find(e=>e.id===id)!
  const [amount,update]=React.useState(String(preview?.value??e.value)),[other,transfer]=React.useState(preview?.other||'')
  const [title,rename]=React.useState(''),[message,notify]=React.useState('')
  const scenarios=studio.scenarios??[]
  const [base,setBase]=React.useState(false),[expanded,expand]=React.useState(false)
  const choices=g.links.filter(n=>n.id!==id&&n.to===e.to),name=(n:string)=>labelOf(g,n)
  let draft:Graph|undefined,error=''
  try{draft=move(g,id,Number(amount),other)}catch(e){error=(e as Error).message}
  const picked:Selection={id,type:'edge'}
  function pick(s:Selection){
    const l=g.links.find(n=>s.type==='edge'?s.id===n.id:n.from===s.id||n.to===s.id)
    if(l&&l.id!==id){choose(l.id);update(String(l.value));transfer('');setBase(false)}
  }
  const diff=draft?differences(g,draft):[],t=totals(draft||g,e.to)
  const delta=Number((Number(amount)-e.value).toPrecision(14))
  function save(){
    const r={name:title.trim(),from:name(e.from),to:name(e.to),unit:g.unit,offset:other?name(choices.find(c=>c.id===other)!.from):'',delta}
    if(scenarios.length>=12)return notify('Remove a saved scenario in Automations first. The limit is 12.')
    if(scenarios.some(v=>v.name===r.name))return notify('Choose another name. This one is already saved.')
    try{replay(g,r)}catch(err){return notify((err as Error).message)}
    set({...studio,scenarios:[...scenarios,r]})
    notify('Saved “'+r.name+'” in Automations. Save your project to keep it after closing.')
    rename('')
  }
  return <main className={expanded?'expanded':''}><Diagram g={base?g:draft||g} selection={picked} pick={pick} onEdit={pick} expanded={expanded} toggle={()=>expand(!expanded)}/>
    {!expanded&&<aside className="inspector branch">
      <div className="between"><h2>What if?</h2><button aria-label="Close scenario" onClick={close}><I name="close"/></button></div>
      <div className="switch"><button aria-pressed={base} onClick={()=>setBase(true)}>Baseline</button><button aria-pressed={!base} onClick={()=>setBase(false)}>Scenario</button></div>
      <label>Connection<select value={id} onChange={ev=>pick({type:'edge',id:ev.target.value})}>{g.links.map(l=><option key={l.id} value={l.id}>{name(l.from)} → {name(l.to)}</option>)}</select></label>
      <label>Proposed {g.unit||'value'}<input type="number" step="any" value={amount} onChange={ev=>{update(ev.target.value);setBase(false)}}/></label>
      <input aria-label="Adjust value" type="range" min={e.value/100} max={2*e.value} step={e.value/100} value={Number(amount)||0} onChange={ev=>{update(String(+Number(ev.target.value).toPrecision(10)));setBase(false)}}/>
      <div className="chips">{[-10,0,10,25].map(p=><button key={p} onClick={()=>{update(String(+(e.value*(100+p)/100).toPrecision(10)));setBase(false)}}>{p===0?'Reset':(p>0?'+':'')+p+'%'}</button>)}</div>
      <label>Balance the change<select value={other} onChange={ev=>{transfer(ev.target.value);setBase(false)}}><option value="">Keep other routes fixed</option>{choices.map(l=><option key={l.id} value={l.id}>Offset via {name(l.from)}</option>)}</select></label>
      <div className="notice">{other?'The destination total stays fixed.':'Downstream values stay fixed.'} Original rows stay intact.</div>
      {error&&<p role="alert">{error}</p>}
      <div>{diff.map(d=><div className="diff" key={d.route}><b>{d.route}</b><span>{format(d.before!)} → {format(d.after!)}</span></div>)}</div>
      <p className="sub"><b>{name(e.to)}</b> receives {format(t.incoming)} {g.unit}.{t.outgoing>0?' It sends '+format(t.outgoing)+' onward.':''}</p>
      {t.mismatch&&<p className="warn">Unbalanced by {format(Math.abs(t.incoming-t.outgoing))} {g.unit}</p>}
      <div className="actions"><button onClick={close}>Discard</button><button className="primary" disabled={!draft||diff.length===0} onClick={()=>draft&&done(draft,picked)}>Apply scenario</button></div>
      {draft&&diff.length>0&&<details className="saveRule">
        <summary>Reuse this change</summary>
        <p className="sub">On matching files, preview a fixed change of {delta>0?'+':''}{format(delta)} {g.unit} on this route{other?' with the same offset':''}. Saving leaves the diagram untouched.</p>
        <label>Scenario name<input maxLength={60} placeholder="Evening service" value={title} onChange={ev=>{rename(ev.target.value);notify('')}}/></label>
        <button className="outline wide" disabled={!title.trim()} onClick={save}>Save scenario</button>
        {message&&<p role="status" className="notice">{message}</p>}
      </details>}
    </aside>}
  </main>
}
type WatchProps=StudioProps&{g:Graph;load:(g:Graph)=>void;planner:()=>void;branch:(draft:Preview)=>void}
export function Watch({g,studio:s,set,load,planner,branch}:WatchProps){
  const [quote,type]=React.useState(s.watch),[pending,preview]=React.useState<Plan>(),[msg,notify]=React.useState(''),[fault,error]=React.useState('')
  const [file,setFile]=React.useState<ReturnType<typeof refresh>>(),[bad,problem]=React.useState('')
  const [busy,reading]=React.useState(false)
  const p=s.plan,prior=odds(p),next=pending?odds(pending):null
  const effects=pending?quoteImpact(p,pending):[]
  const [showMCP,reveal]=React.useState(false)
  const [following,follow]=React.useState(false),[status,signal]=React.useState('')
  const [play,simulate]=React.useState(false)
  const recent=React.useRef('')
  const served=location.protocol==='http:'&&location.hostname==='127.0.0.1'
  const change=(v:string)=>{type(v);preview(undefined);notify('');error('');set({...s,watch:v})}
  function review(incoming=quote){
    notify('');error('');preview(undefined)
    try{
      const changed=readClause(incoming,p)
      if(changed.threshold===p.threshold&&changed.surcharge===p.surcharge)notify('No change. This rule matches the approved terms.')
      else preview(changed)
    }catch(e){error((e as Error).message)}
  }
  React.useEffect(()=>{
    if(!play||s.paused)return
    signal('Demo · reading the venue sheet…')
    const timer=setTimeout(()=>{
      const incoming='A €300 charge applies at 200 or more paid tickets.'
      change(incoming);review(incoming);simulate(false)
      signal('Demo · one quote received and checked. No external service was called.')
    },900)
    return ()=>clearTimeout(timer)
  },[play,s.paused])
  React.useEffect(()=>{
    if(!served||!following||s.paused)return
    let active=true,loading=false
    const run=async()=>{
      if(loading)return
      loading=true
      try{
        const r=await fetch('/quote-inbox',{cache:'no-store',headers:{'X-Flowline':'watch'}})
        if(!active)return
        if(!r.ok)throw Error('No inbox file available. The current rule is unchanged.')
        const data=await r.json()
        if(!active)return
        if(typeof data.quote!=='string'||data.quote.length>1200)throw Error('Invalid inbox format.')
        if(recent.current!==data.quote){
          recent.current=data.quote;change(data.quote);review(data.quote)
        }
        signal('Checked '+(data.demo?'sample inbox':'local inbox')+' at '+new Date().toLocaleTimeString()+'. Next check in 10 seconds.')
      }catch(e){if(active)signal((e as Error).message+' Retrying in 10 seconds.')}
      finally{loading=false}
    }
    run()
    const timer=setInterval(run,10000)
    return ()=>{active=false;clearInterval(timer)}
  },[following,s.paused,p,s.log])
  return <div className="labspace"><div className="labgrid">
    <div className="labintro"><div><div className="kicker"><I name="flow" size={16}/>Automations</div><h1>Review incoming changes</h1></div>
    <button className="outline" onClick={planner}>Venue planner <I name="arrow"/></button></div>
    <section className="results">
      <div className="panel">
        <div className="between"><h3>Venue quote watch</h3><span className="tag">Local demo</span></div>
        <p className="sub">Compare a proposed staffing clause with the active venue terms. The local rule reader supports one euro charge and a paid-ticket threshold.</p>
        <div className="notice"><b>Current rule</b><p>{clause(p)}</p></div>
        <label className="quotelabel">New quote<textarea disabled={play} value={quote} rows={3} maxLength={1200} onChange={ev=>change(ev.target.value)}/></label>
        <div className="between"><button className="small" onClick={()=>change('A single €300 staffing charge applies when paid ticket sales exceed 200 for this show.')}>Use original</button>
          <button className="small" onClick={()=>change('A €300 charge applies at 200 or more paid tickets.')}>Use revised</button>
          <button className="primary" disabled={s.paused||!quote||play} onClick={()=>review()}>Run check</button></div>
        {fault&&<p role="alert">{fault}</p>}{msg&&<div className="notice">{msg}</div>}
        {pending&&next&&<section className="proposal">
          <h3>{Math.sign(prior.delta)!==Math.sign(next.delta)?'The preferred room changes':'Review revised terms'}</h3>
          <p>Large room advantage across your weighted outcomes</p>
          <strong>{signed(prior.delta)} → {signed(next.delta)}</strong>
          <p>{clause(pending)} The smaller room stays at {euro(next.a)}.</p>
          {effects.length?<div className="attribution">
            <b>What changes the average?</b>
            {effects.map((c,i)=><div className="diff" key={i}><b>{c.demand} tickets</b><span>{signed(c.change)} × {c.weight}% = {signed(c.contribution)}</span></div>)}
            <p>Expected large room surplus changes by <b>{signed(next.b-prior.b)}</b>. All other cases stay the same.</p>
          </div>:<p>The new terms have no effect on your weighted cases.</p>}
          <div className="actions"><button onClick={()=>{preview(undefined);notify('Declined. Terms unchanged.')}}>Decline</button>
          <button className="primary" disabled={s.paused} onClick={()=>{set(accept(s,quote,p,new Date().toISOString()));preview(undefined);notify('Terms updated. Check Probability in the venue planner for the new outcome.')}}>Approve rule</button></div>
        </section>}
      </div>
      <div className="panel">
        <div className="between"><h3>Replace a data snapshot</h3><span className="tag">Local file</span></div>
        <p className="sub">Compare a complete replacement for <b>{g.input.title}</b> using its column mapping. The old file is never appended. Review route totals before rebuilding. This replaces diagram edits and can be undone.</p>
        {g.kind!=='Notes'?<label className="filelabel">Choose a replacement file<input type="file" accept=".csv,.tsv,.txt,.json" disabled={busy} onChange={async ev=>{
          const f=ev.target.files?.[0];if(!f)return
          problem('');setFile(undefined);reading(true)
          try{if(f.size>400000)throw Error('File exceeds 400 KB.');setFile(refresh(g,await f.text()))}
          catch(e){problem((e as Error).message)}finally{reading(false)}
        }}/></label>:<div className="notice">Open a table or arrow diagram to use file refresh.</div>}
        {bad&&<p role="alert">{bad}</p>}
        {file&&(file.same?<div className="notice">Already current. No import needed.</div>:<>
          {!file.diffs.length&&<p className="sub">The source rows changed. Route totals are identical.</p>}
          <div className="changes">{file.diffs.map(d=><div className="diff" key={d.route}><b>{d.route}</b><span>{d.before??'new'} → {d.after??'removed'}</span></div>)}</div>
          <button className="primary" onClick={()=>load(file.next)}>Apply replacement</button></>)}
      </div>
      <div className="panel savedRules">
        <div className="between"><h3>Saved scenarios</h3><span className="tag">{s.scenarios?.length??0} / 12</span></div>
        {!s.scenarios?.length?<p className="sub">Select a weighted connection in Diagram, choose <b>What if?</b> and edit its value. Open <b>Reuse this change</b> to save it for your next data file.</p>:<>
        <p className="sub">{file&&!file.same?'Previewing each change on the incoming file. Apply the replacement first to open a scenario.':'Each scenario uses the current source rows independently. Preview a change on the diagram before applying it.'}</p>
        {s.scenarios.map(rule=>{
          const base=file&&!file.same?file.next:g
          let result:Preview|undefined,blocked=''
          try{result=replay(base,rule)}catch(err){blocked=(err as Error).message}
          return <div key={rule.name} className="review">
            <div className="between"><b>{rule.name}</b><button className="small" onClick={()=>set({...s,scenarios:s.scenarios!.filter(v=>v.name!==rule.name)})}>Remove</button></div>
            <p>{rule.from} → {rule.to} · {rule.delta>0?'+':''}{format(rule.delta)} {rule.unit}{rule.offset?' · offset via '+rule.offset:''}</p>
            {blocked&&<div className="notice">{blocked}</div>}
            {result&&differences(base,result.graph).map(d=><div className="diff" key={d.route}><b>{d.route}</b><span>{format(d.before!)} → {format(d.after!)}</span></div>)}
            {result&&base===g&&<button className="linkButton" onClick={()=>branch(result!)}>Preview scenario <I name="arrow"/></button>}
          </div>
        })}
        </>}
      </div>
    </section>
    <aside className="options">
      <div className="panel">
        <div className="between"><h3>Connections</h3><I name="network"/></div>
        <dl><div><dt>File import</dt><dd className="pos">Local</dd></div><div><dt>n8n + Sheets</dt><dd>Demo only</dd></div><div><dt>Amazon Bedrock</dt><dd>Offline</dd></div></dl>
        <p className="sub">Preview an incoming Google Sheets update using a sample quote. No account is connected.</p>
        <button disabled={s.paused||play||following} onClick={()=>{preview(undefined);simulate(true)}} className="outline wide">{play?'Checking…':'Run demo sync'}</button>
        {served&&<><button className="outline wide" disabled={play||s.paused} onClick={()=>{
          recent.current='';follow(!following);signal(following?'Stopped watching.':'Reading inbox…')
        }}>{following?'Stop local watch':'Watch local inbox'}</button>
        <p className="sub">Checks a local quote file every 10 seconds while this view is open. Uses the bundled sample until configured.</p></>}
        {status&&<p role="status" className="notice">{status}</p>}
        <button className="outline wide" onClick={()=>{set({...s,paused:!s.paused});simulate(false);follow(false);signal('');preview(undefined);notify('')}}>{s.paused?'Resume quote checks':'Pause quote checks'}</button>
        <button className="linkButton" onClick={()=>reveal(!showMCP)}>Local MCP tools <I name="down"/></button>
        {showMCP&&<p className="sub">Run the stdio server from the source bundle with npm run mcp --silent. It exposes read-only diagram, handoff and venue tools to a compatible client. No client is attached by this page.</p>}
      </div>
      <div className="panel"><div className="between"><h3>Review log</h3><span className="tag">{s.log.length}</span></div>
        {s.log.length===0&&<p className="sub">Approved quotes will appear here. Save a project to keep this history.</p>}
        {s.log.map((a,i)=><div className="review" key={i}><b>{signed(odds(a.before).delta)} → {signed(odds(a.after).delta)}</b>
          <p>{a.quote}</p><small>{new Date(a.when).toLocaleString()}</small>
          {i===0&&p.threshold===a.after.threshold&&p.surcharge===a.after.surcharge&&<button className="linkButton" onClick={()=>{
            const before=a.before
            change('A €'+(before.surcharge/100).toFixed(2)+' charge applies at '+before.threshold+' or more paid tickets.')
            notify('Previous terms loaded. Run a check to review the reversal.')
          }}>Review prior terms</button>}
        </div>)}
      </div>
    </aside>
  </div></div>
}
