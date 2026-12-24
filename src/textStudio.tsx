import * as React from 'react'
import {I} from './icons'
import {Graph} from './graph'
import {Modal} from './dialogs'
import {download} from './project'
import {TextPlan,Topic,Task,Forecast,analyzeText,amount,checklist,diagramCopy,editTask,estimate,ordered,shopping,visiblePoints} from './textPlan'
import {catPlan} from './textExamples'
import {AskText,CalendarForm,newTask,TaskForm,TextForm,TopicForm} from './textForms'

type Props={plan?:TextPlan;save:(p:TextPlan)=>void;send:(g:Graph)=>void}
type Dialog='new'|'source'|'topic'|'task'|'export'|'calendar'|'ask'|'about'
const count=(n:number,s:string)=>n+' '+s+(n===1?'':'s')
function Strategy({p,save}:{p:TextPlan;save:Props['save']}){
  const f=p.forecast,e=estimate(p),cats=f.unit==='cats'
  const unit=cats?'g':'units'
  const set=(patch:Partial<Forecast>)=>save({...p,forecast:{...f,...patch}})
  const extra=e.count&&e.units!==undefined?e.units/e.count:undefined
  const optional=e.daily.filter(t=>t.optional).length
  return <div className="txCalc">
    <p>Estimate supplies for timed daily entries. Enter your own quantities. No portion sizes or prices are assumed.</p>
    <div className="txCols">
      <label>Days<input inputMode="numeric" maxLength={5} value={f.days} onChange={ev=>set({days:ev.target.value})}/></label>
      <label>Number of {f.unit}<input inputMode="numeric" placeholder="How many?" maxLength={5} value={f.count} onChange={ev=>set({count:ev.target.value})}/></label>
    </div>
    <div className="txCols"><label>Count<select value={f.unit} onChange={ev=>save({...p,forecast:{...f,unit:ev.target.value},tasks:p.tasks.map(t=>({...t,quantity:'',price:''}))})}><option value="cats">Cats · grams</option><option value="people">People · units</option><option value="items">Items · units</option></select></label>
      <label>Currency<select value={f.currency} onChange={ev=>set({currency:ev.target.value})}><option>€</option><option>RON</option><option>$</option></select></label></div>
    {(!e.days||!e.count&&f.count)&&<p role="alert">Use whole numbers. Days can range from 1 to 3,660 and the count from 1 to 10,000.</p>}
    {!!optional&&<label className="checkbox"><input type="checkbox" checked={f.includeOptional} onChange={ev=>set({includeOptional:ev.target.checked})}/>Include optional entries every day</label>}
    {!e.daily.length?<p className="txNote">Choose a task in the schedule and give it a time and a daily frequency to model recurring supplies.</p>:<>
      <div className="txTotals">
        <b>{e.visits!==undefined?amount(e.visits)+' scheduled '+(cats?'feedings':'entries'):'No entries selected'}</b>
        {e.units!==undefined&&<strong>{amount(e.units)} {unit}{e.cost!==undefined?' · '+f.currency+' '+amount(e.cost):''}</strong>}
        {extra!==undefined&&<p>One more {cats?'cat':f.unit==='people'?'person':'item'} adds {amount(extra)} {unit}{e.cost!==undefined?' and '+f.currency+' '+amount(e.cost/e.count!):''} over this period.</p>}
      </div>
      {e.entries.map(({task,total,cost})=><div className="txItem" key={task.id}>
        <b>{task.time} · {task.name}</b>
        <div className="txCols">
          <label>{cats?'Grams per cat':'Units per '+(f.unit==='people'?'person':'item')}<input aria-label={task.time+' quantity'} maxLength={15} inputMode="decimal" placeholder="Quantity" value={task.quantity??''} onChange={ev=>save(editTask(p,{...task,quantity:ev.target.value}))}/></label>
          <label>{f.currency} per {cats?'kg':'unit'}<input aria-label={task.time+' price'} maxLength={15} inputMode="decimal" placeholder="Optional" value={task.price??''} onChange={ev=>save(editTask(p,{...task,price:ev.target.value}))}/></label>
        </div>
        {!!total&&<small>{amount(total)} {unit}{cost!==undefined?' · '+f.currency+' '+amount(cost):''}</small>}
      </div>)}
      {!e.count||e.units===undefined?<p>Enter a count and positive quantities for every included entry to see the total.</p>:e.cost===undefined&&<p>Enter a valid price for each entry for a cost estimate.</p>}
      <button className="outline wide" disabled={!e.units} onClick={()=>download(shopping(p),'Flowline-shopping-list.txt','text/plain')}><I name="export" size={16}/>Download shopping list</button>
    </>}
  </div>
}

