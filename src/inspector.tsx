import * as React from 'react'
import {Graph, Selection, labelOf, parse, related, selectRow, totals, format} from './graph'
import {paint} from './layout'
import {I} from './icons'

type Props={g:Graph; selection:Selection; pick:(s:Selection)=>void; edit:()=>void; source:()=>void;simulate:()=>void}

export function Inspector({g,selection,pick,edit,source,simulate}:Props){
  const original=React.useMemo(()=>parse(g.input),[g.input])
  const isNode=selection.type==='node'
  const edges=related(g,selection)
  const ids=new Set(edges.flatMap(e=>e.rows))
  const e=edges[0]
  const sourceItem=original.links.find(x=>x.id===e.id)
  const values=totals(g,selection.id)
  const touched=isNode?original.nodes.find(n=>n.id===selection.id)?.label!==labelOf(g,selection.id):
    !sourceItem||sourceItem.value!==e.value||sourceItem.from!==e.from||sourceItem.to!==e.to||
    labelOf(original,sourceItem.from)!==labelOf(g,e.from)||labelOf(original,sourceItem.to)!==labelOf(g,e.to)
  const table=React.useRef<HTMLDivElement>(null)
  React.useLayoutEffect(()=>{
    const parent=table.current, item=parent?.querySelector<HTMLElement>('.marked')
    if(!parent||!item)return
    const dy=item.getBoundingClientRect().top-parent.getBoundingClientRect().top
    if(dy<33||dy+item.offsetHeight>parent.clientHeight)parent.scrollTop+=dy-Math.max(36,parent.clientHeight*.35)
  },[selection,g])
  const map=g.mapping
  const cols=map?[map.from,map.to,...(map.value<0?[]:[map.value])]:[]
  const note=g.kind==='Notes'
  const rawRows=g.rows.filter(row=>ids.has(row.line))
  const highlight=(id:string)=><button className="endpoint" title={'Inspect '+labelOf(g,id)} onClick={()=>pick({type:'node',id})}><span style={{background:paint(g,id)[0]}}/>{labelOf(g,id)}</button>
  return <aside className="inspector" aria-label="Source and details">
    <section className="source">
      <div className="section-title"><I name={note?'learn':'table'} size={19}/><h2>{note?'Original note':'Source data'}</h2>
        {note?<span className="tag">{g.input.mode==='note'?'Reviewed':'Hand-labelled'}</span>:<button className="muted small" onClick={source} aria-label="Edit source"><I name="edit" size={14}/>Edit</button>}
      </div>
      <div ref={table} className={'records '+(note?'prose':'')+(cols.length===2?' two':'')}>
        {map&&<div className="row heading"><span>#</span>{cols.map(c=><span key={c} title={g.fields[c]}>{c===-1?'From':g.fields[c]||'Column '+(c+1)}</span>)}</div>}
        {g.rows.map(r=>{
          const hits=g.links.filter(e=>e.rows.includes(r.line))
          return <button key={r.line} className={(map?'row':'sentence')+(ids.has(r.line)?' marked':'')} aria-pressed={ids.has(r.line)}
            aria-label={'Source '+r.line+' '+r.text} disabled={!hits.length} title={r.text+(hits.length>1?' · Select again to cycle through links':'')}
            onClick={()=>pick(selectRow(g,r.line,selection))}>
            <span>{r.line}</span>{map?cols.map(c=><span key={c}>{c===-1?'Total':r.cells[c]}</span>):<span>{r.text}</span>}
          </button>
        })}
      </div>
      <div className="caption">{note?'Select a highlighted sentence to follow its links.':<><span>{g.kind}</span><b>·</b>{g.rows.length} {g.rows.length===1?'row':'rows'}<span className="local"><i/>Local only</span></>}</div>
    </section>
    <section className="detail" aria-live="polite">
      <div className="section-title"><I name={isNode?'network':'link'} size={18}/><h2>{isNode?'Node details':'Connection'}</h2>
        {touched&&<span className="tag">Edited</span>}</div>
      {isNode?<><div className="name">{labelOf(g,selection.id)}</div>
        <div className="split"><span>Incoming <strong>{format(values.incoming)}</strong></span><span>Outgoing <strong>{format(values.outgoing)}</strong></span></div>
        {values.mismatch&&<p className="warn">Incoming and outgoing differ by {format(Math.abs(values.incoming-values.outgoing))} {g.unit}.</p>}
        <div className="incidents">{edges.map(l=><button key={l.id} onClick={()=>pick({type:'edge',id:l.id})}>
          {labelOf(g,l.from)} <I name="arrow" size={14}/> {labelOf(g,l.to)} {g.weighted&&<b>{format(l.value)}</b>}</button>)}</div>
      </>:<>
        <div className="pair">{highlight(e.from)}<I name="arrow" size={18}/>{highlight(e.to)}</div>
        {g.weighted&&<div className="metric"><strong>{format(e.value)}</strong> {g.unit||'units'}</div>}
        {sourceItem&&g.input.mode==='cafe'&&<p className="fact">{e.note?e.note+' on this channel. ':''}Sales by channel are unknown. The €15,000 total covers all three.</p>}
        {!rawRows.length?<p className="fact">Added in the visual editor. This connection has no imported source row.</p>:<div className="support">
          <div className="evidenceTitle">{note?'Original sentence':g.kind==='JSON'?'Original record':'Original row'}{rawRows.length>1?'s':''} {rawRows.slice(0,4).map(r=>r.line).join(', ')}{rawRows.length>4?' …':''}</div>
          <div className="quotes">{rawRows.map(r=><div key={r.line} className={note?'quote':'code'}>{r.text}</div>)}</div>
        </div>}
      </>}
      <div className="editActions"><button className="outline wide" onClick={edit}><I name="edit" size={15}/>{isNode?'Rename node':'Edit connection'}</button>
      {!isNode&&g.weighted&&<button className="primary small" onClick={simulate}>What if?</button>}</div>
    </section>
  </aside>
}
