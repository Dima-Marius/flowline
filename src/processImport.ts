import {readDocument} from './documents'
import {readProcess} from './workflow'
import type {DocumentSource} from './retrieve'

export function fromPages(pages:DocumentSource['pages']){
  return pages.map(p=>p.trim()?p:'[No readable text on this page]').join('\n--- page ---\n')
}
// Deliberately narrow import. No execution, DOM insertion, scripts or external fetches.
export function fromBpmn(text:string){
  if(/<!DOCTYPE|<!ENTITY/i.test(text))throw Error('Use BPMN without a DTD or entity declarations.')
  const ns='http://www.omg.org/spec/BPMN/20100524/MODEL'
  const doc=new DOMParser().parseFromString(text,'application/xml')
  const all=(tag:string)=>Array.from(doc.getElementsByTagNameNS(ns,tag))
  const [process]=all('process')
  if(doc.querySelector('parsererror')||!process||all('process').length!==1||all('messageFlow').length)
    throw Error('Choose a valid BPMN 2.0 file with one process and no message flows.')
  const attr=(e:Element,k:string)=>e.getAttribute(k)?.trim()??''
  const key=(e:Element)=>attr(e,'id')
  const supported=['startEvent','endEvent','exclusiveGateway','userTask','task','manualTask','businessRuleTask','serviceTask','scriptTask','sendTask','receiveTask']
  const nodes:Element[]=[],flows:Element[]=[]
  for(const child of Array.from(process.children)){
    const type=child.localName
    if(child.namespaceURI!==ns)throw Error('Unsupported process extension. Review the process as numbered text.')
    if(supported.includes(type))nodes.push(child)
    else if(type==='sequenceFlow')flows.push(child)
    else if(!['documentation','laneSet','extensionElements','textAnnotation','association'].includes(type))throw Error('Unsupported BPMN element “'+type+'”. Use a sequential process with exclusive decisions.')
  }
  if(all('startEvent').length!==1||!all('endEvent').length||nodes.length>500||!nodes.length)throw Error('Use one start event, at least one end and up to 500 steps.')
  if(Array.from(process.getElementsByTagNameNS(ns,'*')).some(e=>/EventDefinition$/.test(e.localName)||/LoopCharacteristics$/.test(e.localName)))
    throw Error('Event definitions and multi-instance tasks need manual review. Use explicit steps and routes.')
  nodes.sort((a,b)=>Number(b.localName==='startEvent')-Number(a.localName==='startEvent'))
  const ids=new Map(nodes.map((n,i)=>[key(n),i+1]))
  if(ids.has('')||ids.size!==nodes.length||flows.some(f=>!ids.has(attr(f,'sourceRef'))||!ids.has(attr(f,'targetRef'))))
    throw Error('Missing or duplicate BPMN IDs, or a broken sequence flow.')
  const roles=new Map<string,string>()
  for(const lane of all('lane'))for(const ref of Array.from(lane.children))if(ref.localName==='flowNodeRef')roles.set(ref.textContent?.trim()??'',attr(lane,'name'))
  const clean=(s:string)=>s.replace(/[\n\r|→:;]|->/g,' ').replace(/\s+/g,' ').trim()
  const output=nodes.map(n=>{
    const id=key(n),role=clean(roles.get(id)??''),type=n.localName
    const outgoing=flows.filter(f=>attr(f,'sourceRef')===id)
    if((type==='endEvent')!==!outgoing.length||outgoing.length>1&&type!=='exclusiveGateway')
      throw Error('Check “'+id+'”. Only exclusive gateways may split and only end events may stop.')
    const edges=outgoing.map((f,i)=>{
      const label=clean(attr(f,'name'))||(attr(n,'default')&&attr(n,'default')===key(f)?'default':'route '+(i+1))
      return (outgoing.length>1||attr(f,'name')?label+': ':'')+ids.get(attr(f,'targetRef'))
    }).join('; ')
    return ids.get(id)+'. '+(role?role+' | ':'')+(clean(attr(n,'name'))||type+' '+clean(id))+' -> '+(edges||'END')
  }).join('\n')
  const model=readProcess(output)
  if(model.issues.length)throw Error(model.issues[0])
  return output
}
export async function workflowFile(file:File){
  if(file.size>8000000)throw Error('Use a file under 8 MB.')
  if(/\.(xml|bpmn)$/i.test(file.name))return fromBpmn(await file.text())
  return fromPages((await readDocument(file)).pages)
}