function TextMap({p,topic,task,source}:{p:TextPlan;topic:(t:Topic,line?:number)=>void;task:(t:Task)=>void;source:()=>void}){
  return <div className="txMap">
    <div className="txTree">
      <button className="txRoot" onClick={source}><I name="learn" size={21}/><b>{p.title}</b><small>{count(p.topics.length,'topic')}</small></button>
      <div className="txBranches">{p.topics.map((v,i)=>{
        const points=visiblePoints(p,v)
        return <div key={i} className={'txBranch paint'+i%5}>
          <div className="txStem"/>
          <button className="txTopic" onClick={()=>topic(v)}><span>{String(i+1).padStart(2,'0')}</span><strong>{v.label}</strong></button>
          <div className="txLeaves">{points.length?points.map((point,j)=>{
            const t=point.task?p.tasks.find(a=>a.id===point.task):undefined
            return <button key={j} className={t?.done?'isDone':''} onClick={()=>t?task(t):topic(v,point.line)}>
              {t&&t.time&&<time>{t.time}</time>}<span>{t?t.name:point.label}</span>{t?.optional&&<small>Optional</small>}
            </button>
          }):<button onClick={()=>topic(v)}>Read section<I name="right" size={12}/></button>}</div>
        </div>
      })}</div>
    </div>
  </div>
}

