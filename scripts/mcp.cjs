// Read-only Flowline MCP server. Only client-provided strings and numbers are evaluated.
// JSON-RPC is newline-delimited on stdin/stdout. Never write logs to stdout.
const readline=require('node:readline')
const {parse,totals,labelOf}=require('../.build/graph')
const {scan}=require('../.build/extract')
const {readProcess,check,anchored,locationOf,rules,isPair}=require('../.build/workflow')
const {ask}=require('../.build/analyst')
const {presets,validatePlan,odds,outcome,bands,readClause,quoteImpact}=require('../.build/model')

const text={type:'string',minLength:1,maxLength:4000}
const planFields=Object.fromEntries(Object.keys(presets).filter(k=>k!=='cases').map(key=>[key,{type:'integer',minimum:0,maximum:['smallCap','largeCap','demand','threshold'].includes(key)?10000:100000000}]))
const plan={type:'object',properties:{...planFields,cases:{type:'array',minItems:1,maxItems:12,items:{type:'object',properties:{demand:planFields.demand,weight:{type:'integer',minimum:0,maximum:100}},required:['demand','weight'],additionalProperties:false}}},additionalProperties:false}
const stepId={type:'integer',minimum:1,maximum:999999}
const tools=[
  ['check_workflow','Test numbered original and draft instructions, with explicit arrows and END. Rules are before, avoid, reach (supply a and b step numbers), exit, coverage or owner. Returns the first 500 steps of a witness route. Branches are possible, conditions are not evaluated.',{original:{...text,maxLength:300100},draft:{...text,maxLength:300100},kind:{...text,maxLength:12},a:stepId,b:stepId},['original','draft','kind']],
  ['ask_flowline','Ask an English or Romanian question about supplied flow rows and optional reference notes. Returns traceable figures, backup requirements and source rows. No changes are saved.',{raw:{...text,maxLength:100000},question:{...text,maxLength:480},document:{...text,maxLength:60000}},['raw','question']],
  ['summarize_flows','Summarize CSV, TSV, flat JSON or arrow paths. Returns the source record numbers for each link and any imbalances.',{raw:{...text,maxLength:100000}},['raw']],
  ['suggest_handoffs','Propose simple English handoffs with source sentences. Review all proposals, including skipped sentences.',{text},['text']],
  ['compare_venues','Compare ticket demand in two rooms. Supply overrides in integer euro cents and whole tickets. Defaults are fictional. Returns exact winning ranges, a point comparison and weighted outcomes.',{plan},[]],
  ['check_quote','Preview one paid-ticket threshold change. Provide a quote such as “A €300 charge applies at 200 or more paid tickets.” and optional plan overrides. No changes are saved.',{quote:text,plan},['quote']]
].map(([name,description,properties,required])=>({name,description,inputSchema:{type:'object',properties,required,additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,idempotentHint:true,openWorldHint:false}}))

