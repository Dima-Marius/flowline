import * as React from 'react'
import { Graph, Selection, labelOf, related, totals, short, format, Placement } from './graph'
import {place,setAmount} from './manipulate'
import {quantum} from './analyst'
import { layout, paint, Box } from './layout'
import { I, Glyph, sampleIcon } from './icons'

type Props={g:Graph; selection:Selection; pick:(s:Selection)=>void; onEdit:(s:Selection)=>void;
  expanded:boolean; toggle:()=>void;comparison?:Graph;highlight?:string[];openEditor?:()=>void;
  editor?:{connect:(from:string,to?:string)=>void;commit:(g:Graph,s:Selection)=>void;preview:(g?:Graph)=>void;done:()=>void;reset?:()=>void}}
const clip=(s:string,n:number)=>Array.from(s).length>n?Array.from(s).slice(0,n-1).join('')+'…':s
const idFor=(id:string)=>'wire-'+id

function exportSvg(svg: SVGSVGElement,name:string,width:number,height:number){
  const copy=svg.cloneNode(true) as SVGSVGElement
  copy.querySelectorAll('[data-handle]').forEach(n=>n.remove())
  copy.setAttribute('width',String(width));copy.setAttribute('height',String(height))
  copy.setAttribute('viewBox','0 0 '+width+' '+height)
  copy.style.cssText='background:#fbfbfe;font-family:Segoe UI,Arial,sans-serif'
  copy.querySelectorAll('[tabindex]').forEach(n=>n.removeAttribute('tabindex'))
  const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(copy)],{type:'image/svg+xml;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download=name.replace(/[^\p{L}\d_-]+/gu,'-')+'.svg'
  a.click(); setTimeout(()=>URL.revokeObjectURL(url),2000)
}

