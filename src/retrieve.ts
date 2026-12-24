import {words} from './intent'
export type DocumentSource={name:string;pages:string[]}
export type Hit={file:string;page:number;sentence:number;text:string;score:number}
export const fieldGuide:DocumentSource={name:'Festival plan · example',pages:[
  'If heavy rain hits, Metro traffic could drop by 50%. The shuttle desk can arrange backup vehicles at the east gate. Do not promise spare capacity until dispatch confirms it.',
  'Doors open at 16:00 and the last performance ends at 23:00. The taxi pickup point moves to the west entrance after 22:30. Lost items go to the information desk.'
]}
export function checkDocs(docs:DocumentSource[]){
  if(!Array.isArray(docs)||docs.length>6||docs.some(d=>typeof d?.name!=='string'||!d.name.trim()||d.name.length>180||!Array.isArray(d.pages)||!d.pages.length||d.pages.length>80||!d.pages.every(t=>typeof t==='string')||!d.pages.join('').trim())||new Set(docs.map(d=>d.name)).size!==docs.length)throw Error('Use up to six uniquely named text documents of up to 80 pages each.')
  if(docs.reduce((n,d)=>n+d.pages.join('').length,0)>300000)throw Error('Use up to 300,000 characters in total across your documents.')
  return docs
}
const ignored=new Set(words('the an and or when where what why how which can who is are was will it i me in at would if be do to from by this our a say says my document file about pdf happen happens did find for does show notes tell of on may there could plan please according de cand este sa din in ce si la care ai pentru spune'))
function terms(text:string){
  return words(text).filter(w=>!ignored.has(w)).map(t=>{
    if(['rain','rainy','rains','raining','ploaie','ploua'].includes(t))return 'rain'
    if(['opening','open','enter','entry','admission','opens','deschid'].includes(t))return 'open'
    return t.length>4?t.replace(/s$/,''):t
  })
}
export function excerpts(docs:DocumentSource[]){
  return docs.flatMap(d=>d.pages.flatMap((p,i)=>p.split(/(?<=[.!?])\s+|\n+/u).flatMap(s=>s.match(/.{1,640}(?:\s+|$)|.{1,640}/gu)??[]).map((text,j)=>({file:d.name,page:i+1,sentence:j+1,text:text.trim(),score:0})).filter(c=>c.text)))
}
// BM25 over evidence sentences. Return verbatim spans and page numbers.
// Query terms are never evaluated as regular expressions.
export function retrieve(input:string,docs:DocumentSource[],limit=4):Hit[]{
  const query=[...new Set(terms(input))].slice(0,30)
  if(!query.length||!docs.length)return []
  const chunks=excerpts(docs).map(c=>({...c,tokens:terms(c.text)}))
  const N=chunks.length
  if(!N)return []
  const avg=chunks.reduce((n,c)=>n+c.tokens.length,0)/N||1
  const idf=query.map(q=>Math.log(1+(N-chunks.filter(c=>c.tokens.includes(q)).length+.5)/(chunks.filter(c=>c.tokens.includes(q)).length+.5)))
  const timeQuestion=/\b(time|when|hour|ora|cand)\b/i.test(input)
  return chunks.map(({tokens,...c})=>({...c,score:(timeQuestion&&/\b\d{1,2}[:.]\d{2}\b|\d\s*(am|pm)\b/i.test(c.text)?2:1)*(tokens.length<4&&!/[.!?\d]/.test(c.text)?.55:1)*query.reduce((n,t,i)=>{
    const f=tokens.filter(w=>w===t).length
    return n+idf[i]*f*2.2/(f+1.2*(.25+.75*tokens.length/avg))
  },0)})).filter(c=>c.score>0).sort((a,b)=>b.score-a.score).slice(0,limit)
}
