const test=require('node:test')
const assert=require('node:assert/strict')
const {parse,examples,example,rename,changeLink,selectRow,related,history,start,totals}=require('../.build/graph')
const {rank,layout}=require('../.build/layout')
const data=raw=>parse({title:'Test',raw})
test('sample counts match the original three examples',()=>{
  for(const [key,nodes,edges] of [['festival',8,8],['album',7,6],['travel',6,6]]){
    const g=example(key)
    assert.equal(g.nodes.length,nodes)
    assert.equal(g.links.length,edges)
  }
})
test('arrows encode direction and order without inventing sales',()=>{
  const g=data('In store -> Café\nGlovo -> Café\nBolt Food -> Café')
  assert.equal(g.weighted,false)
  assert.equal(g.nodes.length,4)
  assert.equal(g.links.length,3)
  assert.equal(new Set(g.links.map(e=>e.to)).size,1)
  assert.deepEqual(g.links.map(e=>e.rows),[[1],[2],[3]])
})
test('duplicate values aggregate but retain both source records',()=>{
  const g=data('A,B,7\nA,B,13')
  assert.equal(g.links.length,1)
  assert.equal(g.links[0].value,20)
  assert.deepEqual(g.links[0].rows,[1,2])
  assert.equal(selectRow(g,2,{id:'n0',type:'node'}).id,'e0')
})
test('blank lines, quoted commas, escaped quotes and multiline cells preserve line numbers',()=>{
  const g=data('From,To,People\r\n"West, side","Tea ""house""","1,250"\r\n\r\n"First\nfloor",B,4\nC,B,9')
  assert.equal(g.nodes[1].label,'Tea "house"')
  assert.deepEqual(g.rows.map(r=>r.line),[2,4,6])
  assert.equal(g.links[0].value,1250)
  assert.equal(g.rows[0].text,'"West, side","Tea ""house""","1,250"')
})
test('TSV, semicolons, record arrays, row arrays, and category/value tables',()=>{
  for(const raw of ['source\ttarget\tcount\nA\tB\t17','From;To;People\nA;B;17','[{"from":"A","to":"B","value":17}]','[["A","B",17]]','B,17']){
    const g=data(raw);assert.equal(g.links[0].value,17);assert.equal(g.nodes[1].label,'B')
  }
})
test('JSON evidence preserves original characters and spacing',()=>{
  const row='{ "from": "A,]}", "to": "B", "value": 2.50 }'
  assert.equal(data('['+row+']').rows[0].text,row)
})
test('column overrides and header choice are explicit',()=>{
  const g=parse({title:'X',raw:'Units,Place,Person\n4,Library,Alice',mapping:{header:true,from:2,to:1,value:0}})
  assert.equal(g.nodes[0].label,'Alice')
  assert.equal(g.unit,'units')
  assert.equal(g.links[0].value,4)
  assert.throws(()=>parse({...g.input,mapping:{header:true,from:1,to:1,value:2}}),/different/)
})
test('cycles are drawn as a network and paths trace to a single line',()=>{
  const g=data('Draft -> Review -> Draft')
  assert.equal(rank(g).cyclic,true);assert.equal(layout(g,'flow').network,true)
  const s=selectRow(g,1,{id:'e0',type:'edge'})
  assert.equal(s.id,'e1')
  assert.equal(selectRow(g,1,s).id,'e0')
})
test('an unbalanced stage stays unbalanced',()=>{
  const g=data('A -> B: 21\nB -> C: 7')
  assert.deepEqual(totals(g,'n1'),{incoming:21,outgoing:7,max:21,mismatch:true})
  assert.equal(g.nodes.length,3)
})
test('labels may change but stable IDs, four incident links and source text survive',()=>{
  const g=example('festival'),next=rename(g,'n1','Arena')
  assert.equal(related(next,{type:'node',id:'n1'}).length,4)
  assert.equal(next.nodes[1].label,'Arena');assert.equal(g.nodes[1].label,'Main stage')
  assert.strictEqual(g.links,next.links);assert.strictEqual(g.rows,next.rows)
  assert.throws(()=>rename(g,'n1','Metro'),/already/)
})
test('document edits allow undo, redo and branching',()=>{
  const g=example('festival')
  const s=history(start(g),{type:'select',selection:{type:'edge',id:'e2'}})
  const updated=changeLink(g,'e2','n3','n1',250)
  const committed=history(s,{type:'commit',page:{...s.here,graph:updated}})
  assert.equal(totals(updated,'n1').incoming,670)
  assert.equal(updated.rows[2].text,'Taxi,Main stage,220')
  const undone=history(committed,{type:'undo'})
  assert.strictEqual(undone.here.graph,g)
  assert.equal(undone.here.selection.id,'e2')
  assert.strictEqual(history(undone,{type:'redo'}).here.graph,updated)
  assert.equal(history(undone,{type:'commit',page:s.here}).future.length,0)
})
test('a change in direction preserves the original evidence',()=>{
  const g=data('First → Final')
  const changed=changeLink(g,'e0','n1','n0',1)
  assert.equal(changed.links[0].from,'n1')
  assert.equal(changed.rows[0].text,'First → Final')
  assert.throws(()=>changeLink(g,'e0','n0','n0',1))
  assert.throws(()=>changeLink(g,'e0','n0','n3',1))
})
test('the labelled café fixture does not parse arbitrary text as verified facts',()=>{
  const g=example('cafe')
  assert.equal(g.weighted,false)
  assert.equal(g.links[1].note,'30% fee')
  assert.deepEqual(g.links[1].rows,[2,3])
  assert.equal(g.rows[2].text,'Glovo charged 30% on its orders.')
  assert.throws(()=>parse({...g.input,raw:'A new ambiguous sentence.'}),/columns/)
})
test('malformed, incomplete and oversized input is rejected',()=>{
  for(const raw of ['','not a path','A →','A -> B: -3','A -> B: 3\nB -> C','A,B,1\nC','A,A,5','A,B,0','"unfinished,B,9','[{"a":"x","b":{"nested":"x"}}]','x'.repeat(100001),Array.from({length:33},(_,i)=>'n'+i).join(' → ')]){
    assert.throws(()=>data(raw),undefined,raw.slice(0,40))
  }
})
test('every sample has finite paths at desktop and mobile sizes',()=>{
  for(const name of Object.keys(examples))for(const w of [390,1000])for(const mode of ['flow','network']){
    const g=example(name),c=layout(g,mode,w,470)
    assert.equal(c.wires.length,g.links.length)
    for(const wire of c.wires)assert.doesNotMatch(wire.d,/NaN|Infinity/)
    for(const node of c.boxes)assert.ok(node.x>=node.w/2&&node.x<=c.width-node.w/2)
  }
})
