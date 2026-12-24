import * as React from 'react'
import {Graph, Selection, labelOf, changeLink, rename, parse, Mapping} from './graph'
import {I} from './icons'
import {TextPlan,probablyText,analyzeText,validTextPlan} from './textPlan'
import {readDocument} from './documents'

type Close = {close:()=>void}
export function Modal({title,children,close}:Close & {title:string;children:React.ReactNode}){
  const ref=React.useRef<HTMLDialogElement>(null)
  React.useEffect(()=>{
    const dialog=ref.current!
    dialog.showModal()
    dialog.querySelector<HTMLElement>('[data-focus]')?.focus()
    return ()=>dialog.close()
  },[])
  return <dialog ref={ref} aria-label={title} onCancel={close} onClick={e=>{if(e.target===ref.current)close()}}>
    <div className="dialogBody"><div className="modalTitle"><h2>{title}</h2><button onClick={close} aria-label="Close"><I name="close"/></button></div>{children}</div>
  </dialog>
}

export function Edit({g,selection,save,close}:Close & {g:Graph;selection:Selection;save:(g:Graph)=>void}){
  const edge=g.links.find(e=>e.id===selection.id)
  const [name,setName]=React.useState(!edge?labelOf(g,selection.id):'')
  const [from,setFrom]=React.useState(edge?.from||''),[to,setTo]=React.useState(edge?.to||'')
  const [value,setValue]=React.useState(String(edge?.value??1)),[error,setError]=React.useState('')
  const choices=g.nodes.map(n=><option key={n.id} value={n.id}>{n.label}</option>)
  const unused=edge?g.nodes.filter(n=>n.id!==from&&n.id!==to&&!g.links.some(l=>l.id!==edge.id&&(l.from===n.id||l.to===n.id))):[]
  const changed=edge?edge.from!==from||edge.to!==to||edge.value!==Number(value):labelOf(g,selection.id)!==name.trim()
  return <Modal title={edge?'Edit connection':'Rename node'} close={close}>
    <form onSubmit={ev=>{
      ev.preventDefault()
      try{save(edge?changeLink({...g,nodes:g.nodes.filter(n=>!unused.includes(n))},edge.id,from,to,Number(value)):rename(g,selection.id,name))}
      catch(err){setError((err as Error).message)}
    }}>
      {edge?<><div className="fields">
        <label>From<select value={from} onChange={ev=>setFrom(ev.target.value)}>{choices}</select></label>
        <button type="button" className="swap" title="Swap direction" aria-label="Swap direction" onClick={()=>{setFrom(to);setTo(from)}}><I name="swap"/></button>
        <label>To<select value={to} onChange={ev=>setTo(ev.target.value)}>{choices}</select></label>
      </div>
      {g.weighted&&<label>Value {g.unit&&'('+g.unit+')'}<input data-focus type="number" step="any" value={value} onChange={ev=>setValue(ev.target.value)} required/></label>}</>
      :<label>Node name<input data-focus required value={name} onChange={ev=>setName(ev.target.value)} onFocus={e=>e.target.select()}/></label>}
      <p className="sub">Your change applies to the diagram. The original source stays available for comparison.</p>
      {unused.length>0&&<p className="warn">This removes disconnected nodes from the diagram ({unused.map(n=>n.label).join(', ')}). Undo restores them.</p>}
      {error&&<p role="alert">{error}</p>}
      <div className="actions"><button type="button" onClick={close}>Cancel</button><button type="submit" className="primary" disabled={!changed}>Apply change</button></div>
    </form>
  </Modal>
}

