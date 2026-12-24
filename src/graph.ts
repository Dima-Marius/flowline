import {scan} from './extract'
/** A node's ID is its identity. Changing a label must never break an edge. */
export type Placement = 'wide'|'stack'|'network'|'ring'
export type Vertex = { id: string; label: string; position?:Partial<Record<Placement,[number,number]>> }
export type Link = { id: string; from: string; to: string; value: number; rows: number[]; note?: string }
export type Row = { line: number; text: string; cells: string[] }
export type Mapping = { header: boolean; from: number; to: number; value: number }
export type Input = { title: string; raw: string; mode?: 'cafe'|'note'; approved?:number[]; mapping?: Mapping; example?: string }
export type Graph = {
  input: Input; nodes: Vertex[]; links: Link[]; rows: Row[]; unit: string; weighted: boolean
  kind: 'Notes' | 'Arrows' | 'CSV' | 'TSV' | 'JSON'
  fields: string[]; mapping?: Mapping; fixedHeader?: boolean
}
export type Selection = { type: 'node' | 'edge'; id: string }
type Entry = { from: string; to: string; value: number; sources: number[]; note?: string }

export const examples: Record<string, Input> = {
  festival: { title: 'Festival crowd', raw: [
    'From,To,People', 'Metro,Main stage,420', 'Metro,Indie tent,180',
    'Taxi,Main stage,220', 'Bike,Indie tent,180', 'Main stage,Pizza,240',
    'Main stage,Home,400', 'Indie tent,Home,220', 'Indie tent,Afterparty,140'
  ].join('\n') },
  creator: {title:'Creator income',raw:[
    'From,To,EUR','Sponsorships,Studio,2400','Memberships,Studio,900','Course sales,Studio,700',
    'Studio,Production,1400','Studio,Creator pay,2000','Studio,Reserve,600'
  ].join('\n')},
  cafe: { title: 'Café orders', mode: 'cafe', raw: "In May our café had €15,000 in sales before fees. We took orders in store, through Glovo and through Bolt Food. Glovo charged 30% on its orders. Bolt Food charged 25% on its orders." },
  album: { title: 'Making a song', raw: 'Lyrics → Demo → Studio → Master\nMelody → Demo\nMaster → Streaming\nMaster → Vinyl' },
  travel: { title: 'Weekend trips', raw: 'From,To,Trips\nBucharest,Vienna,48\nBucharest,Rome,65\nBucharest,Paris,36\nCluj,Vienna,40\nCluj,Paris,28\nIași,Rome,22' },
  video: { title: 'Video review', raw: 'Camera crew → Editor → Director\nDirector → Editor\nEditor → Sound engineer' }
}

const fail = (why: string): never => { throw new Error(why) }
const number = (s: string) => {
  const clean = s.trim()
  if (/^\+?\d{1,3}(,\d{3})+(\.\d+)?$/.test(clean)) return Number(clean.replace(/,/g,''))
  return /^\+?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(clean) ? Number(clean) : NaN
}
export const format = (n: number) => n.toLocaleString('en-US', {maximumSignificantDigits: 9})
export const short = (n: number) => n>=100000 ? n.toLocaleString('en-US',{notation:'compact',maximumFractionDigits:1}) : format(n)
export const labelOf = (g: Graph, id: string) => g.nodes.find(n=>n.id===id)!.label
export const connected = (g: Graph, id: string) => g.links.filter(e=>e.from===id||e.to===id)
export function totals(g: Graph, id: string) {
  const sum = (field:'from'|'to') => g.links.reduce((s,e)=>e[field]===id ? s+e.value : s,0)
  const incoming=sum('to'),outgoing=sum('from')
  return {incoming,outgoing, max:Math.max(incoming,outgoing), mismatch:g.weighted && !!incoming && !!outgoing &&
    Math.abs(incoming-outgoing)>1e-10*Math.max(incoming,outgoing)}
}