function valid(schema,v){
  if(schema.type==='string')return typeof v==='string'&&v.length>=schema.minLength&&v.length<=schema.maxLength
  if(schema.type==='integer')return Number.isSafeInteger(v)&&v>=schema.minimum&&v<=schema.maximum
  if(schema.type==='array')return Array.isArray(v)&&v.length>=schema.minItems&&v.length<=schema.maxItems&&v.every(x=>valid(schema.items,x))
  return v!=null&&typeof v==='object'&&!Array.isArray(v)&&(schema.required||[]).every(k=>Object.hasOwn(v,k))&&
    Object.keys(v).every(k=>Object.hasOwn(schema.properties,k)&&valid(schema.properties[k],v[k]))
}
function run(tool,args){
  if(!valid(tool.inputSchema,args))throw Error('Arguments did not match the input schema.')
  if(tool.name==='check_workflow'){
    const {kind,a,b}=args
    if(!Object.hasOwn(rules,kind)||isPair(kind)&&(!a||!b||a===b))throw Error('Choose a supported check and two distinct endpoints for pair checks.')
    const original=readProcess(args.original),draft=readProcess(args.draft)
    const rule=anchored(original,{kind,a,b})
    function run(model){
      const o=check(model,rule)
      return {...o,issues:model.issues.slice(0,20),inferred:model.inferred,evidence:o.path.slice(0,500).map(id=>{
        const s=model.byId.get(id)
        return {id,source:locationOf(s),text:s.raw}
      })}
    }
    return {rule,original:run(original),draft:run(draft),applied:false}
  }
  if(tool.name==='suggest_handoffs')return {proposals:scan(args.text),requiresReview:true}
  if(tool.name==='ask_flowline'){
    const graph=parse({title:'Client input',raw:args.raw})
    const {intent,title,description,bars,edges,hits,backup,change}=ask(graph,args.question,args.document?[{name:'Supplied notes',pages:[args.document]}]:[])
    return {intent,title,description,bars,passages:hits,backupNeeded:backup,applied:false,assumptions:change?'Proportional splits, no rerouting, capacities unverified.':undefined,
      evidence:edges.map(e=>({from:labelOf(graph,e.from),to:labelOf(graph,e.to),sourceRows:e.rows}))}
  }
  if(tool.name==='summarize_flows'){
    const g=parse({title:'Client input',raw:args.raw})
    return {weighted:g.weighted,unit:g.unit,nodes:g.nodes.map(n=>({label:n.label,...totals(g,n.id)})),
      links:g.links.map(l=>({from:labelOf(g,l.from),to:labelOf(g,l.to),value:g.weighted?l.value:null,sourceRows:l.rows}))}
  }
  const p=validatePlan({...presets,...args.plan})
  if(tool.name==='check_quote'){
    const next=readClause(args.quote,p)
    return {unit:'EUR cents',plan:p,before:odds(p),after:odds(next),effects:quoteImpact(p,next),firstCharged:next.threshold,surcharge:next.surcharge,applied:false}
  }
  return {unit:'EUR cents',plan:p,point:outcome(p),weighted:odds(p),ranges:bands(p).map(r=>({...r,winner:r.winner===0?'tie':r.winner===1?'large':'small'}))}
}
let init=false,ready=false
function handle(req){
  const id=req?.id??null
  const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}})
  const ok=result=>({jsonrpc:'2.0',id,result})
  if(req?.jsonrpc!=='2.0'||typeof req.method!=='string')return error(-32600,'Invalid request')
  if(req.id===undefined){if(init&&req.method==='notifications/initialized')ready=true;return}
  if(req.method==='ping')return ok({})
  if(req.method==='initialize'){
    init=true
    const requested=req.params?.protocolVersion
    const protocolVersion=['2025-11-25','2025-06-18','2025-03-26'].includes(requested)?requested:'2025-11-25'
    return ok({protocolVersion,serverInfo:{name:'flowline-local',version:'0.7.0'},capabilities:{tools:{listChanged:false}}})
  }
  if(!ready)return error(-32002,'Initialize the client first')
  if(req.method==='tools/list')return ok({tools})
  if(req.method==='tools/call'){
    const tool=tools.find(t=>t.name===req.params?.name)
    if(!tool)return error(-32602,'Unknown tool')
    try{
      const data=run(tool,req.params.arguments??{})
      return ok({content:[{type:'text',text:JSON.stringify(data)}]})
    }catch(err){return ok({isError:true,content:[{type:'text',text:err.message}]})}
  }
  return error(-32601,'Method not found')
}
if(require.main===module){
  const lines=readline.createInterface({input:process.stdin,crlfDelay:Infinity})
  lines.on('line',line=>{
    try{
      const res=handle(JSON.parse(line))
      if(res)process.stdout.write(JSON.stringify(res)+'\n')
    }catch{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Parse error'}})+'\n')}
  })
}
