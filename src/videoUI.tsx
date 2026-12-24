import * as React from 'react'
import {Modal} from './dialogs'
import {I} from './icons'
import {Review,Step} from './workflow'
import {Chapter,Clip,Moment,clock,clipAt,cuesFrom,embedURL,pizzaDemo,seconds,setClip,toChapters,videoLink,videoReview,watchURL} from './video'

export function YouTubeMark(){
  return <svg width="20" height="16" viewBox="0 0 24 18" fill="none" aria-hidden="true"><rect x="0" y="1" width="24" height="16" rx="5" fill="#e52b36"/><path d="M10 5 17 9 10 13Z" fill="white"/></svg>
}
function Watch({clip}:{clip:Moment}){
  return <a className="ytExternal" href={watchURL(clip)} target="_blank" rel="noopener noreferrer">Open YouTube ↗</a>
}
function Player({clip}:{clip:Moment}){
  const [loaded,load]=React.useState('')
  const portable=location.protocol==='file:'
  return <div className="ytWatch">
    {portable?<a className="ytCover" href={watchURL(clip)} target="_blank" rel="noopener noreferrer"><YouTubeMark/>Watch at {clock(clip.seconds)} on YouTube ↗</a>:
      loaded!==clip.video?<button className="ytCover" onClick={()=>load(clip.video)}><YouTubeMark/><span>Load player at {clock(clip.seconds)}</span><small>Connects to YouTube</small></button>:
      <iframe key={embedURL(clip)} title={'YouTube video at '+clock(clip.seconds)} src={embedURL(clip)} referrerPolicy="strict-origin-when-cross-origin" allow="encrypted-media; picture-in-picture; fullscreen" allowFullScreen/>}
    {!portable&&<div className="ytLinks">
      {loaded===clip.video?<button onClick={()=>load('')}>Close player</button>:<span>Video stays on YouTube</span>}
      <Watch clip={clip}/>
    </div>}
  </div>
}
export function VideoSource({clip,edit}:{clip:Clip,edit:()=>void}){
  return <div className="ytSource">
    <div className="ytLinks"><b><YouTubeMark/>Step {clip.step} · {clock(clip.seconds)}</b><button onClick={edit}>Edit link</button></div>
    <Player clip={clip}/>
    {clip.excerpt&&<details><summary>Source text</summary><p>{clip.excerpt}</p></details>}
  </div>
}
type Props={w:Review,item?:Step,custom:boolean,editing:boolean,close:()=>void,attach:(r:Review)=>void,create:(r:Review)=>void}
type Row=Chapter & {keep:boolean}
export function YouTubeForm({w,item,custom,editing,close,attach,create}:Props){
  const saved=clipAt(w,item)
  const [mode,choose]=React.useState<'create'|'attach'>(editing?'attach':'create')
  const [url,setUrl]=React.useState(editing&&saved?watchURL(saved):''),[stamp,setStamp]=React.useState(editing&&saved?clock(saved.seconds):'0:00')
  const [notes,type]=React.useState(''),[name,title]=React.useState(''),[role,who]=React.useState('')
  const [interval,group]=React.useState(-1),[rows,review]=React.useState<Row[]>(),[notice,note]=React.useState('')
  const [loading,busy]=React.useState(false),[preview,peek]=React.useState(false)
  const input=React.useRef<HTMLInputElement>(null)
  let parsed:Moment|undefined,error=''
  if(url.trim())try{parsed=videoLink(url)}catch(e){error=(e as Error).message}
  const link=mode==='attach'
  let target=parsed
  if(parsed&&link)try{target={video:parsed.video,seconds:seconds(stamp)}}catch(e){error=(e as Error).message;target=undefined}
  function enter(value:string){
    setUrl(value);note('');peek(false)
    try{setStamp(clock(videoLink(value).seconds))}catch{setStamp('0:00')}
  }
  function example(){
    enter(watchURL({video:pizzaDemo.video,seconds:16}));choose('create')
    type(pizzaDemo.notes);title(pizzaDemo.name);who(pizzaDemo.role);group(0);review(undefined)
  }
  async function upload(f:File){
    busy(true);note('')
    try{
      if(f.size>1500000||!/\.(srt|vtt|txt)$/i.test(f.name))throw Error('Use an SRT, WebVTT or text file under 1.5 MB.')
      const text=await f.text()
      if(text.length>300000)throw Error('Use up to 300,000 characters of captions.')
      type(text);if(!name)title(f.name.replace(/\.[^.]+$/,'').slice(0,180))
    }catch(err){note((err as Error).message)}finally{busy(false)}
  }
  function makeRows(){
    if(!parsed)return
    note('')
    try{
      if(!notes.trim()){
        review([{seconds:parsed.seconds,action:name.trim()||'Watch tutorial',text:'',keep:true}])
      }else{
        const cues=cuesFrom(notes)
        const dense=cues.length>1&&(cues.at(-1)!.seconds-cues[0].seconds)/(cues.length-1)<12
        const chunk=interval===-1?(dense?45:0):interval
        const chapters=toChapters(cues,chunk)
        review(chapters.map(c=>({...c,keep:true})))
        if(chunk&&cues.length>chapters.length)note(cues.length+' captions grouped into '+chapters.length+' steps. Titles use the opening words of each group.')
      }
      peek(false)
    }catch(e){note((e as Error).message)}
  }
  const picked=rows?.filter(r=>r.keep)??[]
  const change=(i:number,patch:Partial<Row>)=>{review(rows?.map((row,j)=>i===j?{...row,...patch}:row));note('')}
  const confirm=()=>{
    if(!target)return
    try{
      if(link&&item)attach(setClip(w,item,target))
      else if(rows)create(videoReview(name,role,target.video,picked))
      else makeRows()
    }catch(e){note((e as Error).message)}
  }
  return <Modal title={rows?'Review video steps':'Add a YouTube video'} close={close}><div className="wfForm ytForm">
    {!rows?<><div className="ytMode wfTabs">
      <button aria-pressed={!link} disabled={loading} onClick={()=>{choose('create');note('');peek(false)}}>Build workflow</button>
      {item&&<button aria-pressed={link} disabled={loading} onClick={()=>{if(!url&&saved)enter(watchURL(saved));choose('attach');note('');peek(false)}}>Link to step {item.id}</button>}
    </div>
    {link&&item&&<div className="ytFor"><I name="link" size={16}/> {item.title}</div>}
    <div className="ytFields"><label>YouTube URL<input data-focus type="url" aria-label="YouTube URL" value={url} placeholder="https://youtu.be/…" maxLength={2048} onChange={e=>enter(e.target.value)}/></label>
      {link&&<label>Start time<input aria-label="Start time" maxLength={14} placeholder="0:00" value={stamp} onChange={e=>setStamp(e.target.value)}/></label>}
    </div>
    {error&&<p role="alert">{error}</p>}
    {target&&!error?<div className="ytLinks"><button className="small" onClick={()=>peek(!preview)}><YouTubeMark/>{preview?'Hide preview':'Preview at '+clock(target.seconds)}</button><Watch clip={target}/></div>:
      !link&&<button className="ytDemo" disabled={loading} onClick={example}><span><YouTubeMark/></span><span><b>Try a pizza tutorial</b><small>Natashas Kitchen · 7 chapter markers</small></span><I name="arrow" size={17}/></button>}
    {target&&preview&&<Player clip={target}/>}
    {link?<p>{saved?'Saving replaces the current video link. ':''}You can link a different video to each step. The link applies to both versions wherever the step name and number match.</p>:
    <>
      <div className="ytFields"><label>Workflow name<input maxLength={180} value={name} onChange={e=>title(e.target.value)} placeholder="My tutorial"/></label>
        <label>Default owner<input maxLength={150} value={role} onChange={e=>who(e.target.value)} placeholder="Optional"/></label></div>
      <label>Chapters or transcript <span className="muted">· optional</span>
        <textarea disabled={loading} maxLength={300000} value={notes} onChange={e=>{type(e.target.value);note('')}} placeholder={'0:16 Mix ingredients\n1:07 Knead the dough\n2:09 Prepare sauce'}/></label>
      <div className="ytLinks">
        <input hidden ref={input} type="file" accept=".srt,.vtt,.txt" aria-label="Video captions file" onChange={e=>{const f=e.target.files?.[0];if(f)upload(f);e.target.value=''}}/>
        <button className="small outline" disabled={loading} onClick={()=>input.current?.click()}><I name="upload" size={15}/>{loading?'Reading…':'SRT, VTT or TXT'}</button>
        <select value={interval} aria-label="Group captions" onChange={e=>group(+e.target.value)}><option value="-1">Auto grouping</option><option value="0">Each timestamp</option><option value="30">Every 30 seconds</option><option value="60">Every minute</option><option value="180">Every 3 minutes</option></select>
      </div>
      <p>For multiple steps, copy chapters from the description or use YouTube’s <b>Show transcript</b> with timestamps. A link alone creates one editable step. Flowline doesn’t fetch captions.</p>
    </>}
    </>:<>
      <div className="ytLinks"><b>{picked.length} of {rows.length} selected</b><button onClick={()=>review(rows.map(r=>({...r,keep:picked.length!==rows.length})))}>{picked.length===rows.length?'Clear selection':'Select all'}</button></div>
      <p>Check the titles and remove any introductions or digressions. Selected steps connect in time order. Add branches later with <b>Edit step</b>.</p>
      <div className="ytRows">
        {rows.map((r,i)=><div key={i} className={r.keep?'':'ytSkipped'}>
          <input type="checkbox" checked={r.keep} aria-label={'Include moment '+(i+1)} onChange={e=>change(i,{keep:e.target.checked})}/>
          <a target="_blank" rel="noopener noreferrer" href={watchURL({video:parsed!.video,seconds:r.seconds})}>{clock(r.seconds)} ↗</a>
          <div><input value={r.action} aria-label={'Action '+(i+1)} maxLength={500} disabled={!r.keep} onChange={e=>change(i,{action:e.target.value})}/>
          {r.text&&r.text!==r.action&&<details><summary>Source text</summary><p>{r.text}</p></details>}</div>
        </div>)}
      </div>
      {custom&&<p>Creating this workflow replaces the active workflow and its checks. Save your project first to keep the current one.</p>}
    </>}
    {notice&&<p className="ytNotice" role="status">{notice}</p>}
    <div className="wfRow">
      {link&&saved&&item&&<button className="wfDanger" onClick={()=>attach(setClip(w,item))}>Remove link</button>}
      <span className="wfGrow"/>
      <button onClick={()=>{if(rows){review(undefined);note('')}else close()}}>{rows?'Back':'Cancel'}</button>
      <button className="primary" disabled={!target||!!error||loading||!!rows&&!picked.length} onClick={confirm}>{link?'Save video link':rows?'Create workflow':'Review steps'}</button>
    </div>
  </div></Modal>
}
