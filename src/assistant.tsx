import * as React from 'react'
import {I} from './icons'
import {Modal} from './dialogs'
import {Diagram} from './diagram'
import {Selection,Graph,labelOf,format,totals,parse} from './graph'
import {Studio,download} from './project'
import {DocumentSource,Hit,checkDocs,fieldGuide,excerpts} from './retrieve'
import {readDocument} from './documents'
import {ask,Answer,Change,entities,originalChanged,readRate,sources,quantum} from './analyst'
import {readClause} from './model'
import {rank} from './layout'

type Props={g:Graph;current:Selection;studio:Studio;set:(s:Studio)=>void;inspect:(s:Selection)=>void;apply:(g:Graph,s:Selection)=>void;quote:(text:string)=>void}
type Turn={question:string;change?:Change;from?:Hit}
const tools={incoming:'Incoming flow',outgoing:'Outgoing flow',rank:'Route ranking',shock:'Impact simulation',path:'Path search',audit:'Data check',evidence:'Document search',other:'Clarification'}
const reachable=location.protocol==='http:'&&location.hostname==='127.0.0.1'
function prompts(g:Graph,docs:DocumentSource[]){
  const source=sources(g)[0]??g.nodes[0],target=g.links.find(e=>e.from===source.id)?.to??g.nodes[1].id
  const suggestions=[
    ...(g.weighted&&!rank(g).cyclic?[g.input.example==='festival'?'What if '+source.label+' traffic drops by 50%?':'Reduce '+source.label+' by 25%']:[]),
    ...(docs.some(d=>d.name===fieldGuide.name)?['What does the rain plan say?']:[]),
    'What feeds '+labelOf(g,target)+'?',
    ...(g.weighted?['Which route is busiest?']:[]),
    'Do the numbers add up?',
    'Trace '+source.label+' to '+labelOf(g,g.links.find(e=>e.from===target)?.to??target)
  ]
  return suggestions.filter(t=>t.length<=480)
}
function Documents({all,save,close}:{all:DocumentSource[];save:(d:DocumentSource[])=>void;close:()=>void}){
  const [text,type]=React.useState(''),[name,title]=React.useState('')
  const [busy,work]=React.useState(false),[error,fail]=React.useState('')
  const input=React.useRef<HTMLInputElement>(null)
  function add(doc:DocumentSource){
    save(checkDocs([...all.filter(d=>d.name!==fieldGuide.name),doc]))
    title('');type('');fail('')
  }
  return <Modal title="Reference documents" close={close}>
    <p className="sub">Attach the plan, notes or supplier terms that explain your data. Flowline searches the extracted text locally. Saved projects include that text.</p>
    <div className="libraryItems">{all.map(d=><div key={d.name}>
      <details><summary>{d.name} · {d.pages.length} {d.pages.length===1?'page':'pages'}</summary>
        <div>{d.pages.map((p,i)=><p key={i}><b>Page {i+1}</b> {p||'No readable text.'}</p>)}</div>
      </details><button className="small" aria-label={'Remove '+d.name} disabled={busy} onClick={()=>save(all.filter(v=>v!==d))}><I name="close"/></button>
    </div>)}</div>
    <input type="file" hidden ref={input} aria-label="Reference file" accept=".pdf,.md,.txt" onChange={async ev=>{
      const file=ev.target.files?.[0];ev.target.value=''
      if(!file)return
      work(true);fail('')
      try{add(await readDocument(file))}
      catch(e){fail((e as Error).message||'Cannot read that document. Paste its text below.')}
      finally{work(false)}
    }}/>
    <button className="outline wide" disabled={busy} onClick={()=>input.current?.click()}><I name="upload" size={16}/>{busy?'Reading pages…':'Add PDF, TXT or Markdown'}</button>
    <p className="fine">Text PDFs only · 8 MB per file · 6 documents. Adding your own file removes the sample plan.</p>
    <details className="pasted"><summary>Paste text instead</summary>
      <label>Source name<input value={name} onChange={ev=>title(ev.target.value)} maxLength={100} placeholder="Rain contingency"/></label>
      <label>Notes<textarea value={text} onChange={ev=>type(ev.target.value)} rows={4} maxLength={100000} placeholder="If it rains, Metro traffic could drop by 30%."/></label>
      <button className="outline wide" disabled={!text.trim()||!name.trim()||busy} onClick={()=>{try{add({name:name.trim(),pages:[text.trim()]})}catch(e){fail((e as Error).message)}}}>Add note</button>
    </details>
    {error&&<p role="alert">{error}</p>}
    <div className="actions"><button disabled={busy} className="primary" onClick={close}>Done</button></div>
  </Modal>
}
async function request(path:string,input:unknown){
  const r=await fetch(path,{method:'POST',headers:{'X-Flowline':'analyst','Content-Type':'application/json'},body:JSON.stringify(input)})
  const out=await r.json()
  if(!r.ok)throw Error(out.message||'The local model did not respond.')
  return out
}
export function Synthesis({question,hits}:{question:string;hits:Hit[]}){
  const [models,list]=React.useState<string[]>([]),[model,pick]=React.useState('')
  const [output,show]=React.useState<{answer:string;references:number[]}>()
  const [status,tell]=React.useState(''),[busy,wait]=React.useState(false)
  async function run(){
    show(undefined);tell('');wait(true)
    try{
      if(!model){
        const {models}=await request('/models',{})
        if(!models.length)return tell('No compatible local models installed. You can still read the matching passages.')
        list(models);pick(models[0])
      }else show(await request('/answer',{model,question,passages:hits.map(p=>p.text)}))
    }catch(e){tell((e as Error).message)}finally{wait(false)}
  }
  if(!reachable)return <p className="fine">Optional Ollama summaries are available in the local server edition.</p>
  return <div className="synthesis">
    {output&&<div className="notice"><b>Model draft · verify against sources {output.references.map(x=>'['+x+']').join(' ')}</b><p>{output.answer}</p></div>}
    <details><summary>Optional local LLM</summary>
    <p className="fine">Check for Ollama on this device. Generating a summary sends the question and matching passages to the chosen local model. Check its answer against the originals.</p>
    {!!models.length&&<label>Installed model<select value={model} onChange={ev=>{show(undefined);pick(ev.target.value)}}>{models.map(m=><option key={m}>{m}</option>)}</select></label>}
    <button className="outline wide" disabled={busy} onClick={run}>{busy?'Working…':model?'Generate cited summary':'Check for Ollama'}</button>
    {status&&<p className="fine" role="status">{status}</p>}</details>
  </div>
}
function passages(g:Graph,hit:Hit){
  const rate=readRate(hit.text),ids=entities(g,hit.text).ids
  return rate!==undefined&&g.weighted&&ids.length===1&&sources(g).some(n=>n.id===ids[0])?{id:ids[0],percent:rate}:undefined
}
function Evidence({g,a,inspect}:{g:Graph;a:Answer;inspect:Props['inspect']}){
  const ids=new Set(a.edges.flatMap(l=>l.rows))
  const rows=g.rows.filter(r=>ids.has(r.line))
  const manual=a.edges.filter(e=>!e.rows.length)
  if(!rows.length&&!manual.length)return null
  return <details className="proof"><summary>View {rows.length} source {rows.length===1?'row':'rows'}{manual.length?' · '+manual.length+' manual':''}</summary>
    {manual.map(e=><p className="fine" key={e.id}>Manual route · {labelOf(g,e.from)} → {labelOf(g,e.to)}</p>)}
    {originalChanged(g)&&<p className="fine">This diagram includes edits. Calculations use current values. Original evidence is shown below.</p>}
    <div>{rows.map(r=><button key={r.line} title="Open in Diagram" onClick={()=>inspect({type:'edge',id:a.edges.find(e=>e.rows.includes(r.line))!.id})}>
      <b>{r.line}</b><span>{r.text}</span><I name="arrow" size={14}/></button>)}</div>
  </details>
}
function brief(g:Graph,a:Answer,t:Turn){
  const lines=['Flowline | '+g.input.title,t.question,'',a.title,a.description]
  if(a.change){
    lines.push('Destination shares are held fixed subject to rounding.')
    if(a.change.backup)lines.push('Backup uses existing direct alternatives in proportion to their original volumes. Capacity is unverified.',...(a.backup??[]).map(b=>b.route+'  +'+format(b.extra)))
    else lines.push('No rerouting.')
  }
  if(t.from)lines.push('Source: '+t.from.file+' p.'+t.from.page+' — '+t.from.text)
  lines.push('',...a.bars.map(b=>b.name+'  '+b.value),...a.hits.map((h,i)=>'['+(i+1)+'] '+h.file+' p.'+h.page+' — '+h.text))
  if(a.edges.length){
    lines.push('','Current values and proposed changes')
    for(const e of a.edges){
      const next=a.projected?.links.find(l=>l.id===e.id)
      lines.push(labelOf(g,e.from)+' → '+labelOf(g,e.to)+(g.weighted?'  '+format(e.value)+(next?' → '+format(next.value):'')+' '+g.unit:'')+(e.rows.length?'  (rows '+e.rows.join(', ')+')':'  (manual route)'))
    }
    const ids=new Set(a.edges.flatMap(e=>e.rows))
    lines.push('','Original source rows',...g.rows.filter(r=>ids.has(r.line)).map(r=>r.line+'  '+r.text))
  }
  download(lines.join('\n'),'Flowline-analysis.txt','text/plain')
}
export function Assistant({g,current,studio,set,apply,inspect,quote}:Props){
  const docs=(studio.docs??[]).filter(d=>d.name!==fieldGuide.name||g.input.example==='festival')
  const suggestions=prompts(g,docs)
  const [past,history]=React.useState<Turn[]>([])
  const [turn,update]=React.useState<Turn>({question:g.input.example==='creator'&&!originalChanged(g)?'What if Sponsorships drop by 40%?':g.input.example==='festival'&&!originalChanged(g)?suggestions[0]:'Do the numbers add up?'})
  const [draft,type]=React.useState(''),[base,baseline]=React.useState(false),[expanded,expand]=React.useState(false)
  const [open,modal]=React.useState(false),[focused,focus]=React.useState<Selection>()
  const panel=React.useRef<HTMLElement>(null)
  const scan='Find changes in my documents'
  const answer=React.useMemo(()=>{
    if(turn.question!==scan)return ask(g,turn.question,docs,turn.change)
    const hits:Hit[]=[]
    for(const h of excerpts(docs)){
      if(!/\d|half|double|halve/i.test(h.text))continue
      if(passages(g,h))hits.push(h)
      else try{readClause(h.text,studio.plan);hits.push(h)}catch{}
      if(hits.length>=4)break
    }
    return {...ask(g,'',[]),intent:'evidence' as const,need:undefined,hits,title:hits.length?'Changes to review':'No supported changes found',description:hits.length?'“'+hits[0].text+'”':'Use a sentence with an exact source name and a percentage change, or a supported venue charge. You can also search the text by keyword.'}
  },[turn,g,studio.docs,studio.plan])
  const a=answer,c=a.change,preview=a.projected,shown=base?g:preview||g
  const sel=focused??a.selection??current
  const max=Math.max(...a.bars.map(b=>b.size))||1
  const options=sources(g)
  const changed=preview?.links.filter((e,i)=>g.links[i].value!==e.value).map(e=>e.id)
  const canApply=preview&&changed?.length&&preview.links.every(e=>e.value>0)
  function query(question:string,change?:Change,from?:Hit){
    if(!question.trim())return
    history([...past.slice(-11),turn]);update({question:question.trim(),change,from});type('');baseline(false);focus(undefined)
    if(panel.current)panel.current.scrollTop=0
  }
  function adjust(change:Change){
    baseline(false);focus(undefined)
    update({question:labelOf(g,change.id)+' '+(change.percent>=0?'+':'')+format(change.percent)+'%',change,from:turn.change?.id===change.id?turn.from:undefined})
  }
  const askNode=(id:string)=>query((totals(g,id).incoming?'What feeds ':'Where does ')+labelOf(g,id)+(totals(g,id).incoming?'?':' go?'))
  const pick=(selection:Selection)=>{focus(selection)}
  const highlight=focused?undefined:changed??(a.edges.length?a.edges.map(e=>e.id):undefined)
  const picked=focused?.type==='edge'?shown.links.find(e=>e.id===focused.id):undefined
  const origin=turn.from&&docs.find(d=>d.name===turn.from?.file)?turn.from:undefined
  return <main className={expanded?'expanded askMode':'askMode'}>
    <div className="visual">
      {!expanded&&<div className="visualHead"><div><div className="kicker">{preview&&!base?'Scenario preview':'Current diagram'}</div><h2>{g.input.title}</h2></div>
        {preview&&<div className="switch"><button aria-pressed={base} onClick={()=>baseline(true)}>Baseline</button><button aria-pressed={!base} onClick={()=>baseline(false)}>Preview</button></div>}
      </div>}
      <Diagram g={shown} comparison={!base&&preview?g:undefined} highlight={highlight} selection={sel} pick={pick} onEdit={pick} expanded={expanded} toggle={()=>expand(!expanded)}/>
      {!expanded&&focused&&<div className="focusCard">
        <b>{picked?labelOf(g,picked.from)+' → '+labelOf(g,picked.to)+(g.weighted?' · '+format(picked.value):''):labelOf(g,focused.id)}</b>
        {!picked&&<button className="small" onClick={()=>askNode(focused.id)}>Breakdown</button>}
        <button className="small" onClick={()=>inspect(focused)}>Source</button>
        <button className="small" aria-label="Clear focus" onClick={()=>focus(undefined)}><I name="close" size={15}/></button>
      </div>}
    </div>
    {!expanded&&<aside ref={panel} className="inspector analyst" aria-label="AI analyst">
      <div className="between aiHead"><h2><I name="spark" size={21}/>Ask Flowline</h2>
      <button className="small outline" onClick={()=>modal(true)}><I name="folder" size={16}/>Docs · {docs.length}</button></div>
      <form className="composer" onSubmit={ev=>{ev.preventDefault();query(draft)}}>
        <textarea rows={2} maxLength={480} aria-label="Ask about your data" placeholder="Ask a question about this diagram or your documents…" value={draft} onChange={ev=>type(ev.target.value)} onKeyDown={ev=>{if(ev.key==='Enter'&&!ev.shiftKey&&!ev.nativeEvent.isComposing){ev.preventDefault();query(draft)}}}/>
        <div className="between"><span><i/> Local AI</span><button aria-label="Ask question" className="primary" disabled={!draft.trim()}><I name="arrow" size={17}/></button></div>
      </form>
      <div className="quick">
        {[...(docs.some(d=>d.name!==fieldGuide.name)?[scan]:[]),...suggestions].filter(t=>t!==turn.question).slice(0,3).map(t=><button key={t} onClick={()=>query(t)}>{t}</button>)}
      </div>
      <div className="between question">
        {past.length>0&&<button className="small" aria-label="Previous question" onClick={()=>{update(past.at(-1)!);history(past.slice(0,-1));focus(undefined);baseline(false);type('')}}><I name="undo" size={15}/></button>}
        <b>{turn.question}</b><button aria-label="Edit question" title="Edit question" className="small" onClick={()=>{type(turn.question);panel.current?.querySelector('textarea')?.focus()}}><I name="edit" size={15}/></button>
      </div>
      <section className={'aiResult'+(preview?' impact':'')} aria-live="polite">
        <div className="kicker">{tools[a.intent]}</div>
        <h3>{a.title}</h3><p>{a.description}</p>
        {c&&<div className="slideChange">
          <div className="between"><select aria-label="Scenario entry point" value={c.id} onChange={ev=>adjust({...c,id:ev.target.value})}>{options.map(n=><option key={n.id} value={n.id}>{n.label}</option>)}</select><b>{c.percent>0?'+':''}{format(c.percent)}%</b></div>
          <input type="range" min="-100" max="100" step="1" value={c.percent} aria-label="Simulated change" onChange={ev=>adjust({...c,percent:+ev.target.value})}/>
        </div>}
      </section>
      {!!a.lost&&c&&<div className="backup">
        {a.backup?.length?<><button aria-pressed={c.backup} className="outline wide" onClick={()=>adjust({...c,backup:!c.backup})}><I name="network" size={16}/>{c.backup?'Remove backup routes':'Find backup routes'}</button>
        {c.backup&&<div className="reroutes">
          <b>Available extra capacity</b>
          {a.backup.map(b=><div key={b.id}>
            <button onClick={()=>pick({type:'edge',id:b.id})}><span>{b.route}</span><b>+{format(b.extra)} of {format(b.needed)}</b></button>
            <input type="range" min="0" max={b.needed} aria-label={'Extra capacity for '+b.route} step={quantum(g)===1?1:quantum(g)===100?.01:'any'} value={b.extra} onChange={ev=>adjust({...c,limits:{...c.limits,[b.id]:+ev.target.value}})}/>
          </div>)}
          <p>Starts at the required amount. Lower each slider to what the route can actually handle. Unfilled places stay empty.</p>
        </div>}</>:<p className="fine">No other direct source feeds the affected destinations.</p>}
      </div>}
      {origin&&<div className="fromDoc">Based on {origin.file} · p. {origin.page}<blockquote>{origin.text}</blockquote>{c?.percent!==readRate(origin.text)&&<b>Percentage manually adjusted</b>}</div>}
      {a.need==='node'&&<div className="quick">{options.map(n=><button key={n.id} onClick={()=>query('What if '+n.label+' drops by how much?')}>{n.label}</button>)}</div>}
      {a.need==='rate'&&a.selection&&<div className="quick">{[-100,-50,-10,10,50].map(percent=><button key={percent} onClick={()=>adjust({id:a.selection!.id,percent})}>{percent}%</button>)}</div>}
      {a.need==='docs'&&<button className="linkButton" onClick={()=>modal(true)}>Add a document <I name="plus"/></button>}
      {a.bars.length>0&&<div className="aiBars"><b>{preview?'Change at each exit':a.intent==='path'?'Shortest directed route':'Breakdown'}</b>
        {a.bars.map(b=><button key={b.id} aria-pressed={focused?.id===b.id} onClick={()=>pick({type:b.id.startsWith('e')?'edge':'node',id:b.id})}>
          <span>{b.name}</span><strong>{b.value}</strong>
          <i><i style={{width:100*b.size/max+'%'}}/></i>
        </button>)}
      </div>}
      {a.hits.length>0&&<>
        {a.hits.map((h,i)=>{
          const proposal=passages(g,h)
          let clause=false
          try{readClause(h.text,studio.plan);clause=true}catch{}
          return <div className="fromDoc" key={i}><b>[{i+1}] {h.file} · p. {h.page} · sentence {h.sentence}</b>
            {i>0&&<blockquote>{h.text}</blockquote>}
            {proposal&&<button className="outline wide" onClick={()=>query('Simulate '+labelOf(g,proposal.id)+' '+(proposal.percent>=0?'+':'')+format(proposal.percent)+'%',proposal,h)}>Test this scenario <I name="arrow" size={15}/></button>}
            {clause&&<button className="outline wide" onClick={()=>quote(h.text)}>Review venue charge <I name="arrow" size={15}/></button>}
          </div>
        })}
        {turn.question===scan?<p className="fine">Up to four candidate terms. Check surrounding conditions in Docs before testing a change.</p>:<Synthesis key={JSON.stringify([turn.question,a.hits])} question={turn.question} hits={a.hits}/>}
      </>}
      {preview&&<p className="assumptions">{c?.backup?'Backup traffic splits across other direct sources in proportion to their existing volumes.':'No rerouting.'} Downstream shares stay fixed{quantum(g)===1?', rounded to whole counts':quantum(g)===100?', rounded to cents':''}. {preview.links.some(e=>!e.value)&&'Zero flows are preview only.'}</p>}
      <Evidence key={turn.question} g={g} a={a} inspect={inspect}/>
      <div className="resultActions">
        {preview&&<button className="primary" disabled={!canApply} onClick={()=>apply(preview,a.selection!)}>Apply to diagram</button>}
        {(a.edges.length>0||a.hits.length>0)&&<button className="outline" onClick={()=>brief(g,a,turn)}><I name="export" size={15}/>Export brief</button>}
      </div>
      <details className="explainAI"><summary>How did AI answer?</summary>
        <p>A small neural classifier trained on {a.examples} example questions chooses an analysis tool. Labels and percentages are checked against your data. This can misread unfamiliar requests.</p>
        <p>{turn.question===scan?'This scan checks sentences for a named source and supported change or a venue fee.':turn.change?'You selected a scenario. Its current values override the classifier.':'Selected analysis · '+tools[a.intent]+'.'} Calculations run locally. Document search ranks matching sentences with BM25. Only the optional Ollama feature generates free text.</p>
        <p>Try asking in English or Romanian. Use exact names from the diagram.</p>
      </details>
    </aside>}
    {open&&<Documents all={docs} close={()=>modal(false)} save={newDocs=>{set({...studio,docs:newDocs});history([]);focus(undefined);baseline(false);update({question:newDocs.length?scan:'Do the numbers add up?'})}}/>}
  </main>
}
