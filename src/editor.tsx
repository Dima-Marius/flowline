import * as React from 'react'
import {Graph,Page,Selection,Link,labelOf,parse,totals,format,firstSelection,connected} from './graph'
import {Diagram} from './diagram'
import {Modal} from './dialogs'
import {I} from './icons'
import {attach,removeLink,setAmount,autoLayout,exportRoutes,rebalance} from './manipulate'
import {differences,download} from './project'
import {quantum} from './analyst'
import {paint} from './layout'

type Add={kind:'add';from:string;to?:string;split?:Link}
type Dialog=Add|{kind:'remove';link:Link}|{kind:'review'}|{kind:'balance';id:string}
type Props=Page&{pick:(s:Selection)=>void;commit:(g:Graph,s:Selection)=>void;done:()=>void;edit:(s:Selection)=>void;expanded:boolean;toggle:()=>void}
const endpoint=(g:Graph,l:Link)=>labelOf(g,l.from)+' → '+labelOf(g,l.to)
function AddRoute({g,op,close,save}:{g:Graph;op:Add;close:()=>void;save:(p:Page)=>void}){
  const e=op.split,step=quantum(g)
  const [from,start]=React.useState(op.from),[to,end]=React.useState(op.to??'')
  const [amount,change]=React.useState(e?String(step&&e.value*step>=2?Math.floor(e.value*step/2)/step:e.value/2):'')
  const num=Number(amount)
  let result:Page|undefined,error=''
  try{result=attach(g,from,to,num,e?.id)}catch(err){error=(err as Error).message}
  const filled=from.trim()&&to.trim()&&(!g.weighted||amount)
  const remainder=e?+(e.value-num).toPrecision(14):0
  return <Modal title={e?'Split route':'Add a route'} close={close}>
    <form className="addRoute" onSubmit={ev=>{ev.preventDefault();if(result)save(result)}}>
      {e?<div className="origin"><b>{endpoint(g,e)}</b><strong>{format(e.value)} {g.unit}</strong></div>:
        <label>From<input list="nodes" value={from} maxLength={100} onChange={ev=>start(ev.target.value)} onFocus={ev=>ev.target.select()} placeholder="Select or name a new source" required/></label>}
      <label>{e?'Send part of the flow to':'To'}<input list="nodes" data-focus={!to||undefined} value={to} maxLength={100} onChange={ev=>end(ev.target.value)} onFocus={ev=>ev.target.select()} placeholder="Select or name a new destination" required/></label>
      <datalist id="nodes">{g.nodes.map(n=><option key={n.id} value={n.label}/>)}</datalist>
      <p className="fine">Choose an existing node or type a new name to create one.</p>
      {g.weighted&&<label>{e?'Amount to move':'Amount'} {g.unit&&'('+g.unit+')'}<input data-focus={!!op.to||undefined} type="number" step="any" value={amount} onChange={ev=>change(ev.target.value)} placeholder="Enter a positive amount" required/></label>}
      {e&&<div className="alloc">
        <input aria-label="Share to move" type="range" min="0" max={e.value} step={step&&e.value*step>=2?1/step:'any'} value={Math.max(0,Math.min(e.value,num))} onChange={ev=>change(ev.target.value)}/>
        {num>0&&remainder>0&&<>
          <div className="between"><span>{labelOf(g,e.to)}</span><b>{format(remainder)}</b></div>
          <div className="between"><span>{to||'New destination'}</span><b>{format(num)}</b></div>
          <div className="between"><span>Source total unchanged</span><I name="check"/></div>
        </>}
      </div>}
      {filled&&error&&<p role="alert">{error}</p>}
      <div className="actions"><button type="button" onClick={close}>Cancel</button><button type="submit" className="primary" disabled={!result}>{e?'Apply split':'Add route'}</button></div>
    </form>
  </Modal>
}

