import type {Review,Step} from './workflow'

export type Moment={video:string,seconds:number}
export type Clip=Moment & {step:number,title:string,excerpt?:string}
export type Cue={seconds:number,text:string}
export type Chapter=Cue & {action:string}
const validId=(s:unknown)=>typeof s==='string'&&/^[a-zA-Z0-9_-]{11}$/.test(s)
const inRange=(n:number)=>Number.isInteger(n)&&n>=0&&n<=359999
export const clock=(n:number)=>[...(n>=3600?[Math.floor(n/3600)]:[]),Math.floor(n/60)%60,n%60].map((v,i)=>i?String(v).padStart(2,'0'):String(v)).join(':')
export function seconds(value:string){
  const s=value.trim().toLowerCase()
  let n=NaN
  if(/^\d+(?:\.\d+)?s?$/.test(s))n=Math.floor(parseFloat(s))
  else if(/^(?:\d{1,2}:)?\d{1,3}:[0-5]\d(?:[.,]\d+)?$/.test(s)){
    const parts=s.split(/[.,]/)[0].split(':').map(Number)
    if(parts.length===2||parts[1]<60)n=parts.reduce((acc,p)=>acc*60+p,0)
  }else if(s){
    const t=s.match(/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/)
    if(t)n=Number(t[1]||0)*3600+Number(t[2]||0)*60+Number(t[3]||0)
  }
  if(!inRange(n))throw Error('Use a time like 1:07 or 1:02:30.')
  return n
}
export function videoLink(input:string):Moment{
  const raw=input.trim()
  const invalid=Error('Paste a YouTube video link, such as youtube.com/watch?v=… or youtu.be/…')
  let u:URL
  try{u=new URL(/^[a-z]+:\/\//i.test(raw)?raw:'https://'+raw)}catch{throw invalid}
  if(!['http:','https:'].includes(u.protocol)||u.username||u.password||u.port)throw invalid
  const host=u.hostname.replace(/^www\./,'')
  const path=u.pathname.replace(/\/$/,'')
  let video=''
  if(host==='youtu.be')video=path.slice(1)
  else if(['youtube.com','m.youtube.com','music.youtube.com','youtube-nocookie.com'].includes(host)){
    video=path==='/watch'?u.searchParams.get('v')??'':path.match(/^\/(?:embed|shorts|live|v)\/([^/]+)$/)?.[1]??''
  }
  if(!validId(video))throw invalid
  const t=u.searchParams.get('t')??u.searchParams.get('start')??new URLSearchParams(u.hash.slice(1)).get('t')
  return {video,seconds:t?seconds(t):0}
}
// Construct every outbound link from a validated ID. Discard tracking and playlist parameters.
export const watchURL=(c:Moment)=>'https://www.youtube.com/watch?v='+c.video+'&t='+c.seconds+'s'
export const embedURL=(c:Moment)=>'https://www.youtube-nocookie.com/embed/'+c.video+'?start='+c.seconds+'&playsinline=1'
export function validClips(clips:Clip[]){
  return Array.isArray(clips)&&clips.length<=500&&clips.every(c=>c&&validId(c.video)&&inRange(c.seconds)&&Number.isInteger(c.step)&&c.step>0&&c.step<=999999&&
    typeof c.title==='string'&&!!c.title.trim()&&c.title.length<=500&&(c.excerpt===undefined||typeof c.excerpt==='string'&&c.excerpt.length<=10000))&&
    new Set(clips.map(c=>c.step)).size===clips.length&&clips.reduce((n,c)=>n+(c.excerpt?.length??0),0)<=300000
}
export function clipAt(w:Review,s?:Step){
  return s?w.clips?.find(c=>c.step===s.id&&c.title===s.title):undefined
}
export function setClip(w:Review,s:Step,clip?:Moment){
  const clips=(w.clips??[]).filter(c=>c.step!==s.id)
  if(clip){
    const old=clipAt(w,s)
    const same=old?.video===clip.video&&old?.seconds===clip.seconds
    clips.push({step:s.id,title:s.title,video:clip.video,seconds:clip.seconds,...(same&&old?.excerpt?{excerpt:old.excerpt}:{})})
  }
  return {...w,clips}
}
const cleanText=(t:string)=>t.replace(/<[^>\n]*>/g,'').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&nbsp;/gi,' ').replace(/\s+/g,' ').trim()
export function cuesFrom(input:string):Cue[]{
  if(input.length>300000)throw Error('Use up to 300,000 characters of captions.')
  const cues:Cue[]=[]
  let at:number|undefined,lines:string[]=[]
  const flush=()=>{
    if(at===undefined)return
    const text=cleanText(lines.join(' '))
    if(!text)throw Error('Add text after '+clock(at)+'.')
    const last=cues.at(-1)
    if(last&&at<last.seconds)throw Error('Keep timestamps in order. Check '+clock(at)+'.')
    if(last&&last.seconds===at)last.text+=' '+text
    else cues.push({seconds:at,text})
    at=undefined;lines=[]
  }
  const timed=input.includes('-->')
  const stamp=/^\s*(?:[-•*]\s*)?\[?((?:\d{1,2}:)?\d{1,3}:\d{2}(?:[.,]\d+)?)\]?(?=$|\s|[-–—:])\s*(?:[-–—:]\s*)?(.*)$/u
  for(const raw of input.replace(/^\uFEFF/,'').split(/\r?\n/)){
    const l=raw.trim()
    if(timed){
      if(!l){flush();continue}
      if(l.includes('-->')){
        flush()
        at=seconds(l.split('-->')[0])
      }else if(at!==undefined)lines.push(l)
      continue
    }
    const match=l.match(stamp)
    if(match){flush();at=seconds(match[1]);lines=[match[2]]}
    else if(l&&at!==undefined)lines.push(l)
  }
  flush()
  if(!cues.length)throw Error('No timestamps found. Paste chapter lines like “0:16 Mix the dough” or a transcript with timestamps turned on.')
  return cues
}
export function toChapters(cues:Cue[],interval:number):Chapter[]{
  const groups:Cue[]=[]
  for(const cue of cues){
    const last=groups.at(-1)
    if(last&&interval>0&&cue.seconds-last.seconds<interval&&last.text.length+cue.text.length<9800){
      if(!last.text.endsWith(cue.text))last.text+=' '+cue.text
    }else groups.push({...cue})
  }
  if(groups.length>500)throw Error('Over 500 steps. Group nearby captions or use a shorter excerpt.')
  if(groups.some(g=>g.text.length>10000))throw Error('A caption is too long. Split it into shorter timestamped lines.')
  return groups.map(g=>{
    const action=g.text.replace(/\s*(?:\||->|→)\s*/g,' · ').split(/(?<=[.!?])\s/)[0].trim()
    return {...g,action:action.length>95?action.slice(0,92).trim()+'…':action}
  })
}
export function videoReview(name:string,role:string,video:string,steps:Chapter[]):Review{
  if(!validId(video)||!steps.length||steps.length>500)throw Error('Select between 1 and 500 timestamped steps.')
  if(role.length>150||/[|\r\n→]|->/.test(role))throw Error('Use a short owner name without arrows or vertical bars.')
  const clips:Clip[]=steps.map(({seconds,action,text},i)=>({video,seconds,step:i+1,title:action.trim(),...(text?{excerpt:text}:{})}))
  if(!validClips(clips)||clips.some(c=>/[|\r\n→]|->/.test(c.title)))throw Error('Give each selected step a name without arrows or vertical bars.')
  const base=clips.map((c,i)=>c.step+'. '+(role.trim()?role.trim()+' | ':'')+c.title+' -> '+(i===clips.length-1?'END':i+2)).join('\n')
  if(base.length>300100)throw Error('Shorten the step names or select fewer steps.')
  return {name:name.trim().slice(0,180)||'YouTube tutorial',base,draft:base,clips,checks:[{kind:'exit'},{kind:'coverage'},{kind:'owner'}]}
}
// Original summaries at the creator's chapter times. The video itself stays on YouTube.
export const pizzaDemo={video:'Tkbm-2nbS3c',name:'Pizza night · Natashas Kitchen',role:'Cook',
  notes:'0:16 Combine the dough ingredients\n1:07 Knead until smooth\n2:09 Prepare the white sauce\n4:03 Shape the pizza base\n4:28 Add the toppings\n5:28 Bake the pizza\n6:33 Taste the result'}
