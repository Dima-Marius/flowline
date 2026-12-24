import * as React from 'react'
import {I} from './icons'
import {Modal} from './dialogs'
import {Graph,parse} from './graph'
import {Studio,download} from './project'
import {Plan,presets,bands,validatePlan,odds,outcome,euro,signed,venueFlows,clause} from './model'

export type StudioProps={studio:Studio;set:(s:Studio)=>void;load:(g:Graph)=>void;watch:()=>void}
const fields:[keyof Omit<Plan,'cases'|'demand'>,string,boolean][]=[
  ['price','Ticket price',true],['processing','Processing per ticket',true],['variable','Other cost per sale',true],
  ['smallCap','Small capacity',false],['smallCost','Small room cost',true],
  ['largeCap','Large capacity',false],['largeCost','Large room cost',true],['surcharge','One-time charge',true],['threshold','First ticket charged',false]]
function Settings({p,apply,close}:{p:Plan;apply:(v:Plan)=>void;close:()=>void}){
  const [err,error]=React.useState('')
  return <Modal title="Venue assumptions" close={close}><form onSubmit={ev=>{
    ev.preventDefault()
    const f=new FormData(ev.currentTarget),next={...p}
    for(const [k,,money] of fields)next[k]=Math.round(Number(f.get(k))*(money?100:1))
    try{apply(validatePlan(next))}catch(e){error((e as Error).message)}
  }}>
    <p className="sub">Both rooms use the same price and costs per paid ticket. The one-time charge applies only to the large room.</p>
    <div className="settingFields">{fields.map(([k,label,money])=><label key={k}>{label}{money?' (€)':''}
      <input type="number" step={money?'.01':'1'} min={money?0:1} max={money?1000000:10000} required name={k} defaultValue={p[k]/(money?100:1)}/>
    </label>)}</div>
    {err&&<p role="alert">{err}</p>}<div className="actions"><button type="button" onClick={close}>Cancel</button><button type="submit" className="primary">Update plan</button></div>
  </form></Modal>
}
function Cases({p,apply,close}:{p:Plan;apply:(v:Plan)=>void;close:()=>void}){
  const [rows,set]=React.useState(p.cases),[err,error]=React.useState('')
  const sum=rows.reduce((v,r)=>v+r.weight,0)
  return <Modal title="Edit demand probabilities" close={close}>
    <p className="sub">Use whole tickets and percentages. Each row represents a possible outcome. The sample weights are illustrative.</p>
    <form onSubmit={ev=>{ev.preventDefault();try{apply(validatePlan({...p,cases:rows}))}catch(e){error((e as Error).message)}}}>
      {rows.map((r,i)=><div className="fields" key={i}>{(['demand','weight'] as const).map(k=><label key={k}>{k==='demand'?'Ticket demand':'Weight (%)'}
        <input required type="number" min="0" max={k==='weight'?100:10000} step="1" value={Number.isNaN(r[k])?'':r[k]} onChange={ev=>set(rows.map((s,j)=>i===j?{...s,[k]:ev.target.valueAsNumber}:s))}/></label>)}
        <button type="button" aria-label={'Remove case '+(i+1)} disabled={rows.length===1} onClick={()=>set(rows.filter((_,j)=>i!==j))}><I name="close"/></button>
      </div>)}
      <div className="between"><button type="button" className="outline small" disabled={rows.length===12} onClick={()=>set([...rows,{demand:p.demand,weight:0}])}>+ Add outcome</button><b>Total {Number.isFinite(sum)?sum:0}%</b></div>
      {err&&<p role="alert">{err}</p>}
      <div className="actions"><button type="button" onClick={close}>Cancel</button><button className="primary" type="submit" disabled={sum!==100}>Update probabilities</button></div>
    </form>
  </Modal>
}