function assemble(data: Omit<Graph,'nodes'|'links'>, entries: Entry[]): Graph {
  const nodes: Vertex[]=[], links: Link[]=[], labels = new Map<string,string>()
  function idFor(label: string) {
    if (!label) fail('Both endpoints need a name.')
    const old = labels.get(label)
    if (old) return old
    const id = 'n'+nodes.length
    labels.set(label,id)
    nodes.push({id,label})
    return id
  }
  for(const entry of entries){
    const {value,sources,note}=entry
    const at = 'Row '+sources[0]
    if(!entry.from||!entry.to) fail(at+' is missing an endpoint.')
    if(!Number.isFinite(value)||value<=0) fail(at+' needs a positive value. Check the value column or select None.')
    const from=idFor(entry.from), to=idFor(entry.to)
    if(from===to) fail(at+' points to itself. Use two different names.')
    const old = links.find(e=>e.from===from&&e.to===to)
    if(old) {
      if(data.weighted) old.value+=value
      if(!old.rows.includes(sources[0])) old.rows.push(...sources)
    } else links.push({id:'e'+links.length,from,to,value,rows:sources,note})
    if(nodes.length>32||links.length>55) fail(at+' exceeds the limit of 32 nodes or 55 connections. Try a smaller sample.')
  }
  if(!links.length) fail('Add at least one connection.')
  const g = {...data,nodes,links}
  if(nodes.some(n=>!Number.isFinite(totals(g,n.id).max))) fail('The total is too large to display.')
  return g
}

/** Preserve original record text, including quoted commas, line numbers and embedded newlines. */
function table(text: string, separator: string) {
  const rows: Row[]=[]
  let quoted=false, value='', fields:string[]=[], start=0, line=1, first=1
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if (c==='"'&&(quoted||!value.trim())){
      if(quoted && text[i+1]==='"'){value+='"'; i++} else quoted=!quoted
    } else if(!quoted && (c===separator||c==='\n')){
      fields.push(value.trim()); value=''
      if(c==='\n'){
        if(fields.some(Boolean))rows.push({line:first,text:text.slice(start,i),cells:fields})
        fields=[]; start=i+1; first=line+1
      }
    } else value+=c
    if(c==='\n')line++
  }
  if(quoted)fail('Close the quotation mark on line '+first+'.')
  return rows
}

/** JSON.parse validates the document first. Keep each original top-level record for the inspector. */
function jsonRecords(text:string){
  const rows:string[]=[]
  let depth=0,quoted=false,start=0
  for(let i=0;i<text.length;i++){
    const c=text[i]
    if(quoted){
      if(c==='\\')i++
      else if(c==='"')quoted=false
      continue
    }
    if(c==='"')quoted=true
    if(c==='['||c==='{'){
      if(depth===1)start=i
      depth++
    }
    if(c===']'||c==='}'){
      depth--
      if(depth===1)rows.push(text.slice(start,i+1))
    }
  }
  return rows
}