export function Diagram({g,selection,pick,onEdit,expanded,toggle,comparison,highlight,openEditor,editor}:Props){
  const board=React.useRef<HTMLDivElement>(null), art=React.useRef<SVGSVGElement>(null)
  const [dimension,resize]=React.useState([980,560])
  const [mode,setMode]=React.useState<'flow'|'network'>('flow')
  const [view,setView]=React.useState({x:0,y:0,k:1})
  const [hot,hover]=React.useState('')
  const [w,h]=dimension
  React.useLayoutEffect(()=>{
    const ro=new ResizeObserver(([e])=>resize([e.contentRect.width,e.contentRect.height]))
    ro.observe(board.current!);return ()=>ro.disconnect()
  },[])
  const narrow=w<690
  const chart=React.useMemo(()=>layout(g,mode,narrow?Math.max(374,w-10):Math.max(800,Math.min(w-25,1250)),narrow?Math.max(355,h-8):Math.min(670,Math.max(520,h-30)),comparison?Math.max(...comparison.nodes.map(n=>totals(comparison,n.id).max)):0),[g,w,h,mode,narrow,comparison])
  const {width,height,network,cyclic,boxes,wires}=chart
  const sx=width/view.k,sy=height/view.k
  const fit=()=>setView({x:0,y:0,k:1})
  const zoom=(factor:number)=>setView(v=>({...v,k:Math.min(10,Math.max(.5,v.k*factor))}))
  React.useEffect(fit,[g.input,mode,expanded])
  const drag=React.useRef<{px:number;py:number;x:number;y:number}>()
  type Gesture={kind:'move'|'value'|'connect';id:string;graph:Graph;x:number;y:number;cx:number;cy:number;next?:Graph;pointer:number}
  const gesture=React.useRef<Gesture>()
  const [wire,draw]=React.useState<{x:number;y:number;tx:number;ty:number;over?:string}>()
  function point(e:React.PointerEvent){
    const p=art.current!.createSVGPoint()
    p.x=e.clientX;p.y=e.clientY
    return p.matrixTransform(art.current!.getScreenCTM()!.inverse())
  }
  function startEdit(e:React.PointerEvent,id:string,kind:Gesture['kind']){
    if(!editor||e.button!==0||gesture.current)return
    e.stopPropagation()
    const {x,y}=point(e)
    const b=boxes.find(n=>n.id===id)
    gesture.current={kind,id,x,y,cx:b?.x??0,cy:b?.y??0,graph:g,pointer:e.pointerId}
    art.current!.setPointerCapture(e.pointerId)
    pick({type:kind==='value'?'edge':'node',id})
    if(kind==='connect')draw({x,y,tx:x,ty:y})
  }
  function moveEdit(e:React.PointerEvent,d:Gesture){
    if(!editor||e.pointerId!==d.pointer)return
    const {x,y}=point(e),dx=x-d.x,dy=y-d.y
    if(d.kind==='connect'){
      const over=boxes.find(b=>b.id!==d.id&&Math.abs(x-b.x)<=b.w/2+7&&Math.abs(y-b.y)<=b.h/2+7)
      draw({x:d.x,y:d.y,tx:x,ty:y,over:over?.id})
      return
    }
    if(!d.next&&Math.hypot(dx,dy)<3)return
    if(d.kind==='move'){
      const key:Placement=network?(narrow?'ring':'network'):(narrow?'stack':'wide')
      const clamp=(n:number)=>Math.max(0,Math.min(1,n))
      const px=clamp((d.cx+dx)/width),py=clamp((d.cy+dy)/height)
      const b=boxes.find(n=>n.id===d.id)!
      const ax=network||narrow?px*width:d.cx,ay=network||!narrow?py*height:d.cy
      if(boxes.some(o=>o.id!==d.id&&Math.abs(o.x-ax)<(b.w+o.w)/2+7&&Math.abs(o.y-ay)<(b.h+o.h)/2+7))return
      if(!d.next&&Math.hypot(ax-d.cx,ay-d.cy)<3)return
      d.next=place(d.graph,d.id,key,px,py)
    }else{
      const v=d.graph.links.find(l=>l.id===d.id)!.value
      const step=quantum(d.graph)||1/Math.pow(10,Math.floor(Math.log10(v))-2)
      const raw=v*(1+dx/160)
      const value=+(Math.max(1,Math.round(raw*step))/step).toPrecision(14)
      if(!Number.isFinite(value)||value<=0)return
      try{d.next=setAmount(d.graph,d.id,value)}catch{return}
    }
    editor.preview(d.next)
  }
  function finishEdit(e?:React.PointerEvent){
    drag.current=undefined
    const d=gesture.current
    if(!d||e&&e.pointerId!==d.pointer)return
    gesture.current=undefined
    draw(undefined);hover('')
    editor?.preview()
    if(!e||!editor)return
    if(d.kind==='connect'){
      const p=point(e)
      const target=boxes.find(b=>b.id!==d.id&&Math.abs(p.x-b.x)<=b.w/2+7&&Math.abs(p.y-b.y)<=b.h/2+7)
      editor.connect(d.id,target?.id)
    }else if(d.next&&d.next!==d.graph)editor.commit(d.next,{type:d.kind==='move'?'node':'edge',id:d.id})
  }
  React.useEffect(()=>{
    const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape'&&gesture.current)finishEdit()}
    window.addEventListener('keydown',cancel)
    return ()=>window.removeEventListener('keydown',cancel)
  })
  function begin(e:React.PointerEvent<SVGSVGElement>){
    if(e.button!==0||(e.target as Element).closest('[role=button]'))return
    drag.current={px:e.clientX,py:e.clientY,x:view.x,y:view.y}
    e.currentTarget.setPointerCapture(e.pointerId)
  }
  function pan(e:React.PointerEvent<SVGSVGElement>){
    if(gesture.current)return moveEdit(e,gesture.current)
    if(!drag.current)return
    const {px,py,x,y}=drag.current, ratio=Math.min(w/sx,h/sy)
    setView({...view,x:x-(e.clientX-px)/ratio,y:y-(e.clientY-py)/ratio})
  }
  const selected=highlight?g.links.filter(e=>highlight.includes(e.id)):related(g,selection)
  const selectedNodes=new Set(selected.flatMap(l=>[l.from,l.to]))
  const active=(id:string)=>selected.some(e=>e.id===id)
  const wired=(id:string)=>hot?hot===id||g.links.some(e=>e.id===id&&(e.from===hot||e.to===hot)):active(id)
  const node=(id:string)=>boxes.find(b=>b.id===id)!
  function interactions(s:Selection,label:string){
    return {role:'button',tabIndex:0,'aria-label':label,'aria-pressed':selection.id===s.id,style:{cursor:'pointer'},
      onClick:()=>pick(s),onDoubleClick:()=>onEdit(s),
      onPointerEnter:()=>hover(s.id),onPointerLeave:()=>hover(''),
      onKeyDown:(e:React.KeyboardEvent)=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();pick(s)}}}
  }
  function renderBox(b:Box){
    const t=totals(g,b.id)
    const delta=comparison?t.max-totals(comparison,b.id).max:0
    const badge=(delta>0?'+':'')+format(+delta.toPrecision(6)),bw=Math.min(b.w-8,20+7*badge.length)
    const name=labelOf(g,b.id),u=/^(eur|ron|gbp|usd)$/i.test(g.unit)?g.unit.toUpperCase():g.unit||'units'
    const note=g.input.mode==='cafe'?(b.id==='n1'?'€15,000 total':g.links.find(l=>l.from===b.id)?.note||'Sales unknown'):undefined
    const count=g.links.filter(e=>e.from===b.id||e.to===b.id).length
    const detail=note??(g.weighted?t.mismatch?short(t.incoming)+' in / '+short(t.outgoing)+' out':short(t.max)+' '+u:count+' link'+(count===1?'':'s'))
    const icon=g.input.example==='festival'?['Metro','Main stage','Indie tent','Taxi','Bike','Pizza','Home','Afterparty'][Number(b.id.slice(1))]||'dot':sampleIcon[g.input.example||'']||'dot'
    const focus=selection.id===b.id||b.id===hot||wire?.over===b.id
    const chosen=selectedNodes.has(b.id)
    const s:Selection={type:'node',id:b.id}
    const compact=b.w<160
    const left=compact?49:56
    return <g key={b.id} {...interactions(s,'Inspect '+name)} onPointerDown={e=>startEdit(e,b.id,'move')} style={{cursor:editor?'grab':'pointer'}} transform={'translate('+(b.x-b.w/2)+' '+(b.y-b.h/2)+')'}>
      <title>{name+' · '+detail+' · Double-click to rename'}</title>
      {focus&&<rect x="-4" y="-4" rx="17" width={b.w+8} height={b.h+8} fill={b.color} opacity=".13"/>}
      <rect className="card" width={b.w} height={b.h} rx="13" fill="#fff" filter="url(#shadow)" stroke={focus?b.color:chosen?b.color+'88':'#d9dce6'} strokeWidth={focus?2:1.15}/>
      {!network&&g.weighted&&(['from','to'] as const).map(f=>{
        const rail=g.links.filter(l=>l[f]===b.id).reduce((a,l)=>a+wires.find(w=>w.edge.id===l.id)!.width,0)
        if(narrow)return rail>0&&<rect key={f} y={f==='to'?-2:b.h-3} x={(b.w-rail)/2} rx="2.5" height="5" width={rail} fill={b.color}/>
        return rail>0&&<rect key={f} x={f==='to'?-2.5:b.w-3.5} y={(b.h-rail)/2} rx="3" width="6" height={rail} fill={b.color}/>
      })}
      {narrow?<g textAnchor="middle">
        <text x={b.w/2} y="25" fontSize="13.5" fontWeight="650" fill="#202138">{clip(name,13)}</text>
        <text x={b.w/2} y="43" fontSize="12" fontWeight="500" fill={t.mismatch?'#af560c':b.color}>{clip(detail,16)}</text>
      </g>:<>
      <g transform={'translate('+(compact?10:12)+' '+(b.h/2-17)+')'}>
        <rect width="34" height="34" rx="10" fill={b.tone}/>
        <g transform="translate(6.5 6.5) scale(.875)" color={b.color}><Glyph name={icon}/></g>
      </g>
      <text x={left} y={b.h/2-3} fontSize={name.length>11?12.5:compact?14:15} fontWeight="650" fill="#202138">{clip(name,Math.floor((b.w-left-9)/(name.length>11?6.6:7.6)))}</text>
      <text x={left} y={b.h/2+16} fontSize="12.5" fill={t.mismatch?'#af560c':'#65697e'}>{clip(detail,Math.floor((b.w-left-8)/6.5))}</text>
      </>}
      {editor&&<g data-handle="" className="joinDot" role="button" aria-label={'Connect from '+name} tabIndex={0} transform={narrow?'translate('+(b.w-16)+' '+b.h+')':'translate('+b.w+' 14)'}
        onPointerDown={e=>startEdit(e,b.id,'connect')} onClick={e=>e.stopPropagation()}
        onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();editor.connect(b.id)}}}>
        <title>Drag to another node or click to add a destination</title>
        <circle r="14" fill="transparent"/><circle r="9" stroke="#fff" strokeWidth="2" fill="#6040d5"/>
        <path d="M-3.5 0H3.5M0 -3.5V3.5" stroke="white" strokeWidth="1.7" strokeLinecap="round"/>
      </g>}
      {Math.abs(delta)>1e-9&&<g transform={'translate('+(b.w-bw-6)+' -10)'}>
        <rect width={bw} height="20" rx="8" fill={delta>0?'#d8f6ea':'#ffe6d9'} stroke={delta>0?'#a1dac5':'#fac5aa'}/>
        <text x={bw/2} y="14" fontSize="11.5" fontWeight="650" fill={delta>0?'#126952':'#9a3e18'} textAnchor="middle">{clip(badge,12)}</text>
      </g>}
    </g>
  }
  return <section className="canvas" aria-label="Diagram">
    <div className="canvasbar">
      <div className="switch" role="group" aria-label="View">
        <button aria-pressed={!network} disabled={cyclic} onClick={()=>setMode('flow')} title={cyclic?'Loops use Network view':'Show flow'}><I name="flow"/>Flow</button>
        <button aria-pressed={network} onClick={()=>setMode('network')}><I name="network"/>Network</button>
      </div>
      {editor?<div className="finishEdit">{editor.reset&&<button className="outline small" onClick={editor.reset}><I name="fit" size={14}/>Auto layout</button>}<button className="primary small" onClick={editor.done}><I name="check" size={15}/>Done</button></div>:<div className="editEntry"><span className="counts">{g.nodes.length} nodes <i/> {g.links.length} {g.links.length===1?'link':'links'}</span>
        {openEditor&&<button className="outline editData" onClick={openEditor}><I name="table" size={16}/>Edit data</button>}</div>}
    </div>
    <div className="stage" ref={board}>
      <svg ref={art} className="art" role="group" aria-label={g.input.title+' diagram'} viewBox={[(width-sx)/2+view.x,(height-sy)/2+view.y,sx,sy].join(' ')}
        onPointerDown={begin} onPointerMove={pan} onPointerUp={finishEdit} onPointerCancel={()=>finishEdit()} onLostPointerCapture={()=>finishEdit()}>
        <defs>
          <filter id="shadow" x="-30%" y="-50%" width="160%" height="210%"><feDropShadow dx="0" dy="3" stdDeviation="3" floodColor="#292445" floodOpacity=".07"/></filter>
          {wires.map(({edge:e,start,end})=><linearGradient key={e.id} id={idFor(e.id)} gradientUnits="userSpaceOnUse" x1={start[0]} y1={start[1]} x2={end[0]} y2={end[1]}>
            <stop stopColor={node(e.from).color}/><stop offset="1" stopColor={node(e.to).color}/>
          </linearGradient>)}
          {boxes.map(b=><marker key={b.id} id={'tip'+b.id} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0 10 5 0 10Z" fill={b.color}/></marker>)}
        </defs>
        {chart.heads.map(({title,x})=><text key={x} x={x} y="32" fill="#787d93" textAnchor="middle" fontSize="11" letterSpacing="1.7" fontWeight="600">{title.toUpperCase()}</text>)}
        {wires.slice().sort((a,b)=>+wired(a.edge.id)- +wired(b.edge.id)).map(({edge:e,d,width:sw})=>{
          const bold=wired(e.id), thin=network||!g.weighted, fill='url(#'+idFor(e.id)+')'
          return <g key={e.id} {...interactions({id:e.id,type:'edge'},labelOf(g,e.from)+' to '+labelOf(g,e.to))}>
            <title>{labelOf(g,e.from)+' → '+labelOf(g,e.to)+(g.weighted?' · '+format(e.value):'')}</title>
            <path d={d} stroke="transparent" strokeWidth={Math.max(20,sw)} fill="none"/>
            <path className="connection" d={d} stroke={e.value?fill:'#b7b7c8'} strokeDasharray={e.value?undefined:'3 5'} strokeWidth={sw} fill="none" strokeOpacity={bold?.85:thin?.58:.35}
              markerEnd={thin?'url(#tip'+e.to+')':undefined}/>
            {bold&&e.value>0&&<path className="current" d={d} stroke={thin?'white':'#fff'} strokeOpacity=".8" fill="none" strokeWidth={thin?1:1.6} strokeDasharray="4 7" pointerEvents="none"/>}
          </g>
        })}
        {wires.map(({x,y,edge:e})=>{
          const bold=wired(e.id)
          if(!g.weighted||(!bold&&network&&g.links.length>5))return null
          const txt=short(e.value),ww=txt.length*8+19
          return <g key={e.id} transform={'translate('+x+' '+y+')'} onPointerDown={ev=>startEdit(ev,e.id,'value')} onClick={()=>pick({id:e.id,type:'edge'})} onPointerEnter={()=>hover(e.id)} onPointerLeave={()=>hover('')}
            role="button" aria-hidden={!editor} aria-label={editor?'Adjust '+labelOf(g,e.from)+' to '+labelOf(g,e.to):undefined} style={{cursor:editor?'ew-resize':'pointer'}}>
            {editor&&<title>Drag left or right to adjust the amount</title>}
            <rect x={-ww/2} y="-12" width={ww} height="24" rx="12" fill={bold?node(e.from).color:'#fff'} stroke={bold?'#ffffff':node(e.from).color+'70'} strokeWidth="1.2"/>
            <text textAnchor="middle" y="4.3" fontSize="12.5" fontWeight="650" fill={bold?'white':'#303246'}>{txt}</text>
          </g>
        })}
        {boxes.map(renderBox)}
        {wire&&<path data-handle="" d={'M'+wire.x+' '+wire.y+' L'+wire.tx+' '+wire.ty} stroke={wire.over?'#1a9779':'#6544ed'} strokeWidth="3" strokeDasharray="5 5" fill="none" pointerEvents="none"/>}
      </svg>
    </div>
    <div className="bottomtools">
      <div className="legend">{cyclic?<><I name="network"/>Loop detected</>:network||!g.weighted?<><I name="arrow"/>Direction</>:<><svg width="26" height="16" viewBox="0 0 26 16"><path d="M1 6C13 6 13 1 25 1V15C13 15 13 10 1 10Z" fill="#9d8bed"/></svg>Width = {g.unit||'value'}</>}</div>
      <div className="tools">
        <button title="Zoom out" aria-label="Zoom out" onClick={()=>zoom(.8)}><I name="minus"/></button>
        <button title="Reset zoom" onClick={fit} className="zoom">{Math.round(view.k*100)}%</button>
        <button title="Zoom in" aria-label="Zoom in" onClick={()=>zoom(1.25)}><I name="plus"/></button>
        <span className="divide"/>
        <button title="Fit diagram" aria-label="Fit diagram" onClick={fit}><I name="fit"/></button>
      </div>
      <div className="tools end">
        <button title="Download SVG" aria-label="Download SVG" onClick={()=>exportSvg(art.current!,g.input.title,width,height)}><I name="export"/></button>
        <button title={expanded?'Show source':'Expand canvas'} aria-label={expanded?'Show source':'Expand canvas'} onClick={toggle}><I name={expanded?'shrink':'expand'}/></button>
      </div>
    </div>
  </section>
}