export function TextStudio({plan,save,send}:Props){
  const sample=React.useMemo(()=>analyzeText(catPlan),[])
  const p=plan??sample
  const [dialog,open]=React.useState<Dialog>(),[task,select]=React.useState<Task>()
  const [topic,choose]=React.useState<Topic>(),[line,focus]=React.useState<number>()
  const [calc,forecast]=React.useState(false),[history,remember]=React.useState<TextPlan[]>([])
  const [future,prepare]=React.useState<TextPlan[]>([])
  const sorted=ordered(p),dated=sorted.filter(t=>t.time),undated=sorted.filter(t=>!t.time),done=sorted.filter(t=>t.done).length
  const close=()=>open(undefined)
  function change(next:TextPlan){
    remember([...history.slice(-39),p]);prepare([]);save(next)
  }
  function apply(next:TextPlan){change(next);close()}
  function replace(next:TextPlan){apply(next);forecast(false)}
  function show(t:Task){select(t);open('task')}
  function pick(t:Topic,n?:number){choose(t);focus(n);open('topic')}
  const row=(t:Task)=><div key={t.id} className={'txRow'+(t.done?' isDone':'')}>
    <input type="checkbox" checked={t.done} aria-label={'Complete '+(t.time||t.name)} onChange={()=>change(editTask(p,{...t,done:!t.done}))}/>
    <button onClick={()=>show(t)}>
      {t.time&&<time>{t.time}</time>}<span><strong>{t.name}</strong>
        <small>{t.repeat==='Unspecified'?'Frequency not set':t.repeat}{t.optional&&<em>Optional</em>}{t.edited?' · Edited':''}</small>
      </span><I name="edit" size={14}/>
    </button>
  </div>
  const copy=dialog==='export'?diagramCopy(p):undefined
  return <div className="labspace txPage"><div className="txWrap">
    <div className="txHeading">
      <div className="txTitle">
        <div className="txMeta"><span>{p.source===catPlan?'Example text':'Your text'}</span><span>{p.source.trim().split(/\s+/).length} words</span><button onClick={()=>open('about')}>How it works<I name="info" size={14}/></button></div>
        <h1>{p.title}</h1>
      </div>
      <div className="wfRow">
        <button className="outline" onClick={()=>open('source')}><I name="data" size={16}/>Source text</button>
        <button className="outline" onClick={()=>open('export')}><I name="export" size={16}/>Export</button>
        <button className="primary" onClick={()=>open('new')}><I name="plus" size={17}/>Paste text</button>
      </div>
    </div>
    <div className="txGrid">
      <section className="txPanel">
        <div className="txBar"><h2><I name="network" size={18}/>Topic map</h2><div className="wfRow">
          <button title="Undo changes" aria-label="Undo text change" disabled={!history.length} onClick={()=>{prepare([p,...future]);save(history.at(-1)!);remember(history.slice(0,-1))}}><I name="undo" size={17}/></button>
          <button title="Redo changes" aria-label="Redo text change" disabled={!future.length} onClick={()=>{remember([...history,p]);save(future[0]);prepare(future.slice(1))}}><I name="redo" size={17}/></button>
          <button className="txAsk" onClick={()=>open('ask')}><I name="spark" size={16}/>Ask this text</button>
        </div></div>
        <TextMap p={p} topic={pick} task={show} source={()=>open('source')}/>
        <div className="txHint"><I name="info" size={15}/>Select a topic to check the source. Select a time to change the schedule.</div>
      </section>
      <section className="txPanel txAside">
        <div className="txBar"><div className="wfTabs">
          <button aria-pressed={!calc} onClick={()=>forecast(false)}>{dated.length?'Schedule':'Checklist'}</button>
          <button aria-pressed={calc} onClick={()=>forecast(true)}>What if</button>
        </div>
        <button disabled={p.tasks.length>=500} onClick={()=>show(newTask(p))}><I name="plus" size={16}/>Add task</button></div>
        {calc?<Strategy p={p} save={change}/>:<div className="txBody">
          <div className="txProgress"><b>{dated.length?count(dated.length,'timed task'):count(p.tasks.length,'task')}</b><span>{done} of {p.tasks.length} done</span></div>
          <progress value={done} max={Math.max(1,p.tasks.length)}/>
          {p.example&&<p className="txNote">Example schedule from the text. Review times before adding them to a calendar.</p>}
          {dated.map(row)}
          {undated.length>0&&<details className="txUnscheduled" open={!dated.length}><summary>Without a time <b>{undated.length}</b></summary>{undated.map(row)}</details>}
          {!p.tasks.length&&<p className="txNote">No clear tasks detected. Choose a line in a topic to create a checklist item.</p>}
          <div className="txBottom">
            <button className="outline wide" onClick={()=>open(dated.length?'calendar':'export')}><I name="export" size={16}/>{dated.length?'Export calendar':'Export checklist'}</button>
            {!!done&&<button className="small wide" onClick={()=>change({...p,tasks:p.tasks.map(t=>({...t,done:false}))})}>Reset checkmarks</button>}
            <p>Checkmarks stay set until reset. Save your project to keep changes after closing.</p>
          </div>
          {p.warnings.some(w=>w.startsWith('Line ')||w.startsWith('Only ')||w.startsWith('Check ')||w.startsWith('Showing '))&&<button className="txWarning" onClick={()=>open('about')}>Review extraction notes<I name="right" size={14}/></button>}
        </div>}
      </section>
    </div>
  </div>
    {(dialog==='source'||dialog==='new')&&<TextForm initial={dialog==='source'?p.source:undefined} existing={plan} save={replace} close={close}/>}
    {dialog==='task'&&task&&<TaskForm p={p} task={task} save={apply} close={close}/>}
    {dialog==='topic'&&topic&&<TopicForm p={p} topic={topic} line={line} save={apply} close={close} add={show}/>}
    {dialog==='ask'&&<AskText p={p} close={close}/>}
    {dialog==='calendar'&&<CalendarForm p={p} close={close}/>}
    {dialog==='about'&&<Modal title="How Flowline reads text" close={close}><div className="wfForm">
      <p>Headings and paragraphs become topics. Word frequency and sentence cues help pick short highlights. A small local classifier and English language rules propose tasks. Times and repeat settings are inferred from the text.</p>
      <p>Check each suggestion against the source before acting. A relationship shows where an idea appears. It does not imply a sequence or a dependency.</p>
      {p.warnings.map((w,i)=><p key={i} className="txNote">{w}</p>)}
      <button className="primary" onClick={()=>open('source')}>Review source text</button>
    </div></Modal>}
    {dialog==='export'&&copy&&<Modal title="Use this plan" close={close}><div className="wfForm txOutputs">
      <button className="outline" onClick={()=>download(checklist(p),'Flowline-checklist.txt','text/plain')}><I name="export"/>Download checklist</button>
      {!!dated.length&&<button className="outline" onClick={()=>open('calendar')}><I name="export"/>Export calendar</button>}
      <button className="outline" onClick={()=>{save(p);send(copy);close()}}><I name="flow"/>Copy to diagram editor</button>
      <p>This creates a separate, editable diagram with {copy.nodes.length} nodes. You can undo that import. {1+p.topics.length+p.topics.reduce((n,t)=>n+visiblePoints(p,t).length,0)>32?'The editor fits 32 nodes. Extra highlights or topics stay here. ':''}Future edits to the copy and the text map are independent.</p>
      <p>Use Project in the header to keep the original text, map, checklist and assumptions together.</p>
    </div></Modal>}
  </div>
}