export function parse(input: Input, inspect?:(fields:string[],map:Mapping,fixed:boolean)=>void): Graph {
  const text=input.raw.replace(/\r\n?/g,'\n').replace(/^\uFEFF/,'')
  if(!text.trim()) fail('Enter a connection, for example Metro → Stage.')
  if(text.length>100000) fail('Use up to 100,000 characters.')
  if(input.mode==='note'){
    const matches=scan(text)
    const rows=matches.map((m,i)=>({line:i+1,text:m.text,cells:[m.text]}))
    const edges:Entry[]=[]
    matches.forEach((m,i)=>{
      if(m.from&&m.to&&input.approved?.includes(i+1)) edges.push({from:m.from,to:m.to,value:1,sources:[i+1]})
    })
    return assemble({input,rows,kind:'Notes',fields:[],unit:'',weighted:false},edges)
  }
  if(input.mode==='cafe' && text===examples.cafe.raw){
    // This one example is a hand-labelled fixture. Never infer facts for edited prose.
    const rows=text.split(/(?<=\.)\s+/).map((text,i)=>({line:i+1,text,cells:[text]}))
    return assemble({input,rows,kind:'Notes',fields:[],unit:'',weighted:false},[
      {from:'In store',to:'Café',value:1,sources:[2]},
      {from:'Glovo',to:'Café',value:1,sources:[2,3],note:'30% fee'},
      {from:'Bolt Food',to:'Café',value:1,sources:[2,4],note:'25% fee'}
    ])
  }
  let rows:Row[]=[],fixedHeader=false,kind:Graph['kind']='CSV'
  const first=text.trimStart().split('\n')[0]
  if(first.startsWith('[')){
    kind='JSON'
    let items:any
    try {items=JSON.parse(text)}catch{return fail('Check the brackets and quotes in your JSON.')}
    if(!Array.isArray(items)||!items.length) return fail('Use a JSON array with at least one record.')
    const arrays=items.every(Array.isArray)
    if(!arrays&&!items.every(v=>v&&typeof v==='object'&&!Array.isArray(v))) fail('Use flat records or arrays of cells.')
    const keys=Object.keys(items[0]),records=jsonRecords(text)
    fixedHeader=!arrays
    if(fixedHeader)rows.push({line:0,text:'',cells:keys})
    items.forEach((v,i)=>{
      if(Object.values(v).some(k=>k!==null&&typeof k==='object')) fail('JSON record '+(i+1)+' contains nested fields. Use flat records.')
      if(!arrays && (Object.keys(v).length!==keys.length||keys.some(k=>!Object.prototype.hasOwnProperty.call(v,k))))fail('Use the same fields for each JSON record.')
      const cells = (arrays?v:keys.map(k=>v[k])).map((c:unknown)=>String(c??'').trim())
      rows.push({line:i+1,text:records[i],cells})
    })
  } else if(/->|→|=>/.test(first)) {
    const edges: Entry[]=[]
    let weighted:boolean|undefined
    text.split('\n').forEach((raw,i)=>{
      if(!raw.trim())return
      if(rows.length>=1500)fail('Use up to 1,500 rows.')
      const parts=raw.split(/->|→|=>/).map(x=>x.trim())
      const suffix=parts[parts.length-1].match(/^(.*?)\s*:\s*([+-]?[\d,.]+(?:e[+-]?\d+)?)$/i)
      if(suffix)parts[parts.length-1]=suffix[1].trim()
      if(parts.length<2||parts.some(s=>!s))fail('Finish line '+(i+1)+' using A → B.')
      if(weighted!==undefined&&weighted!==!!suffix)fail('Give every path a value or leave them all unweighted.')
      weighted=!!suffix
      rows.push({line:i+1,text:raw,cells:[raw]})
      for(let j=1;j<parts.length;j++)edges.push({from:parts[j-1],to:parts[j],value:suffix?number(suffix[2]):1,sources:[i+1]})
    })
    return assemble({input,kind:'Arrows',rows,fields:[],unit:weighted?'units':'',weighted:!!weighted},edges)
  } else {
    const sep=first.includes('\t')?'\t':first.includes(';')?';':','
    if(sep==='\t')kind='TSV'
    rows=table(text,sep)
  }
  if(!rows.length||rows[0].cells.length<2)fail('Use two columns or arrows like A → B. Choose Text to map ordinary writing.')
  const width=rows[0].cells.length
  if(width>50||rows.length>1501)fail('Use up to 50 columns and 1,500 rows.')
  const labels=rows[0].cells.map(s=>s.toLowerCase())
  const a=labels.findIndex(s=>/^(source|from|origin|parent|start|sender|name|category|label)$/.test(s))
  const b=labels.findIndex(s=>/^(to|target|destination|child|end|recipient)$/.test(s))
  const v=labels.findIndex(s=>/^(weight|value|amount|count|qty|people|trips|total|size|quantity)$/.test(s))
  const infer=(a>=0&&(b>=0||v>=0))||!!rows[1]&&labels.some((s,i)=>!Number.isFinite(number(s))&&Number.isFinite(number(rows[1].cells[i]??'')))
  const header=fixedHeader||(input.mapping?.header??infer)
  const fields=header?rows[0].cells:labels.map((_,i)=>'Column '+(i+1))
  const body=rows.slice(header?1:0)
  let from=header&&a>=0?a:0,to=header&&b>=0?b:from===1?0:1
  if(from===to)from=to===0?1:0
  let value=header&&v>=0?v:width===3&&from!==2&&to!==2&&body.some(r=>Number.isFinite(number(r.cells[2]??'')))?2:-1
  if(value===from||value===to)value=-1
  if(width===2&&body.every(r=>Number.isFinite(number(r.cells[1]??'')))&&!(header&&b!==-1)){from=-1;to=0;value=1}
  if(input.mapping)({from,to,value}=input.mapping)
  inspect?.(fields,{header,from,to,value},fixedHeader)
  if([from,to,value].some(j=>j>=width||j< -1)||to<0||from===to||value>=0&&(value===to||value===from)) fail('Choose different columns for each field.')
  if(!body.length||body.length>1500)fail('Include between 1 and 1,500 data rows.')
  const entries = body.map(({line,cells})=>{
    if(cells.length!==width)fail('Row '+line+' has '+cells.length+' columns. Expected '+width+'.')
    return {from:from<0?'Total':cells[from],to:cells[to],value:value<0?1:number(cells[value]),sources:[line]}
  })
  return assemble({input,kind,fields,mapping:{header,from,to,value},fixedHeader,rows:body,
    unit:value>=0&&header?fields[value].toLowerCase():'', weighted:value>=0},entries)
}