export function Import({base,save,close,viewText,previous}:Close & {base?:Graph;save:(g:Graph)=>void;viewText:(p:TextPlan)=>void;previous?:TextPlan}){
  const [raw,setRaw]=React.useState(base?.input.raw||''),[title,setTitle]=React.useState(base?.input.title||'My diagram')
  const [mapping,map]=React.useState<Mapping|undefined>(base?.mapping)
  const [error,setError]=React.useState('')
  const file=React.useRef<HTMLInputElement>(null)
  const [mode,choose]=React.useState(base?'data':'auto')
  const [busy,wait]=React.useState(false)
  const asText=mode==='text'||mode==='auto'&&probablyText(raw)
  const result=React.useMemo(()=>{
    const r:{proposal?:Graph;fields?:string[];prefs?:Mapping;fixed?:boolean;why?:string}={}
    if(asText)return r
    try{
      r.proposal=parse({title:title.trim()||'My diagram',raw,mapping},(fields,prefs,fixed)=>Object.assign(r,{fields,prefs,fixed}))
    }catch(err){r.why=(err as Error).message}
    return r
  },[raw,mapping,title,asText])
  const {proposal,fields,prefs,fixed,why}=result
  function input(text:string){setRaw(text);map(undefined);setError('')}
  async function load(f?:File){
    if(!f)return
    if(/\.(pdf|md)$/i.test(f.name)){
      wait(true)
      try{
        const doc=await readDocument(f)
        input(doc.pages.join('\n\n'));choose('text');setTitle('')
      }catch(e){setError((e as Error).message)}finally{wait(false)}
      return
    }
    if(f.size>400000)return setError('Choose a text file under 400 KB.')
    try{input(await f.text());setTitle(f.name.replace(/\.[^.]+$/,''))}
    catch{setError('Could not read that file. Try pasting the rows instead.')}
  }
  return <Modal title={base?'Edit source':'Import data'} close={close}>
    <form onSubmit={e=>{
      e.preventDefault()
      if(busy)return
      if(asText){
        try{
          const p=analyzeText(raw,title==='My diagram'?'':title)
          if(!validTextPlan(p))throw Error('Check the input for incomplete headings or unsupported text.')
          viewText(p)
        }catch(e){setError((e as Error).message)}
      }else if(proposal&&!error)save(proposal)
    }}>
      {!base&&<div className="wfTabs txModes">{['auto','text','data'].map((m,i)=><button type="button" key={m} aria-pressed={mode===m} disabled={busy} onClick={()=>{choose(m);map(undefined);setError('')}}>{['Auto detect','Plain text','Table or arrows'][i]}</button>)}</div>}
      <label>{asText?'Map title':'Diagram title'}<input value={asText&&title==='My diagram'?'':title} placeholder={asText?'From the document heading':'My diagram'} onChange={e=>setTitle(e.target.value)} maxLength={70}/></label>
      <div className="inputHead"><label htmlFor="raw">Your data</label>
        <input ref={file} type="file" aria-label="Input file" hidden accept={base?'.txt,.tsv,.csv,.json':'.txt,.tsv,.csv,.json,.md,.pdf'} onChange={e=>{load(e.target.files?.[0]);e.target.value=''}}/>
        <button className="small" disabled={busy} type="button" onClick={()=>file.current?.click()}><I name="upload" size={14}/>{busy?'Reading…':'Choose file'}</button>
      </div>
      <textarea data-focus disabled={busy} id="raw" spellCheck={false} rows={7} placeholder={mode==='data'?'Metro → Main stage: 420\nMetro → Indie tent: 180':mode==='text'?'Paste a plan, article or notes…':'Paste a plan, a paragraph, a table or connections such as Metro → Main stage.'} value={raw} onChange={e=>input(e.target.value)}/>
      <p className="sub">{asText?'Text → topic map, checklist and schedule. Review the suggestions after import.':mode==='data'?'Paste arrow paths, CSV, spreadsheet rows or flat JSON.':'Flowline detects plain text, arrow paths, CSV, spreadsheet rows and flat JSON locally.'}</p>
      {asText&&previous&&<p className="sub">This replaces your current text map. Save the project first to keep its edits.</p>}
      {prefs&&fields&&<>
        {!fixed&&<label className="checkbox"><input type="checkbox" checked={prefs.header} onChange={e=>map({...prefs,header:e.target.checked})}/>First row is a header</label>}
        <div className="fields">
          {(['from','to','value'] as const).map(key=><label key={key}>{key[0].toUpperCase()+key.slice(1)}
            <select value={prefs[key]} onChange={e=>map({...prefs,[key]:Number(e.target.value)})}>
              {key!=='to'&&<option value="-1">{key==='value'?'None':'Total'}</option>}
              {fields.map((f,i)=><option key={i} value={i}>{f||'Column '+(i+1)}</option>)}
            </select>
          </label>)}
        </div>
      </>}
      {(error||raw&&why)&&<p role="alert">{error||why}</p>}
      {base&&<p className="sub">Rebuilding starts from the source rows. Undo restores the previous diagram and its edits.</p>}
      <div className="actions">{proposal&&<span>{proposal.nodes.length} nodes · {proposal.links.length} links</span>}<button type="button" onClick={close}>Cancel</button><button type="submit" className="primary" disabled={busy||(asText?!raw.trim():!proposal)||!!error}>{asText?'Map text':base?'Rebuild':'Draw diagram'}</button></div>
    </form>
  </Modal>
}
