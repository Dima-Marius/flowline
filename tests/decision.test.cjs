const test=require('node:test')
const assert=require('node:assert/strict')
const {presets:p,validatePlan,odds,outcome,bands,readClause,venueFlows,clause}=require('../.build/model')
const {scan}=require('../.build/extract')
const {accept,move,saveProject,openProject,refresh,replay}=require('../.build/project')
const {parse,example,start,history,totals}=require('../.build/graph')
const q='A €300 charge applies at 200 or more paid tickets.'
const studio={plan:p,paused:false,log:[],watch:q}
const rule={name:'Late taxis',from:'Taxi',to:'Main stage',unit:'people',offset:'Metro',delta:30}
test('Named scenarios follow routes on reordered files and leave the baseline intact',()=>{
  const g=example('festival'),first=replay(g,rule)
  assert.equal(first.value,250)
  assert.equal(g.links[2].value,220)
  assert.throws(()=>replay(first.graph,rule),/already has edits/)
  const second=refresh(first.graph,'From,To,People\nTaxi,Main stage,250\nMetro,Main stage,390').next
  const out=replay(second,rule)
  assert.equal(out.id,'e0')
  assert.deepEqual(out.graph.links.map(e=>e.value),[280,360])
  assert.deepEqual(second.links.map(e=>e.value),[250,390])
  assert.throws(()=>replay(second,{...rule,unit:'eur'}),/units/)
  assert.throws(()=>replay(second,{...rule,offset:'Car'}),/Missing/)
  assert.throws(()=>replay(second,{...rule,delta:390}),/empty/)
})
test('Project reload validates and recovers saved rules',()=>{
  const save=r=>saveProject({state:start(example('festival')),studio:{...studio,scenarios:r}})
  assert.deepEqual(openProject(save([rule])).studio.scenarios,[rule])
  assert.throws(()=>openProject(save([rule,rule])))
  assert.throws(()=>openProject(save([{...rule,delta:'30'}])))
})
test('Generated charge text parses for fees up to a million euros',()=>{
  for(const surcharge of [0,20,30000,112499,100000000]){
    const alt={...p,surcharge}
    assert.deepEqual(readClause(clause(alt),p),alt)
  }
})
test('Both reversal points, capacities and all integer decisions agree with the venue contract',()=>{
  const runs=bands(p)
  assert.deepEqual(runs.filter(r=>r.winner===1).map(r=>[r.start,r.end]),[[191,200],[206,250]])
  assert.deepEqual(runs.filter(r=>!r.winner).map(r=>r.start),[190,205])
  for(let d=0;d<=300;d++){
    const r=outcome(p,d)
    assert.equal(r.a,Math.min(d,150)*2000-220000)
    assert.equal(r.b,Math.min(d,250)*2000-300000-(d>200?30000:0))
  }
  assert.equal(outcome(p,201).b-outcome(p,200).b,-28000)
})
test('Weighted case math and revised quote are exact',()=>{
  const base=odds(p),alt=odds(readClause(q,p))
  assert.deepEqual([base.a,base.b,base.win,base.lossB],[78000,83200,60,10])
  assert.equal(alt.b,74200);assert.equal(alt.delta,-3800)
  assert.equal(alt.win,30)
})
test('Reject unallocated weight, invalid capacity, fractional cents and too many tickets',()=>{
  for(const changed of [{cases:[{demand:50,weight:55}]},{price:20.1},{demand:10001},{smallCap:300},{threshold:0},{surcharge:-2}])assert.throws(()=>validatePlan({...p,...changed}))
})
test('Quote parser preserves exclusive thresholds and blocks unknown fee bases',()=>{
  const text='A single €300 staffing charge applies when paid ticket sales exceed 200 for this show.'
  assert.deepEqual(readClause(text,p),p)
  for(const s of ['A €300 fee applies over 200.','A €300 fee applies at 200 or more drinks.',q+' Unless it rains.'])assert.throws(()=>readClause(s,p))
})
test('No changes on duplicate approvals or stale reviews',()=>{
  const reviewed=accept(studio,q,p,'today')
  assert.equal(reviewed.log.length,1)
  assert.strictEqual(accept(reviewed,q,p,'tomorrow'),reviewed)
  assert.throws(()=>accept({...studio,paused:true},q,p,'today'))
  assert.throws(()=>accept(studio,q,{...p},'today'))
})
test('Local note classifier with explicit opt-in preserves quotes and skips negations',()=>{
  const raw='Mara sends the mix to Dan. Dan sends it to Ioana. She emailed it to Luca. Ada may send the brief to John. Ana never sent it to Dan.'
  const hits=scan(raw)
  assert.deepEqual(hits.filter(v=>v.from).map(m=>[m.from,m.to]),[['Mara','Dan'],['Dan','Ioana']])
  const g=parse({title:'Notes',mode:'note',raw,approved:[2,3]})
  assert.equal(g.links.length,1);assert.deepEqual(g.links[0].rows,[2])
  assert.equal(g.rows[1].text,'Dan sends it to Ioana.')
})
test('Offsets hold destination totals constant and can never make a route negative',()=>{
  const g=example('festival'),draft=move(g,'e2',250,'e0')
  assert.equal(totals(draft,'n1').incoming,640)
  assert.equal(draft.links[0].value,390)
  assert.equal(g.links[0].value,420)
  assert.throws(()=>move(g,'e2',700,'e0'))
  assert.throws(()=>move(g,'e2',250,'e1'))
})
test('Refresh rejects schema drift, ignores repeats and catches changed values',()=>{
  const g=example('festival')
  assert.equal(refresh(g,g.input.raw).same,true)
  assert.equal(refresh(g,g.input.raw.replace('220','250')).diffs[0].after,250)
  assert.throws(()=>refresh(g,g.input.raw.replace('People','EUR')))
})
test('A portable project reopens with previous and current graph, evidence and approvals',()=>{
  const g=example('festival')
  const state=history(start(g),{type:'commit',page:{graph:move(g,'e2',250,'e0'),selection:{type:'edge',id:'e2'}}})
  const data=saveProject({state,studio:accept(studio,q,p,'today')})
  const restored=openProject(data)
  assert.equal(restored.state.here.graph.links[2].value,250)
  assert.equal(restored.state.here.graph.rows[2].text,'Taxi,Main stage,220')
  assert.equal(history(restored.state,{type:'undo'}).here.graph.links[2].value,220)
  assert.equal(restored.studio.log.length,1)
  const corrupt=JSON.parse(data)
  corrupt.here.edges[0][0]='n99'
  assert.throws(()=>openProject(JSON.stringify(corrupt)))
})
test('Cash flow balances for a surplus, shortfall and empty venue',()=>{
  for(const demand of [0,140,200,201,250]){
    const g=parse({title:'Flow',raw:venueFlows({...p,demand})})
    assert.equal(totals(g,g.nodes.find(n=>n.label==='Large room').id).mismatch,false)
  }
})
test('MCP negotiates stdio, lists six tools, calls each and rejects invalid input',()=>{
  const {spawnSync}=require('node:child_process')
  const req=(id,method,params={})=>({jsonrpc:'2.0',id,method,params})
  const call=(i,name,args)=>req(i,'tools/call',{name,arguments:args})
  const packets=[req(1,'initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'flowline-test',version:'1'}}),req(undefined,'notifications/initialized'),
    req(2,'tools/list'),call(3,'compare_venues',{plan:{demand:201}}),call(4,'check_quote',{quote:q}),call(5,'summarize_flows',{raw:'A,B,4\nA,B,3'}),
    call(6,'suggest_handoffs',{text:'Mara sends the mix to Dan.'}),call(7,'compare_venues',{plan:{invalid:1}}),
    call(8,'ask_flowline',{raw:example('festival').input.raw,question:'What if Metro loses 50%?'}),
    call(9,'check_workflow',{original:'1. Sign -> 2\n2. Ship -> END',draft:'3. Choose -> regular: 1; express: 2\n1. Sign -> 2\n2. Ship -> END',kind:'before',a:1,b:2})]
  const proc=spawnSync(process.execPath,['scripts/mcp.cjs'],{input:packets.map(v=>JSON.stringify(v)).join('\n')+'\n',encoding:'utf8'})
  assert.equal(proc.status,0,proc.stderr)
  const a=proc.stdout.trim().split('\n').map(l=>JSON.parse(l).result)
  assert.equal(a.length,9)
  assert.equal(a[0].protocolVersion,'2025-11-25')
  assert.equal(a[1].tools.length,6)
  const unpack=i=>JSON.parse(a[i].content[0].text)
  assert.equal(unpack(2).point.delta,-8000)
  assert.equal(unpack(3).after.delta,-3800)
  assert.deepEqual(unpack(3).effects,[{demand:200,weight:30,change:-30000,contribution:-9000}])
  assert.equal(unpack(4).links[0].value,7)
  assert.equal(unpack(5).proposals[0].to,'Dan')
  assert.ok(a[6].isError)
  assert.equal(unpack(7).title,'1,000 → 700 people')
  assert.equal(unpack(7).backupNeeded.length,2)
  assert.equal(unpack(8).original.state,'Pass')
  assert.deepEqual(unpack(8).draft.path,[3,2])
})
