import * as React from 'react'
import {createRoot} from 'react-dom/client'
import {example,examples,history,start,Graph,Selection,firstSelection} from './graph'
import {Diagram} from './diagram'
import {Inspector} from './inspector'
import {Edit,Import,Modal} from './dialogs'
import {I,Logo,sampleIcon} from './icons'
import {Planner} from './planner'
import {Branch,Watch,Project,NoteImport} from './actions'
import {Studio,replay} from './project'
import {presets} from './model'
import {Assistant} from './assistant'
import {fieldGuide} from './retrieve'
import {Workflows} from './workflows'
import {pizzaDemo,videoReview,cuesFrom,toChapters} from './video'
import {TextStudio} from './textStudio'
import {TextPlan} from './textPlan'
import {DataEditor} from './editor'

type Dialog='edit'|'source'|'import'|'lesson'|'project'|'note'|null
type View='text'|'workflows'|'diagram'|'branch'|'venue'|'watch'|'ask'|'editor'

function App(){
  const [state,dispatch]=React.useReducer(history,undefined,()=>start(example('festival')))
  const [view,go]=React.useState<View>(location.hash==='#text'?'text':['#workflows','#youtube'].includes(location.hash)?'workflows':location.hash==='#venues'?'venue':location.hash==='#ask'?'ask':location.hash==='#edit'?'editor':'diagram')
  const [preview,prepare]=React.useState<ReturnType<typeof replay>>()
  const [generation,renew]=React.useReducer((n:number)=>n+1,0)
  const [studio,set]=React.useState<Studio>(()=>({plan:presets,paused:false,log:[],docs:[fieldGuide],watch:'A €300 charge applies at 200 or more paid tickets.',
    workflow:location.hash==='#youtube'?videoReview(pizzaDemo.name,pizzaDemo.role,pizzaDemo.video,toChapters(cuesFrom(pizzaDemo.notes),0)):undefined}))
  const graphMode=view==='diagram'||view==='editor'
  function navigate(v:View){go(v);expand(false);advance(0);toggleMenu(false)}
  const [expanded,expand]=React.useState(false),[menu,toggleMenu]=React.useState(false)
  const [dialog,open]=React.useState<Dialog>(null)
  const [step,advance]=React.useState(0)
  const [incorrect,wrong]=React.useState(false)
  const holder=React.useRef<HTMLDivElement>(null)
  const {graph:g,selection}=state.here
  const close=()=>open(null)
  const pick=(selection:Selection)=>{
    dispatch({type:'select',selection})
    if(step===1&&selection.id==='e2')advance(2)
  }
  function load(graph:Graph,lesson=0,ask=false){
    go(ask?'ask':view==='editor'&&!lesson?'editor':'diagram');renew()
    dispatch({type:'commit',page:{graph,selection:firstSelection(graph)}})
    toggleMenu(false);expand(false);close();advance(lesson);wrong(false)
  }
  function viewText(text:TextPlan){set({...studio,text});renew();navigate('text');close()}
  function edit(s:Selection){pick(s);open('edit')}
  function apply(graph:Graph){
    dispatch({type:'commit',page:{graph,selection}})
    if(step===2&&selection.id==='e2'&&graph.links[2].from==='n3'&&graph.links[2].to==='n1'&&graph.links[2].value===250)advance(3)
    else if(step>0)advance(0)
    close()
  }
  function back(){
    if(step===3&&state.past.at(-1)?.graph.links[2]?.value===220)advance(4)
    else if(step>0)advance(0)
    dispatch({type:'undo'})
  }
  function forward(){advance(0);dispatch({type:'redo'})}
  React.useEffect(()=>{
    function keys(e:KeyboardEvent){
      if(dialog||!graphMode||document.querySelector('dialog[open]')||(e.target instanceof HTMLElement&&e.target.matches('input,textarea,select')))return
      if(e.key==='Escape'){expand(false);toggleMenu(false)}
      if(e.metaKey||e.ctrlKey){
        if(e.key.toLowerCase()==='z'){e.preventDefault();e.shiftKey?forward():back()}
        if(e.key.toLowerCase()==='y'){e.preventDefault();forward()}
      }
    }
    function dismiss(e:PointerEvent){if(!holder.current?.contains(e.target as Node))toggleMenu(false)}
    window.addEventListener('keydown',keys)
    window.addEventListener('pointerdown',dismiss)
    return ()=>{window.removeEventListener('keydown',keys);window.removeEventListener('pointerdown',dismiss)}
  })
  return <div className="shell">
    <header>
      <div className="brand"><Logo/><span>Flowline</span></div>
      <span className="divide"/>
      <nav className="navtabs" aria-label="Workspace">{([['diagram','Diagram'],['ask','Ask AI'],['text','Text'],['workflows','Workflows'],['venue','Venue planner'],['watch','Automations']] as const).map(([v,name])=>
        <button key={v} aria-label={name} aria-pressed={view===v||(view==='branch'||view==='editor')&&v==='diagram'} onClick={()=>navigate(v)}>{v==='ask'&&<I name="spark" size={16}/>}{v==='venue'?<>Venue<span className="navLong"> planner</span></>:v==='watch'?<>Auto<span className="navLong">mations</span></>:name}</button>)}</nav>
      {(graphMode||view==='ask')&&<div className="picker" ref={holder}>
        <button className="project" onClick={()=>toggleMenu(!menu)} aria-label={'Choose example, '+g.input.title} aria-expanded={menu}>
          <span>{g.input.title}</span><I name="down" size={16}/>
        </button>
        {menu&&<div className="menu">
          <div className="eyebrow">Examples</div>
          {Object.entries(examples).map(([key,v])=><button key={key} onClick={()=>load(example(key),0,view==='ask')}><I name={sampleIcon[key]}/>{v.title}{g.input.example===key&&<I name="check"/>}</button>)}
          <button onClick={()=>{toggleMenu(false);open('import')}}><I name="plus"/>My data</button>
        </div>}
      </div>}
      <div className="controls">
        {graphMode&&<>
        <button className="icon" aria-label="Undo" title="Undo (Ctrl+Z)" disabled={!state.past.length} onClick={back}><I name="undo" size={19}/></button>
        <button className="icon" aria-label="Redo" title="Redo (Ctrl+Y)" disabled={!state.future.length} onClick={forward}><I name="redo" size={19}/></button>
        <span className="divide"/>
        </>}
        <button className="study" onClick={()=>open('project')} aria-label="Project files" title="Save or open project"><I name="folder" size={18}/><span>Project</span></button>
        {view!=='workflows'&&view!=='text'&&<><button className="study" onClick={()=>open('lesson')} aria-label="Learn"><I name="learn" size={18}/><span>Learn</span></button>
        <button className="readnote" onClick={()=>open('note')} aria-label="Read a note" title="Read a handoff note"><I name="link" size={16}/><span>Read note</span></button>
        <button className="primary" onClick={()=>open('import')} aria-label="Import data"><I name="upload" size={16}/><span>Import data</span></button></>}
      </div>
    </header>
    {step>0&&<div className="lesson" aria-live="polite">
      <I name="learn"/><strong>{step<5?'Lesson 1':'Lesson 2'}</strong>
      {step===1&&<span>Select the line from <b>Taxi</b> to <b>Main stage</b>. Which source row lights up?</span>}
      {step===2&&<><span>Row 4 says 220. Change that connection to <b>250</b> and compare the stage totals.</span>
        <button onClick={()=>edit({type:'edge',id:'e2'})}>Edit Taxi link</button></>}
      {step===3&&<><span>Now 670 people arrive and 640 leave. The original row is still 220. Try <b>Undo</b>.</span><button onClick={back}>Undo edit</button></>}
      {step===4&&<><span>Back to 640 in and 640 out. An edit changes the graph while preserving the original evidence.</span><button onClick={()=>load(example('cafe'),5)}>Try the café <I name="arrow"/></button></>}
      {step===5&&<><span>{incorrect?'The total includes three channels. Which amount does the fee apply to?':'Glovo raises its fee from 30% to 40%. How much more will the café pay?'}</span>
        <button onClick={()=>wrong(true)}>€1,500</button><button onClick={()=>advance(6)}>Need Glovo sales</button></>}
      {step===6&&<span><b>Exactly.</b> Only Glovo orders incur that fee. If Glovo sales were €4,500, the extra fee would be €450. An AI should ask for the missing amount.</span>}
      <button className="exit" aria-label="End lesson" onClick={()=>advance(0)}><I name="close"/></button>
    </div>}
    {view==='editor'&&<DataEditor graph={g} selection={selection} pick={pick} edit={edit} done={()=>navigate('diagram')} commit={(graph,selection)=>dispatch({type:'commit',page:{graph,selection}})} expanded={expanded} toggle={()=>expand(!expanded)}/>}
    {view==='diagram'&&<main className={expanded?'expanded':''}>
      <Diagram g={g} selection={selection} pick={pick} onEdit={edit} expanded={expanded} toggle={()=>expand(!expanded)} openEditor={()=>navigate('editor')}/>
      {!expanded&&<Inspector g={g} selection={selection} pick={pick} edit={()=>edit(selection)} source={()=>open('source')} simulate={()=>{prepare(undefined);navigate('branch')}}/>}
    </main>}
    {view==='branch'&&<Branch state={state} studio={studio} set={set} preview={preview} close={()=>navigate('diagram')} done={(graph,s)=>{dispatch({type:'commit',page:{graph,selection:s}});navigate('diagram')}}/>}
    {view==='text'&&<TextStudio key={generation} plan={studio.text} save={text=>set({...studio,text})} send={graph=>{load(graph);navigate('editor')}}/>}
    {view==='workflows'&&<Workflows viewText={viewText} key={generation} studio={studio} set={set} g={g}/>}
    {view==='venue'&&<Planner studio={studio} set={set} load={load} watch={()=>navigate('watch')}/>}
    {view==='watch'&&<Watch g={g} studio={studio} set={set} load={load} planner={()=>navigate('venue')} branch={draft=>{prepare(draft);navigate('branch')}}/>}
    {view==='ask'&&<Assistant key={generation} g={g} current={selection} studio={studio} set={set} quote={watch=>{set({...studio,watch});navigate('watch')}} inspect={s=>{pick(s);navigate('diagram')}} apply={(graph,selection)=>{dispatch({type:'commit',page:{graph,selection}});navigate('diagram')}}/>}
    {dialog==='project'&&<Project close={close} workspace={{state,studio}} restore={w=>{set(w.studio);dispatch({type:'restore',state:w.state});renew();navigate(w.studio.text?'text':w.studio.workflow?'workflows':'diagram');close()}}/>}
    {dialog==='note'&&<NoteImport viewText={viewText} close={close} load={load}/>}
    {dialog==='edit'&&<Edit g={g} selection={selection} save={apply} close={close}/>}
    {(dialog==='source'||dialog==='import')&&<Import viewText={viewText} previous={studio.text} base={dialog==='source'?g:undefined} save={graph=>load(graph,0,view==='ask')} close={close}/>}
    {dialog==='lesson'&&<Modal title="Learn by tracing a connection" close={close}>
      <div className="tutorial">
        <p>Every box is a <b>node</b>. An arrow between two nodes is an <b>edge</b>. The source explains why the edge exists.</p>
        <button onClick={()=>load(example('festival'),1)}><b>01</b><span><strong>Follow the festival crowd</strong>Trace a link, change its value and undo your edit.</span><I name="arrow"/></button>
        <button onClick={()=>load(example('cafe'),5)}><b>02</b><span><strong>Catch a misleading calculation</strong>Find the missing fact in a café owner’s note.</span><I name="arrow"/></button>
        <p className="sub">A lesson opens example data. Undo can restore your diagram. These lessons run locally with a parser and a hand-labelled note. No AI service is connected.</p>
      </div>
    </Modal>}
  </div>
}
createRoot(document.getElementById('root')!).render(<App/>)
