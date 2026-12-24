import * as React from 'react'
import {Modal} from './dialogs'
import {I} from './icons'
import {calendar,TextPlan,Task,Topic,analyzeText,editTask,removeTask,validTextPlan,clean} from './textPlan'
import {catPlan,lectureNote,studioNote} from './textExamples'
import {download} from './project'
import {readDocument} from './documents'
import {retrieve} from './retrieve'
import {Synthesis} from './assistant'

type Form={p:TextPlan;save:(p:TextPlan)=>void;close:()=>void}
export function TextForm({initial,existing,save,close}:{initial?:string;existing?:TextPlan;save:Form['save'];close:()=>void}){
  const [source,type]=React.useState(initial??''),[name,title]=React.useState('')
  const [loading,busy]=React.useState(false),[error,tell]=React.useState('')
  const input=React.useRef<HTMLInputElement>(null)
  function change(text:string){type(text);tell('')}
  function apply(){
    try{
      const p=analyzeText(source,name)
      if(!validTextPlan(p))throw Error('Please check the input for incomplete headings or unsupported text.')
      save(p)
    }catch(e){tell((e as Error).message)}
  }
  async function load(file:File){
    busy(true)
    try{
      const doc=await readDocument(file)
      change(doc.pages.join('\n\n'))
    }catch(e){tell((e as Error).message)}finally{busy(false)}
  }
  return <Modal title={initial===undefined?'Turn text into a map':'Review source text'} close={close}>
    <div className="wfForm txInput">
      <p>Paste a plan, article, meeting notes or a list. Flowline finds topics, possible tasks and times on this device.</p>
      <div className="wfRow">
        <button className="outline small" disabled={loading} onClick={()=>input.current?.click()}><I name="upload" size={14}/>{loading?'Reading…':'PDF, TXT or MD'}</button>
        <input hidden ref={input} aria-label="Text document file" type="file" accept=".pdf,.md,.txt" onChange={e=>{const f=e.target.files?.[0];if(f)load(f);e.target.value=''}}/>
        <span className="wfGrow"/>
        <select aria-label="Try example text" disabled={loading} value="" onChange={e=>{const v=[catPlan,studioNote,lectureNote][+e.target.value];if(v){change(v);title('')}}}>
          <option value="" disabled>Try an example</option><option value="0">Cat feeding plan</option><option value="1">Photo shoot</option><option value="2">Sound waves</option>
        </select>
      </div>
      <textarea data-focus aria-label="Paste text" disabled={loading} value={source} placeholder={'Paste your text here…\n\nHeadings are optional. Times like 7:00 am or 19:00 become schedule entries.'} onChange={e=>change(e.target.value)}/>
      <label>Map title <span className="muted">· optional</span><input value={name} onChange={e=>title(e.target.value)} maxLength={160} placeholder="Use the document heading"/></label>
      {existing&&<p>Making a new map replaces the active text map, including edits and checkmarks. Save your project first to keep a copy.</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="wfRow"><span className="txMuted">{source.length.toLocaleString()} characters</span><span className="wfGrow"/><button onClick={close}>Cancel</button><button className="primary" disabled={!source.trim()||loading} onClick={apply}>Map text<I name="arrow" size={16}/></button></div>
    </div>
  </Modal>
}

export function newTask(p:TextPlan,line=0,name=''):Task{
  let id=1;while(p.tasks.some(t=>t.id===id))id++
  return {id,name:name.slice(0,240),time:'',repeat:'Unspecified',line,optional:false,done:false}
}
export function TaskForm({p,task,save,close}:{task:Task}&Form){
  const [t,set]=React.useState(task)
  const existing=p.tasks.some(v=>v.id===t.id)
  return <Modal title={existing?'Edit task':'Add task'} close={close}>
    <form className="wfForm txEdit" onSubmit={e=>{e.preventDefault();if(t.name.trim())save(editTask(p,{...t,name:t.name.trim(),edited:true}))}}>
      <label>Task name<input data-focus required value={t.name} maxLength={240} onChange={e=>set({...t,name:e.target.value})}/></label>
      <div className="txCols">
        <label>Time<input type="time" value={t.time} onChange={e=>set({...t,time:e.target.value})}/></label>
        <label>Frequency<select value={t.repeat} onChange={e=>set({...t,repeat:e.target.value as Task['repeat']})}>{['Once','Daily','Weekly','Unspecified'].map(v=><option key={v}>{v}</option>)}</select></label>
      </div>
      <label className="checkbox"><input type="checkbox" checked={t.optional} onChange={e=>set({...t,optional:e.target.checked})}/>Optional task</label>
      {!!task.line&&<div className="txQuote"><b>Original · line {task.line}</b><p>{p.source.split(/\r?\n/)[task.line-1]}</p></div>}
      <div className="wfRow">
        {existing&&<button type="button" className="wfDanger" onClick={()=>save(removeTask(p,t.id))}>Remove task</button>}
        <span className="wfGrow"/><button type="button" onClick={close}>Cancel</button><button className="primary" disabled={!t.name.trim()}>Save task</button>
      </div>
    </form>
  </Modal>
}

export function TopicForm({p,topic,line,save,close,add}:{topic:Topic;line?:number;add:(task:Task)=>void}&Form){
  const [draft,set]=React.useState(topic)
  const source=p.source.split(/\r?\n/)
  const list=source.slice(topic.first-1,topic.last).map((text,i)=>({text,n:topic.first+i})).filter(s=>s.text.trim())
  const [selected,select]=React.useState(line??list[0]?.n)
  const selectedRef=React.useRef<HTMLButtonElement>(null)
  React.useEffect(()=>{selectedRef.current?.scrollIntoView({block:'nearest'})},[selected])
  return <Modal title="Topic and evidence" close={close}>
    <div className="wfForm txInput">
      <label>Topic name<input value={draft.label} maxLength={100} onChange={e=>set({...draft,label:e.target.value})}/></label>
      {draft.points.some(pt=>!pt.task)&&<div className="txPoints">
        <b>Map highlights</b>
        {draft.points.map((pt,i)=>!pt.task&&<input key={i} aria-label={'Highlight '+(i+1)} value={pt.label} maxLength={240} onFocus={()=>select(pt.line)} onChange={e=>set({...draft,points:draft.points.map((v,j)=>j===i?{...v,label:e.target.value}:v)})}/>)}
      </div>}
      <p>Select an original line to turn it into a task. Editing the map keeps the original text intact.</p>
      <div className="txSources">{list.map(s=><button key={s.n} aria-pressed={selected===s.n} ref={selected===s.n?selectedRef:undefined} onClick={()=>select(s.n)}><b>{s.n}</b><span>{s.text}</span></button>)}</div>
      <div className="wfRow"><button className="outline small" disabled={!selected||p.tasks.length>=500} onClick={()=>add(newTask(p,selected,clean(source[selected-1])))}><I name="plus" size={15}/>Task from line {selected}</button>
        <span className="wfGrow"/><button onClick={close}>Cancel</button><button className="primary" disabled={!draft.label.trim()||draft.points.some(pt=>!pt.label.trim())} onClick={()=>save({...p,topics:p.topics.map(t=>t===topic?draft:t)})}>Save topic</button>
      </div>
    </div>
  </Modal>
}

export function AskText({p,close}:{p:TextPlan;close:()=>void}){
  const [q,type]=React.useState(''),[asked,ask]=React.useState('')
  const hits=React.useMemo(()=>asked?retrieve(asked,[{name:p.title,pages:[p.source]}]):[],[asked,p])
  const suggestions=p.topics.slice(0,5).map(t=>t.label)
  return <Modal title="Ask this text" close={close}>
    <div className="wfForm txInput">
      <p>Search your original text for matching passages. The built-in search ranks words and phrases locally.</p>
      <form className="txQuery" onSubmit={e=>{e.preventDefault();ask(q.trim())}}>
        <input data-focus aria-label="Question about text" value={q} maxLength={450} onChange={e=>type(e.target.value)} placeholder="What does the plan say about…?"/>
        <button className="primary" disabled={!q.trim()}>Find</button>
      </form>
      {!asked&&<div className="txSuggestions">{suggestions.map((s,i)=><button className="small" key={i} onClick={()=>{type(s);ask(s)}}>{s}</button>)}</div>}
      {asked&&!hits.length&&<p role="status">No matching passage found. Try a word that appears in the source.</p>}
      {!!hits.length&&<>
        <div className="txSources">{hits.map((h,i)=><div className="txQuote" key={i}><b>[{i+1}] Passage {h.sentence}</b><p>{h.text}</p></div>)}</div>
        <Synthesis key={asked} question={asked} hits={hits}/>
      </>}
    </div>
  </Modal>
}
function localDate(){
  const date=new Date()
  return [date.getFullYear(),String(date.getMonth()+1).padStart(2,'0'),String(date.getDate()).padStart(2,'0')].join('-')
}
export function CalendarForm({p,close}:{p:TextPlan;close:()=>void}){
  const [start,begin]=React.useState(localDate),[end,until]=React.useState(localDate),[include,toggle]=React.useState(false),[error,tell]=React.useState('')
  const tasks=p.tasks.filter(t=>t.time&&(include||!t.optional))
  return <Modal title="Export calendar" close={close}><div className="wfForm txEdit">
    <p>Review these times. Events start on your chosen date in the calendar’s local time. Only daily and weekly items repeat through the end date. Unspecified frequencies run once.</p>
    <div className="txCols"><label>Start date<input type="date" value={start} onChange={e=>{begin(e.target.value);if(end<e.target.value)until(e.target.value)}}/></label><label>End date<input type="date" value={end} min={start} onChange={e=>until(e.target.value)}/></label></div>
    {p.tasks.some(t=>t.time&&t.optional)&&<label className="checkbox"><input type="checkbox" checked={include} onChange={e=>toggle(e.target.checked)}/>Include optional entries</label>}
    <div className="txSources">{tasks.map(t=><p className="txQuote" key={t.id}><b>{t.time} · {t.repeat}</b> {t.name}</p>)}</div>
    {!tasks.length&&<p>Choose an entry with a time to export.</p>}
    <p>The .ics file can be imported into your calendar. No invitations are sent.</p>
    {error&&<p role="alert">{error}</p>}
    <div className="wfRow"><span className="wfGrow"/><button onClick={close}>Cancel</button><button className="primary" disabled={!tasks.length} onClick={()=>{try{download(calendar(p,start,include,end),'Flowline-schedule.ics','text/calendar');close()}catch(e){tell((e as Error).message)}}}>Download .ics</button></div>
  </div></Modal>
}