export function example(key: string) { return parse({...examples[key],example:key}) }
export function firstSelection(g:Graph):Selection { return {type:'edge',id:g.input.mode==='cafe'&&g.links.some(e=>e.id==='e1')?'e1':g.links[0].id} }
export function related(g:Graph,s:Selection) { return s.type==='node'?connected(g,s.id):g.links.filter(e=>e.id===s.id) }
export function selectRow(g:Graph,line:number,current:Selection):Selection {
  const edges=g.links.filter(e=>e.rows.includes(line))
  const i=edges.findIndex(e=>e.id===current.id)
  return edges.length?{type:'edge',id:edges[(i+1)%edges.length].id}:current
}
export function rename(g: Graph, id:string, name:string):Graph {
  const label=name.trim()
  if(!label)fail('Enter a name.')
  if(g.nodes.some(n=>n.label===label&&n.id!==id))fail('That name is already in use.')
  return {...g,nodes:g.nodes.map(n=>n.id===id?{...n,label}:n)}
}
export function changeLink(g: Graph, id:string, from:string,to:string,value:number):Graph {
  if(!g.nodes.some(n=>n.id===from)||!g.nodes.some(n=>n.id===to))fail('Choose existing endpoints.')
  if(from===to)fail('Choose two different endpoints.')
  if(!Number.isFinite(value)||value<=0)fail('Enter a positive value.')
  if(g.links.some(e=>e.id!==id&&e.from===from&&e.to===to))fail('Those endpoints are already connected.')
  const changed={...g,links:g.links.map(e=>e.id===id?{...e,from,to,value:g.weighted?value:1,note:from===e.from&&to===e.to?e.note:undefined}:e)}
  if(g.nodes.some(n=>!connected(changed,n.id).length))fail('This would leave a node disconnected. Rename the node or edit the input instead.')
  if(g.nodes.some(n=>!Number.isFinite(totals(changed,n.id).max)))fail('The total is too large to display.')
  return changed
}
export type Page = {graph:Graph; selection:Selection}
export type History = {past:Page[]; here:Page; future:Page[]}
export type Action = {type:'select';selection:Selection}|{type:'commit';page:Page}|{type:'undo'|'redo'}|{type:'restore';state:History}
export function start(graph:Graph): History {return {past:[],here:{graph,selection:firstSelection(graph)},future:[]}}
export function history(state:History, action:Action): History {
  if(action.type==='restore')return action.state
  const {past,here,future}=state
  if(action.type==='select')return {...state,here:{...here,selection:action.selection}}
  if(action.type==='commit')return {past:[...past.slice(-29),here],here:action.page,future:[]}
  if(action.type==='undo'&&past.length)return {past:past.slice(0,-1),here:past[past.length-1],future:[here,...future]}
  if(action.type==='redo'&&future.length)return {past:[...past,here],here:future[0],future:future.slice(1)}
  return state
}
