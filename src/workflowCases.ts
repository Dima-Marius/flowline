import {Review,Rule,Kind,anchored,readProcess} from './workflow'
import type {Graph} from './graph'
type Case=Review & {question:string,icon:string,repair?:string}
export const defaults:Rule[]=[{kind:'exit'},{kind:'coverage'},{kind:'owner'}]
function scenario(name:string,icon:string,question:string,base:string,from:string,to:string,kind:Kind,a?:number,b?:number,fix?:string):Case{
  const m=readProcess(base)
  const checks=[{kind,a,b},...defaults.filter(r=>r.kind!==kind)].map(r=>anchored(m,r))
  return {name,icon,question,base,draft:base.replace(from,to),checks,repair:fix?base.replace(from,fix):undefined}
}
export const cases:Case[]=[
  scenario('Short film release','video','Can a rush teaser go live without music clearance?',
`1. Producer | Submit cut -> 2
2. Editor | Choose release format -> 3
3. Producer | Clear music rights -> 4
4. Director | Review cut -> approved: 5; revise: 6
5. Social team | Publish film -> END
6. Editor | Recut film -> 3`,
  'format -> 3','format -> full film: 3; rush teaser: 5','before',3,5,'format -> full film: 3; rush teaser: 7\n7. Editor | Trim teaser -> 3'),
  scenario('Festival rain plan','music','Can a washed-out show still reach a refund?',
`1. Crew | Check forecast -> clear: 2; storm: 3
2. Stage lead | Open gates -> END
3. Producer | Find indoor stage -> available: 2; full: 4
4. Box office | Refund tickets -> END`,
  'full: 4','full: 5\n5. Producer | Issue voucher -> END','reach',3,4,'full: 5\n5. Guest | Choose compensation -> cash: 4; voucher: END'),
  scenario('Café delivery','cafe','Can a cancelled order still reach the courier?',
`1. Till | Receive order -> paid: 2; cancelled: 3
2. Barista | Pack order -> 4
3. Till | Cancel order -> 5
4. Courier | Dispatch order -> END
5. Till | Refund order -> END`,
  'order -> 5','order -> fee paid: 5; prepaid: 2','avoid',3,4,'order -> prepaid: 5; unpaid: END'),
  scenario('Podcast booking','music','Who handles a last-minute guest substitution?',
`1. Host | Invite guest -> yes: 2; unavailable: 3
2. Studio | Record episode -> END
3. Producer | Find substitute -> 1`,
  '3. Producer |','3.','owner',undefined,undefined,'3. Host |'),
  scenario('Lost baggage','travel','Can an unclaimed bag get stuck in a scan loop?',
`1. Desk | Log missing bag -> 2
2. Handler | Scan bag -> identified: 3; unknown: 4
3. Driver | Deliver to owner -> END
4. Desk | Search manifest -> found: 3; absent: 5
5. Depot | Escalate claim -> END`,
  'found: 3; absent: 5','retry: 6; absent: 6\n6. Handler | Rescan label -> 4','exit',undefined,undefined,'found: 3; absent: 6\n6. Handler | Rescan label -> readable: 4; unreadable: 5'),
  scenario('Merch returns','swap','Did the new exchange policy disconnect store credit?',
`1. Shop | Inspect return -> faulty: 2; size: 3
2. Till | Return payment -> END
3. Shop | Check stock -> available: 4; sold out: 5
4. Studio | Ship replacement -> END
5. Till | Issue store credit -> END`,
  'sold out: 5','sold out: 2','coverage',undefined,undefined,'sold out: 6\n6. Buyer | Choose refund type -> credit: 5; cash: 2'),
  scenario('Photo gallery','network','Does the revised handoff protect the full-resolution album?',
`1. Photographer | Send previews -> 2
2. Couple | Pick photos -> standard: 3; rush: 4
3. Studio | Confirm payment -> 4
4. Photographer | Unlock originals -> END`,
  'rush: 4','rush: 5\n5. Studio | Prioritize order -> 3','before',3,4),
  scenario('Night train','Metro','Can a rejected rebooking lead to a confirmed seat?',
`1. Passenger | Report cancellation -> 2
2. Operator | Offer another train -> accepted: 3; declined: 4
3. Operator | Issue seat -> END
4. Passenger | Reject rebooking -> 5
5. Operator | Refund fare -> END`,
  'rebooking -> 5','rebooking -> 6\n6. Desk | Handle voucher -> accepted: END; declined: 3','avoid',4,3,'rebooking -> 6\n6. Desk | Handle voucher -> accepted: END; declined: 5'),
  scenario('Course enrollment','learn','Can scholarship students still reach the first lesson?',
`1. Student | Register -> paying: 2; scholarship: 3
2. Shop | Collect tuition -> 4
3. Tutor | Check eligibility -> confirmed: 4; declined: END
4. Tutor | Open lesson -> END`,
  'confirmed: 4; declined: END','confirmed: 5; declined: END\n5. Tutor | Assign mentor -> 4','reach',3,4),
  scenario('App rollout','split','Does the emergency update bypass the staging test?',
`1. Developer | Submit build -> 2
2. Maintainer | Review changes -> accepted: 3; rejected: 1
3. CI | Run staging test -> passed: 4; failed: 1
4. Ops | Deploy update -> 5
5. Ops | Check health -> stable: END; degraded: 6
6. Ops | Roll back -> 1`,
  'build -> 2','build -> normal: 2; emergency: 4','before',3,4,'build -> normal: 2; emergency: 3')
]
export const copyReview=({name,base,draft,checks,clips}:Review):Review=>({name,base,draft,checks,...(clips?.length?{clips}:{})})
export function diagramText(g:Graph){
  const n=(id:string)=>g.nodes.findIndex(v=>v.id===id)+1
  const lines=g.nodes.map((v,i)=>{
    const exits=g.links.filter(e=>e.from===v.id).map((e,j)=>'route '+(j+1)+': '+n(e.to))
    return (i+1)+'. '+v.label.replace(/[\n\r|→]|->/g,' ')+' -> '+(exits.join('; ')||'END')
  })
  const start=g.nodes.findIndex(v=>!g.links.some(e=>e.to===v.id))
  if(start>0)lines.unshift(...lines.splice(start,1))
  return lines.join('\n')
}
