// A deliberately small neural intent classifier. The model decides which tool to
// propose. It cannot change a graph, generate amounts or execute code.
export const corpus={
  shock:[
    'what if item drops by pct','what happens if item falls pct','simulate a pct drop in item','how much do we lose without item','item goes down pct','what if we lose item','cut item by pct','what if item closes','what if item shuts down','what happens when item stops','simulate losing item','reduce item by pct','item collapses','impact of item losing pct','what if item disappears','take item offline','item drops pct','what happens downstream if item shrinks','what if item is cut in half','what if item traffic drops by pct','what if item fails','what happens if item is down','item is unavailable','remove item','item grows by pct','increase item by pct','item rises pct','item traffic up pct','model a pct increase in item','item gains pct','double item','halve item','ce se intampla daca item scade cu pct','item dispare','simuleaza o reducere de pct la item','item creste cu pct','daca pierdem item','item se inchide','reduce traffic at item'
  ],
  rank:[
    'which is the biggest route','rank the connections','top flows','largest link','show me the largest flows','what is the busiest connection','what dominates the diagram','which route carries the most','which links have the highest volume','biggest routes','compare the busiest routes','which path has most traffic','top connections by volume','rank flows by size','largest edge','highest volume','which connection is strongest','care este cea mai mare ruta','cele mai mari fluxuri','top rute','cea mai aglomerata legatura','rank routes','what are the main flows'
  ],
  incoming:[
    'where is item getting people','what is arriving at item','incoming links at item','incoming routes','show arrivals and sources for item','which connections feed item','who is providing the inputs','origin of arrivals for item',
    'how many people reach item','what reaches item in total','total going to item','how many people go to item','how many at item','how much arrives at item','how many people came to item','what is the total at item','which sources feed item',
    'where does item come from','what feeds item','who sends to item','what reaches item','what goes into item','break down incoming traffic at item','sources for item','who supplies item','where are arrivals from at item','what depends on what to reach item','what are the inputs to item','upstream from item','how much goes to item','how many arrive at item','what is coming in to item','where do visitors to item come from','what does item receive','how much does item get','who contributes to item','what flows into item','cine trimite la item','de unde vin la item','cine alimenteaza item','cat intra in item','surse pentru item','cati ajung la item'
  ],
  outgoing:[
    'where does item go','who receives from item','what does item supply','where do people from item end up next','destinations from item','downstream of item','what gets sent by item','where is item going','how much leaves item','how many leave item','what are the outputs of item','what flows out of item','which connections leave item','show outgoing traffic at item','who depends on item directly','what does item feed','what comes after item','how is item split','how much does item send','what comes next after item','unde se duce item','ce pleaca din item','unde ajung cei de la item','ce urmeaza dupa item','cat iese din item','destinatii din item'
  ],
  path:[
    'how are item and item connected','trace item to item','route from item to item','how do i get from item to item','is item linked to item','connect item with item','how can item reach item','show a path from item to item','trace the path between item and item','can item get to item','find a route between item and item','what links item to item','which path connects item and item','is there a way from item to item','how does item reach item','is there a direct link between item and item','show the shortest path','cum ajung de la item la item','traseu de la item la item','care este legatura dintre item si item','exista drum intre item si item'
  ],
  audit:[
    'do the numbers add up','does this balance','check for errors','find a mismatch','anything missing','find imbalances','which totals disagree','where are the leaks','anything unusual','check my data','do totals match','find gaps in the data','where do we lose people','audit the diagram','check the flow balance','show inconsistent values','which nodes are unbalanced','how reliable is this data','any problems','find anomalies','verify totals','are there loops','is there a cycle','verifica datele','avem diferente','sunt erori','se potrivesc totalurile','ce lipseste','care sunt problemele','exista dezechilibre'
  ],
  evidence:[
    'when do we enter','opening time','when do they open','what time can i arrive','what time does it start','what does the attached file explain','what should we do about rain','check the terms for a fee',
    'what does the plan say about item','search my notes','look up the agreement','what is the cancellation policy','show the document','what does the pdf say','where is the backup plan','which clause applies','what is the deadline','do the notes mention item','what are the terms','what is the rain plan','what time do doors open','find evidence for item','what is the fallback','what happens if it rains','how much is the fee','what did the supplier say','find the quote','what is the forecast in my file','what changed in the contract','what is the staffing rule','show source material','contingency for item','ce spune documentul','cauta in contract','ce scrie in plan','cand se deschid portile','care sunt conditiile','daca ploua'
  ],
  other:[
    'hello','what is your name','tell a joke','show something','how are you','why','thanks','unknown','hello there','tell me about it','what is this','what will happen','draw a picture','can you help','make me a coffee','play music','what is the weather','predict sales','how much will we earn','forecast the future','buy tickets','new question','what is my password','explain everything','how do you work','buna ziua','nu stiu','cine esti','ce faci','cine va castiga'
  ]
}
export type Intent=keyof typeof corpus
export function normalize(text:string){return text.normalize('NFD').replace(/\p{M}/gu,'').toLowerCase().replace(/[\u2019']/g,'')}
export const words=(s:string)=>normalize(s).match(/[\p{L}\d]+/gu)||[]
function features(text:string){
  const row=words(text.replace(/\d+(?:[.,]\d+)?\s*(?:%|percent\b|la suta\b)/gi,' pct ')).map(t=>t==='close'?'closes':t==='mismatched'?'mismatch':t)
  const out=row.filter(w=>!['a','an','the','is','are','i','my','this','me','please','item','in','on','what','do','does','how','it','for','you','la','de','ce','cu','se','din'].includes(w))
  return [...new Set([...out,...row.slice(1).map((w,i)=>row[i]+' '+w)])]
}
// Sparse token and phrase inputs, 24 tanh units, softmax output. Fixed seed
// makes test results reproducible. Training stays local to the running app.
export function trainIntent(){
  const names=Object.keys(corpus) as Intent[], vocab=new Map<string,number>()
  const rows=names.flatMap((name,y)=>corpus[name].map(t=>({y,x:features(t).map(f=>{
    if(!vocab.has(f))vocab.set(f,vocab.size)
    return vocab.get(f)!
  })})))
  let seed=37
  const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
  const H=24
  const weights=(n:number)=>Array.from({length:n},()=>Float64Array.from({length:H},()=>rand()*.16-.08))
  const w=weights(vocab.size),v=weights(names.length)
  function run(x:number[],y=-1,rate=0){
    const h=new Float64Array(H),scale=1/Math.sqrt(Math.max(1,x.length))
    for(const i of x)for(let k=0;k<H;k++)h[k]+=w[i][k]*scale
    for(let k=0;k<H;k++)h[k]=Math.tanh(h[k])
    const score=v.map(row=>Math.exp(row.reduce((n,a,k)=>n+a*h[k],0)))
    const z=score.reduce((a,b)=>a+b),p=score.map(n=>n/z)
    if(y>=0){
      const grad=new Float64Array(H)
      p.forEach((prob,j)=>{
        const error=prob-Number(y===j)
        for(let k=0;k<H;k++){grad[k]+=v[j][k]*error;v[j][k]-=rate*h[k]*error}
      })
      for(const i of x)for(let k=0;k<H;k++)w[i][k]-=rate*scale*(1-h[k]*h[k])*grad[k]
    }
    return p
  }
  for(let epoch=0;epoch<65;epoch++){
    for(let i=rows.length-1;i>0;i--){const j=Math.floor(rand()*(i+1));[rows[i],rows[j]]=[rows[j],rows[i]]}
    for(const {x,y} of rows)run(x,y,.19/(1+.012*epoch))
  }
  return (input:string)=>{
    const x=features(input).map(t=>vocab.get(t)).filter((i):i is number=>i!==undefined)
    const p=run(x),score=Math.max(...p)
    const intent:Intent=score<.45?'other':names[p.indexOf(score)]
    return {intent,score,examples:rows.length}
  }
}
let model:ReturnType<typeof trainIntent>|undefined
export function predict(text:string){
  if(!model)model=trainIntent()
  return model(text)
}