function Curve({p,choose}:{p:Plan;choose:(q:number)=>void}){
  const [full,show]=React.useState(false)
  const [over,set]=React.useState<number|null>(null)
  const cap=Math.max(p.largeCap,p.demand,1)
  const mid=Math.min(p.threshold,cap)
  const lo=full?0:Math.max(0,Math.min(mid-31,p.demand-10)),hi=full?cap:Math.min(cap,Math.max(mid+24,p.demand+10))
  const n=hi-lo
  const samples=Array.from({length:Math.min(n,125)+1},(_,i)=>lo+Math.round(i*n/Math.min(n,125)))
  const values=samples.map(q=>outcome(p,q))
  const lim=Math.max(...values.map(r=>Math.abs(r.delta)),Math.abs(outcome(p,p.demand).delta),100)
  const x=(q:number)=>62+(q-lo)*592/n
  const y=(v:number)=>119-v/lim*75
  const q=over===null||over>hi||over<lo?p.demand:over
  const cur=outcome(p,q)
  const point=(ev:React.PointerEvent<SVGSVGElement>)=>{
    const rect=ev.currentTarget.getBoundingClientRect()
    return Math.max(lo,Math.min(hi,lo+Math.round(((ev.clientX-rect.left)*690/rect.width-62)*n/592)))
  }
  const compact=(v:number)=>v>=1000000?'€'+(v/100000).toFixed(0)+'k':euro(Math.round(v))
  return <div className="curve">
    <div className="between"><h3>Large room advantage</h3><button className="small outline" onClick={()=>show(!full)}>{full?'Focus on fee':'Full range'}</button></div>
    <svg viewBox="0 0 690 230" role="img" aria-label="Large room surplus minus small room surplus. Select a bar to set demand." onPointerMove={ev=>set(point(ev))} onPointerLeave={()=>set(null)}
      onClick={ev=>choose(point(ev as unknown as React.PointerEvent<SVGSVGElement>))}>
      {[-1,0,1].map(a=><g key={a}><path d={'M53 '+y(lim*a)+' H664'} stroke={a?'#e1e2ee':'#999bb4'} strokeDasharray={a?'4 4':''}/>
        <text x="48" y={y(lim*a)+4} fontSize={lim>=1000000?10:12} textAnchor="end" fill="#6b6d84">{a<0?'-':''}{compact(Math.abs(a*lim))}</text></g>)}
      {values.map(r=><rect key={r.q} x={x(r.q)-Math.min(14,230/(samples.length-1))} width={Math.min(28,460/(samples.length-1))}
        y={Math.min(119,y(r.delta))} height={Math.max(2,Math.abs(y(r.delta)-119))} rx="1.6" fill={r.delta>0?'#29aa96':r.delta<0?'#eea364':'#898ba4'}/>)}
      {samples.filter((_,i)=>i%Math.max(1,Math.ceil(n/Math.min(9,n)*Math.min(n,125)/n))===0).map(v=><text key={v} x={x(v)} y="218" textAnchor="middle" fill="#656981" fontSize="13">{v}</text>)}
      <path d={'M'+x(q)+' 26 V201'} stroke="#6846e5" strokeWidth="1.5" strokeDasharray="4 3"/>
      <circle cx={x(q)} cy={y(cur.delta)} r="5" stroke="white" strokeWidth="2" fill="#6241d7"/>
      <rect x={Math.max(4,Math.min(540,x(q)-72))} y="1" width="146" height="26" fill="#252444" rx="8"/>
      <text x={Math.max(77,Math.min(613,x(q)+1))} y="18" fontSize="12" fontWeight="600" textAnchor="middle" fill="white">{q} · {signed(cur.delta)}</text>
    </svg>
    <div className="keys"><span><i/>Small wins</span><span>{n>125?'Sampled demand':'Ticket demand'}</span><span>Large wins<i/></span></div>
  </div>
}
function Risk({p,edit}:{p:Plan;edit:()=>void}){
  const r=odds(p)
  return <div className="panel risk">
    <div className="between"><h3>Demand outcomes</h3><button className="small outline" onClick={edit}><I name="edit" size={14}/> Edit cases</button></div>
    <p className="sub">Your probability weights drive this result. The sample weights are fictional.</p>
    <div className="probability"><div style={{width:r.win+'%'}}/><div style={{width:r.tie+'%'}}/></div>
    <div className="between"><b>Large wins {r.win}%</b><span>Tie {r.tie}%</span><b>Small wins {100-r.win-r.tie}%</b></div>
    <table><thead><tr><th>Demand</th><th>Weight</th><th>Small</th><th>Large</th><th>Difference</th></tr></thead>
      <tbody>{r.rows.map((v,i)=><tr key={i}><td>{v.q}</td><td>{v.weight}%</td><td>{euro(v.a)}</td><td>{euro(v.b)}</td><td className={v.delta<0?'neg':'pos'}>{signed(v.delta)}</td></tr>)}</tbody>
      <tfoot><tr><td>Expected</td><td>100%</td><td>{euro(r.a)}</td><td>{euro(r.b)}</td><td>{signed(r.delta)}</td></tr></tfoot></table>
    <div className="notice">Chance of losing money <b>Small {r.lossA}% · Large {r.lossB}%</b></div>
  </div>
}
export function Planner({studio,set,watch,load}:StudioProps){
  const p=studio.plan
  const [modal,open]=React.useState(''),[risk,change]=React.useState(false)
  const close=()=>open('')
  const apply=(plan:Plan)=>{set({...studio,plan});close()}
  const choose=(q:number)=>apply({...p,demand:Math.max(0,Math.min(10000,q))})
  const result=outcome(p),weighted=odds(p),data=risk?weighted:result
  const winner=data.delta===0?'Both rooms tie':(data.delta>0?'Large':'Small')+' room leads'
  const ranges=React.useMemo(()=>bands(p).filter(v=>v.winner===1),[p])
  const text=ranges.map(v=>v.start===v.end?String(v.start):v.start+'–'+v.end).join(' and ')
  const assumptions=clause(p)
  const raw=venueFlows(p)
  return <div className="labspace">
    <div className="labgrid">
      <div className="labintro">
        <div><div className="kicker"><I name="music" size={15}/>Concert planning</div><h1>Which room should we book?</h1></div>
        <div className="switch"><button aria-pressed={!risk} onClick={()=>change(false)}>What if?</button><button aria-pressed={risk} onClick={()=>change(true)}>Probability</button></div>
      </div>
      <section className="results">
        <div className="stats">
          <div><span>Small room{risk?' · mean':''}</span><strong>{euro(data.a)}</strong><small>{risk?weighted.lossA+'% loss risk':result.soldA+' / '+p.smallCap+' sold'}</small></div>
          <div><span>Large room{risk?' · mean':''}</span><strong>{euro(data.b)}</strong><small>{risk?weighted.lossB+'% loss risk':result.soldB+' / '+p.largeCap+' sold'}</small></div>
          <div className="leading"><span>{winner}</span><strong>{euro(Math.abs(data.delta))}</strong><small>{risk?'Expected advantage':'At '+p.demand+' tickets'}</small></div>
        </div>
        {risk?<Risk p={p} edit={()=>open('cases')}/>:<div className="panel"><Curve p={p} choose={choose}/>
          <div className="demand">
            <label htmlFor="demand">Ticket demand</label><div className="stepnum"><button onClick={()=>choose(p.demand-1)} aria-label="One less ticket"><I name="minus"/></button>
            <input id="demand" type="number" value={p.demand} min="0" max="10000" onFocus={ev=>ev.target.select()} onChange={ev=>choose(Math.round(Number(ev.target.value)))}/>
            <button onClick={()=>choose(p.demand+1)} aria-label="One more ticket"><I name="plus"/></button></div>
          </div>
          <input type="range" min="0" max={Math.max(p.largeCap,p.demand)} aria-label="Adjust demand" value={p.demand} onChange={ev=>choose(+ev.target.value)}/>
          <p className="finding">{text?<><b>The large room wins at {text} tickets.</b> Beyond capacity, surplus stays flat.</>:<b>The larger room never leads with these terms.</b>}</p>
        </div>}
        <div className="panel explain"><div className="between"><h3>{risk?'Why the average moves':'Follow the money'}</h3>
        <button className="small" onClick={()=>download('Demand,Small EUR,Large EUR,Large minus small EUR\n'+Array.from({length:Math.max(p.largeCap,p.demand)+1},(_,q)=>{const a=outcome(p,q);return [q,a.a/100,a.b/100,a.delta/100].join(',')}).join('\n'),'Flowline-comparison.csv','text/csv')}><I name="export" size={15}/>CSV</button></div>
        {risk?<p>Multiply each surplus by its weight and add the results. The chance of winning counts the weights where a room earns more, regardless of how much more.</p>:
          <><p><b>{result.soldB} tickets × {euro(result.margin)}</b> contribution, less {euro(p.largeCost)} room cost and {euro(result.charge)} staffing = <b>{euro(result.b)}</b> large room surplus.</p>
          <button className="linkButton" disabled={!raw.includes('\n')} onClick={()=>load(parse({title:'Large room · '+p.demand+' demand',raw}))}>View cash flow in Diagram <I name="arrow" size={15}/></button></>}
        </div>
      </section>
      <aside className="options">
        <div className="panel"><div className="between"><h3>Assumptions</h3><button className="small outline" onClick={()=>open('settings')}><I name="edit" size={14}/>Edit</button></div>
        <div className="kicker">Per paid ticket</div>
        <dl>{[['Ticket price',p.price],['Processing',p.processing],['Other costs',p.variable],['Contribution',result.margin]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{euro(Number(v))}</dd></div>)}</dl>
        <div className="kicker">Venue terms</div>
        <dl><div><dt>Small · {p.smallCap} seats</dt><dd>{euro(p.smallCost)}</dd></div><div><dt>Large · {p.largeCap} seats</dt><dd>{euro(p.largeCost)}</dd></div></dl>
        <div className="notice clause"><strong>Large room staffing</strong><p>{assumptions}</p><button className="linkButton" onClick={watch}>Review a new quote <I name="arrow" size={15}/></button></div>
        </div>
        <div className="panel compact"><h3>Try the threshold</h3><p className="sub">{p.threshold>p.largeCap?'The staffing fee is unreachable at this capacity.':'Try both sides of the staffing rule. Demand is identical for both rooms.'}</p>
          {p.threshold<=p.largeCap&&<div className="chips">{[p.threshold-1,p.threshold].map(q=><button key={q} className="outline" aria-pressed={p.demand===q&&!risk} onClick={()=>{choose(q);change(false)}}>{q} tickets</button>)}</div>}
          <button className="linkButton muted" onClick={()=>open('reset')}>Restore example terms</button></div>
        <p className="sub">Fictional example. Surplus excludes taxes, refunds and unlisted costs. Edit the assumptions for your event.</p>
      </aside>
    </div>
    {modal==='settings'&&<Settings p={p} apply={apply} close={close}/>}
    {modal==='cases'&&<Cases p={p} apply={apply} close={close}/>}
    {modal==='reset'&&<Modal title="Restore example terms?" close={close}><p>This replaces your room settings and probabilities. Your diagram and review log will stay.</p><div className="actions"><button onClick={close}>Cancel</button><button className="primary" onClick={()=>apply(presets)}>Restore example</button></div></Modal>}
  </div>
}
