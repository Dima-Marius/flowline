const test=require('node:test')
const assert=require('node:assert/strict')
const {ask,impact,entities,readRate,quantum}=require('../.build/analyst')
const {predict}=require('../.build/intent')
const {example,parse,totals,start}=require('../.build/graph')
const {saveProject,openProject}=require('../.build/project')
const {presets}=require('../.build/model')
const {retrieve,fieldGuide,checkDocs}=require('../.build/retrieve')
const {generate,available}=require('../scripts/ollama.cjs')
const g=example('festival'),q='What if Metro traffic drops by 50%?'
const raw=raw=>parse({title:'Test',raw})
test('Masked names support overlapping labels, punctuation, and Romanian text',()=>{
  const a=raw('From,To,People\nA+B,City,120\nCity Center,A+B,120')
  assert.deepEqual(entities(a,'Trace City Center to A+B').ids,['n2','n0'])
  assert.equal(ask(g,'Ce se întâmplă dacă Metro scade cu 50%?').title,'1,000 → 700 people')
  assert.equal(predict('hello').intent,'other')
})
test('Shock simulation preserves direct splits, downstream totals and the original source',()=>{
  const a=ask(g,q)
  assert.equal(a.title,'1,000 → 700 people')
  assert.deepEqual(a.projected.links.map(e=>e.value),[210,90,220,180,161,269,165,105])
  assert.deepEqual(g.links.map(e=>e.value),[420,180,220,180,240,400,220,140])
  assert.equal(a.edges.length,8)
  for(const n of a.projected.nodes)assert.ok(!totals(a.projected,n.id).mismatch)
  assert.equal(a.bars.reduce((s,b)=>s+b.size,0),300)
})
test('All 201 integer changes conserve counts at each split, including zero and backup',()=>{
  for(let percent=-100;percent<=100;percent++)for(const backup of [true,false]){
    const {projected:p}=impact(g,{id:'n0',percent,backup})
    for(const n of p.nodes)assert.equal(totals(p,n.id).mismatch,false)
    const received=p.nodes.map(n=>totals(p,n.id)).filter(t=>t.outgoing===0).reduce((s,t)=>s+t.incoming,0)
    assert.equal(received,backup&&percent<0?1000:1000+6*percent)
  }
})
test('Partial capacity leaves a visible residual and cannot exceed demand',()=>{
  const c={id:'n0',percent:-50,backup:true,limits:{e2:80,e3:100}}
  const a=ask(g,q,[],c)
  assert.equal(a.title,'1,000 → 870 people')
  assert.deepEqual(a.backup.map(b=>[b.extra,b.needed]),[[80,210],[90,90]])
  assert.match(a.description,/gap of 130 people/)
  assert.throws(()=>impact(g,{...c,limits:{e2:-1}}))
  const solo=raw('From,To,People\nShop,Customer,8')
  assert.equal(impact(solo,c).projected.links[0].value,4)
})
test('No invented traffic in disconnected graphs, cycles, unweighted data or divergent totals',()=>{
  for(const s of ['A -> B','A -> B: 5\nB -> A: 5','A -> B: 5\nB -> C: 7'])assert.throws(()=>impact(raw(s),{id:'n0',percent:-50}))
  const split=raw('From,To,People\nIn,Out,9\nOther,Home,5')
  assert.deepEqual(impact(split,{id:'n0',percent:-50}).projected.links.map(e=>e.value),[5,5])
  assert.throws(()=>impact(split,{id:'n1',percent:-50}))
})
test('Small cash flows balance to the cent while arbitrary volumes keep fractions',()=>{
  const currency=raw('From,To,EUR\nA,B,0.07\nB,C,0.03\nB,D,0.04')
  assert.equal(quantum(currency),100)
  assert.deepEqual(impact(currency,{id:'n0',percent:-50}).projected.links.map(e=>e.value),[.04,.02,.02])
  const s=raw('From,To,Litres\nA,B,3')
  assert.equal(impact(s,{id:'n0',percent:-50}).projected.links[0].value,1.5)
})
test('Multiple, absent or ambiguous rates require clarification',()=>{
  for(const s of ['down 20% or 30%','drop to 30%','might not drop 20%','rises -50%','up and down 30%','25%','reduce by 201%'])assert.equal(readRate(s),undefined)
  assert.equal(readRate('reduce by 12,5%'),-12.5)
  assert.equal(ask(g,'What if Metro closes?').title,'1,000 → 400 people')
  assert.equal(ask(g,'What if Metro drops by 10% or 20%?').need,'rate')
  assert.equal(ask(g,'What if Missing airport drops 15%?').need,'node')
})
test('Routing exposes row-level evidence and only directed paths',()=>{
  const a=ask(g,'What feeds Main stage?')
  assert.equal(a.title,'640 people')
  assert.deepEqual(a.edges.flatMap(l=>l.rows),[2,4])
  assert.equal(ask(g,'Where does Metro go?').bars.length,2)
  assert.equal(ask(g,'Which route is busiest?').title,'420 people')
  assert.equal(ask(g,'Trace Metro to Pizza').edges.length,2)
  assert.equal(ask(g,'Trace Pizza to Metro').edges.length,0)
  assert.equal(ask(example('video'),'Do the numbers add up?').description.includes('cycle'),true)
})
test('BM25 cites original pages, resists absent matches, and preserves private project documents',()=>{
  const h=retrieve('What time do doors open?',[fieldGuide])[0]
  assert.equal(h.page,2);assert.equal(h.sentence,1)
  assert.ok(fieldGuide.pages[h.page-1].includes(h.text))
  assert.equal(retrieve('baggage refund',[fieldGuide]).length,0)
  const d=ask(g,'What does the rain plan say?',[fieldGuide])
  assert.match(d.description,/50%/);assert.equal(d.projected,undefined)
  const s=saveProject({state:start(g),studio:{plan:presets,log:[],paused:false,watch:'',docs:[fieldGuide]}})
  assert.deepEqual(openProject(s).studio.docs,[fieldGuide])
  assert.throws(()=>checkDocs([fieldGuide,fieldGuide]))
  assert.throws(()=>checkDocs([{name:'large',pages:['S'.repeat(300001)]}]))
})
test('Optional generation limits inputs and checks model, citations and numbers against supplied passages',async()=>{
  const args={model:'small',question:'When do doors open?',passages:['Doors open at 16:00.','Shuttle leaves at 20:00.']}
  function mock(answer,references){
    return async (url,opt)=>{
      assert.ok(url.startsWith('http://127.0.0.1:11434/api/'))
      if(url.endsWith('/tags'))return {ok:true,json:async()=>({models:['small','large-cloud'].map(name=>({name,size:2000000,details:{format:'gguf'}}))})}
      const request=JSON.parse(opt.body)
      assert.equal(request.model,'small');assert.equal(request.stream,false)
      return {ok:true,json:async()=>({message:{content:JSON.stringify({answer,references})}})}
    }
  }
  assert.deepEqual(await available(mock()),['small'])
  assert.equal((await generate(args,mock('Doors open at 16:00.',[1]))).answer,'Doors open at 16:00.')
  await assert.rejects(generate(args,mock('Doors open at 20:00.',[1])))
  await assert.rejects(generate(args,mock('Unsupported.',[3])))
  await assert.rejects(generate({...args,model:'large-cloud'},mock()))
})
