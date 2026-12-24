// Stored money is integer cents. Compare every feasible ticket count, including both sides of each discontinuity.
export type Outcome={demand:number;weight:number}
export type Plan={demand:number;price:number;processing:number;variable:number;smallCap:number;largeCap:number;smallCost:number;largeCost:number;threshold:number;surcharge:number;cases:Outcome[]}
export const presets:Plan={demand:201,price:2500,processing:100,variable:400,smallCap:150,largeCap:250,smallCost:220000,largeCost:300000,threshold:201,surcharge:30000,cases:[140,180,200,201,225].map((demand,i)=>({demand,weight:[10,20,30,10,30][i]}))}
export const euro=(v:number)=>new Intl.NumberFormat('en-IE',{style:'currency',currency:'EUR',minimumFractionDigits:v%100?2:0,maximumFractionDigits:2}).format(v/100)
export const signed=(v:number)=>(v>0?'+':'')+euro(v)
export function validatePlan(p:Plan){
  if(!p||typeof p!=='object')throw Error('Missing plan.')
  for(const key of Object.keys(presets) as (keyof Plan)[]){
    if(key==='cases')continue
    const cap=['smallCap','largeCap','demand','threshold'].includes(key)
    const n=p[key]
    if(!Number.isSafeInteger(n)||n<0||n>(cap?10000:100000000))throw Error('Use whole counts up to 10,000 and amounts from €0 to €1,000,000.')
  }
  if(p.smallCap<1||p.largeCap<=p.smallCap)throw Error('Large capacity must exceed small capacity. Both must be positive.')
  if(p.threshold<1)throw Error('The charge must begin at ticket 1 or later.')
  if(!Array.isArray(p.cases)||p.cases.length<1||p.cases.length>12||p.cases.some(c=>!c||!Number.isInteger(c.demand)||c.demand<0||c.demand>10000||!Number.isInteger(c.weight)||c.weight<0||c.weight>100))throw Error('Each outcome needs a whole ticket count and a whole percent from 0 to 100.')
  if(p.cases.reduce((v,c)=>v+c.weight,0)!==100)throw Error('The probability weights must add up to 100%.')
  return p
}
export function outcome(p:Plan,q=p.demand){
  const soldA=Math.min(q,p.smallCap),soldB=Math.min(q,p.largeCap)
  const margin=p.price-p.processing-p.variable
  const charge=soldB>=p.threshold?p.surcharge:0
  const a=margin*soldA-p.smallCost,b=margin*soldB-p.largeCost-charge
  return {q,a,b,delta:b-a,soldA,soldB,margin,charge}
}
export function odds(p:Plan){
  const rows=p.cases.map(c=>({...outcome(p,c.demand),weight:c.weight}))
  const sum=(f:(s:typeof rows[number])=>number)=>rows.reduce((v,r)=>v+r.weight*f(r),0)
  const round=(n:number)=>Math.sign(n)*Math.round(Math.abs(n)/100)
  const a=round(sum(r=>r.a)),b=round(sum(r=>r.b))
  return {rows,a,b,delta:b-a,win:sum(r=>+(r.delta>0)),tie:sum(r=>+(r.delta===0)),lossA:sum(r=>+(r.a<0)),lossB:sum(r=>+(r.b<0))}
}
export function bands(p:Plan){
  const runs:{start:number;end:number;winner:number}[]=[]
  for(let q=0;q<=p.largeCap;q++){
    const winner=Math.sign(outcome(p,q).delta)
    const last=runs.at(-1)
    if(last&&last.winner===winner)last.end=q
    else runs.push({start:q,end:q,winner})
  }
  return runs
}
export function quoteImpact(p:Plan,quote:Pick<Plan,'threshold'|'surcharge'>){
  const updated={...p,threshold:quote.threshold,surcharge:quote.surcharge}
  return p.cases.map(({demand,weight})=>{
    const change=outcome(updated,demand).b-outcome(p,demand).b
    return {demand,weight,change,contribution:change*weight/100}
  }).filter(x=>x.change!==0&&x.weight>0)
}
export function clause(p:Plan){
  return 'A one-time €'+(p.surcharge/100).toFixed(2).replace(/\.00$/,'')+' charge applies at '+p.threshold+' or more paid tickets.'
}
export function readClause(raw:string,p:Plan):Plan{
  const term=raw.trim().match(/^(?:A |The )?(?:single |one-time )?€([0-9]+(?:\.[0-9]{1,2})?) (?:staffing )?(?:fee|charge) (?:applies )?(?:at |when |for )?(?:(?:paid ticket sales |sales )?(exceed|above|over|at least|reach) (\d+)(?: paid tickets)?|(\d+) (?:or more|or above) paid tickets)(?: for this show)?\.?$/i)
  if(!term||!(/paid ticket sales|paid tickets/i.test(raw)))throw Error('Could not confirm one paid-ticket threshold. Try “A €300 charge applies at 200 or more paid tickets.” Ambiguous or multiple conditions need manual review.')
  const threshold=term[4]?Number(term[4]):Number(term[3])+(/exceed|above|over/i.test(term[2])?1:0)
  return validatePlan({...p,threshold,surcharge:Math.round(Number(term[1])*100)})
}
export function venueFlows(p:Plan){
  const r=outcome(p),incomes=[['Ticket sales','Large room',r.soldB*p.price],['Shortfall','Large room',Math.max(0,-r.b)]]
  const costs=[['Large room','Processing',r.soldB*p.processing],['Large room','Variable costs',r.soldB*p.variable],['Large room','Room cost',p.largeCost],['Large room','Staffing',r.charge],['Large room','Surplus',Math.max(0,r.b)]]
  return ['From,To,EUR',...[...incomes,...costs].filter(r=>Number(r[2])>0).map(([a,b,n])=>[a,b,(Number(n)/100).toFixed(2)].join(','))].join('\n')
}