function Quantity({g,link,select,preview,save,warn}:{g:Graph;link:Link;select:()=>void;preview:(g?:Graph)=>void;save:(g:Graph)=>void;warn:(v:string)=>void}){
  const [text,set]=React.useState<string>()
  const skip=React.useRef(false)
  const val=Number(text)
  const invalid=text!==undefined&&(!Number.isFinite(val)||val<=0)
  return <input type="number" step="any" aria-label={'Amount for '+endpoint(g,link)} aria-invalid={invalid} value={text??link.value}
    onFocus={ev=>{skip.current=false;select();ev.target.select()}}
    onChange={ev=>{
      const s=ev.target.value;set(s);warn('')
      try{preview(setAmount(g,link.id,Number(s)))}catch{preview()}
    }}
    onKeyDown={ev=>{
      if(ev.key==='Enter'||ev.key==='Escape'){
        ev.preventDefault();ev.stopPropagation()
        if(ev.key==='Escape')skip.current=true
        ev.currentTarget.blur()
      }
    }}
    onBlur={()=>{
      preview()
      if(!skip.current&&text!==undefined){
        try{const changed=setAmount(g,link.id,val);if(changed!==g)save(changed)}
        catch{warn('Enter a positive amount. The previous value was kept.')}
      }
      set(undefined);skip.current=false
    }}/>
}
export function DataEditor({graph:g,selection:s,pick,commit,done,edit,expanded,toggle}:Props){
  const [draft,preview]=React.useState<Graph>()
  const [modal,open]=React.useState<Dialog>()
  const [issue,warn]=React.useState('')
  const table=React.useRef<HTMLDivElement>(null)
  const showing=draft??g,original=React.useMemo(()=>parse(g.input),[g.input])
  const changes=differences(original,showing)
  const moved=g.nodes.some(n=>n.position)
  const problems=showing.nodes.filter(n=>totals(showing,n.id).mismatch)
  const edge=showing.links.find(e=>e.id===s.id)
  const unit=g.unit||'value'
  const digits=quantum(g)
  const active=s.type==='node'?s.id:edge!.from
  const close=()=>open(undefined)
  function save(graph:Graph,selection:Selection){
    preview(undefined);close();warn('')
    if(graph!==g)commit(graph,selection)
  }
  const linkSelect=(id:string)=>pick({type:'edge',id})
  const add=(from:string,to?:string)=>open({kind:'add',from:labelOf(g,from),to:to?labelOf(g,to):undefined})
  React.useEffect(()=>{
    const node=table.current?.querySelector<HTMLElement>('.routeActive')
    if(!node||!table.current)return
    const parent=table.current,dy=node.getBoundingClientRect().top-parent.getBoundingClientRect().top
    if(dy<33||dy+node.clientHeight>parent.clientHeight)parent.scrollTop+=dy-parent.clientHeight*.46
  },[s.id])
  React.useEffect(()=>{preview(undefined);warn('')},[g])
  const selectedNode=s.type==='node'?totals(showing,s.id):undefined
  let correction:Graph|undefined,error=''
  if(modal?.kind==='balance'){
    try{correction=rebalance(g,modal.id)}catch(err){error=(err as Error).message}
  }
  return <main className={expanded?'expanded editing':'editing'}>
    <Diagram g={showing} selection={s} pick={pick} onEdit={edit} expanded={expanded} toggle={toggle}
      editor={{preview,commit:save,done,connect:add,reset:moved?()=>save(autoLayout(g),s):undefined}}/>
    {!expanded&&<aside className="inspector editPanel" aria-label="Data editor">
      <div className="between editorHeading"><h2><I name="table" size={19}/>Data editor</h2>
        <button className="small outline" title="Export current route totals" onClick={()=>download(exportRoutes(showing),'Flowline-routes.csv','text/csv;charset=utf-8')}><I name="export" size={15}/>Export CSV</button>
      </div>
      <p className="editHelp">{g.weighted?'Drag a number left or right to adjust it. ':''}Move cards within a column or freely in Network. Drag <b>+</b> to another card to connect them.</p>
      {!!problems.length&&<div className="topBalance"><button className="small" onClick={()=>open({kind:'balance',id:problems[0].id})}><I name="info" size={15}/>{problems.length===1?'Review imbalance at '+problems[0].label:problems.length+' unbalanced nodes'}<I name="right" size={14}/></button></div>}
      <div className="between tableBar">
        <b>{g.links.length} routes</b>
        <button className="small primary" onClick={()=>add(active)}><I name="plus" size={14}/>Add route</button>
      </div>
      <div ref={table} className={'routes'+(g.weighted?' measured':'')}>
        <div className="sheetHead"><span>From</span><span>To</span>{g.weighted&&<span title={unit}>{unit}</span>}</div>
        {showing.links.map(l=>{
          const select=()=>linkSelect(l.id)
          const base=original.links.find(e=>e.id===l.id),raw=g.links.find(e=>e.id===l.id)!
          const changed=!base||l.value!==base.value||endpoint(showing,l)!==endpoint(original,base)
          const pressed=s.id===l.id||s.id===l.from||s.id===l.to
          return <div key={l.id} className={'sheetLine'+(pressed?' routeActive':'')+(changed?' routeChanged':'')}>
            <button type="button" aria-pressed={pressed} aria-label={'Select '+endpoint(showing,l)} title={(base?'Original · '+endpoint(original,base)+(g.weighted?' · '+format(base.value):''):'Manually added')+' · Double-click to edit'} onClick={select} onDoubleClick={()=>edit({type:'edge',id:l.id})}>
              <span><i style={{background:paint(showing,l.from)[0]}}/>{labelOf(showing,l.from)}</span><span>{labelOf(showing,l.to)}</span>
            </button>
            {g.weighted&&<Quantity link={draft?l:raw} g={g} select={select} preview={preview} warn={warn} save={graph=>save(graph,{type:'edge',id:l.id})}/>}
          </div>
        })}
      </div>
      {issue&&<p role="alert">{issue}</p>}
      <div className="summaryLine"><span>{g.links.some(l=>l.rows.length>1)?'Duplicate rows combined':'Original data kept'}</span>
        <button className="small" onClick={()=>open({kind:'review'})}>{changes.length?changes.length+(changes.length===1?' change':' changes'):'Compare'}<I name="right" size={13}/></button>
      </div>
      <div className="editChoice">
        <div className="kicker">{edge?'Selected route':'Selected node'}</div>
        <h3>{edge?endpoint(showing,edge):labelOf(showing,s.id)}</h3>
        {edge&&g.weighted&&<div className="between editorMetric"><strong>{format(edge.value)} <small>{g.unit}</small></strong>
          <div className="quickAmounts">{[-10,10].map(p=><button key={p} className="small" onClick={()=>{
            const n=edge.value*(100+p)/100
            const value=digits?Math.round(n*digits)/digits:+n.toPrecision(10)
            try{
              if(value===edge.value)return warn('This percentage rounds to the same value. Type an amount in the table.')
              save(setAmount(g,edge.id,value),s)
            }catch(err){warn((err as Error).message)}
          }}>{p>0?'+':''}{p}%</button>)}</div>
        </div>}
        {edge&&<p className="credit">{edge.rows.length?'Source '+(edge.rows.length===1?'row ':'rows ')+edge.rows.slice(0,4).join(', ')+(edge.rows.length>4?'…':''):'Manual route · no source row'}</p>}
        {selectedNode&&<div className="editorTotals">In <b>{format(selectedNode.incoming)}</b> Out <b>{format(selectedNode.outgoing)}</b></div>}
        <div className="routeTools">
          <button className="outline small" onClick={()=>edit(s)}><I name="edit" size={14}/>{edge?'Edit route':'Rename'}</button>
          {edge&&g.weighted&&<button className="outline small" onClick={()=>open({kind:'add',from:labelOf(g,edge.from),split:edge})}><I name="split" size={15}/>Split</button>}
          {!edge&&<button className="outline small" onClick={()=>add(s.id)}><I name="plus" size={15}/>Connect</button>}
          {edge&&<button className="small removeRoute" disabled={g.links.length===1} onClick={()=>open({kind:'remove',link:edge})} aria-label="Remove route" title="Remove route"><I name="trash" size={16}/></button>}
        </div>
      </div>
      {problems.length>0&&<div className="gaps">
        {problems.map(n=>{
          const t=totals(showing,n.id)
          return <div className="between" key={n.id}><div><b>{n.label}</b><p>{format(t.incoming)} in · {format(t.outgoing)} out</p></div>
            <button className="outline small" onClick={()=>open({kind:'balance',id:n.id})}>Balance</button></div>
        })}
      </div>}
    </aside>}
    {modal?.kind==='add'&&<AddRoute g={g} op={modal} close={close} save={p=>save(p.graph,p.selection)}/>}
    {modal?.kind==='review'&&<Modal title="Changes from the original" close={close}>
      <p className="sub">Compare current route totals with the imported data. Export CSV creates one row per route. Save a project to keep original rows, layout and undo history.</p>
      <div className="changes">{changes.length?changes.map((d,i)=><div className="diff" key={i}><b>{d.route}</b><span>{d.before===undefined?'Added':g.weighted?format(d.before):'Linked'} → {d.after===undefined?'Removed':g.weighted?format(d.after):'Linked'}</span></div>):<p>All routes match the original data.</p>}</div>
      <div className="actions">{!!(changes.length||moved)&&<button onClick={()=>save(original,firstSelection(original))}>Restore original</button>}<button className="primary" onClick={close}>Close</button></div>
    </Modal>}
    {modal?.kind==='remove'&&<Modal title="Remove route?" close={close}>
      <p>{endpoint(g,modal.link)}</p><p className="sub">The diagram will lose this route{[modal.link.from,modal.link.to].some(id=>connected(g,id).length===1)?' and any nodes left without connections':''}. The original rows stay available. Undo restores this change.</p>
      <div className="actions"><button onClick={close}>Cancel</button><button className="primary" onClick={()=>{const p=removeLink(g,modal.link.id);save(p.graph,p.selection)}}>Confirm removal</button></div>
    </Modal>}
    {modal?.kind==='balance'&&<Modal title={'Balance '+labelOf(g,modal.id)} close={close}>
      <p className="sub">This adjusts outgoing routes proportionally to match incoming volume. Other nodes may need review. Keep the difference if it reflects a real loss or stock held here.</p>
      {error&&<p role="alert">{error}</p>}
      {correction&&<div className="changes">{differences(g,correction).map(d=><div key={d.route} className="diff"><b>{d.route}</b><span>{format(d.before!)} → {format(d.after!)}</span></div>)}</div>}
      <div className="actions"><button onClick={close}>Cancel</button><button disabled={!correction} className="primary" onClick={()=>correction&&save(correction,{type:'node',id:modal.id})}>Apply balance</button></div>
    </Modal>}
  </main>
}
