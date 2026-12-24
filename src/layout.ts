import {Graph,totals,Link,Placement} from './graph'

export type Box={id:string; x:number; y:number; w:number; h:number; rail:number; color:string; tone:string}
export type Wire={edge:Link; d:string; width:number; x:number; y:number; start:[number,number];end:[number,number]}
export type Chart={width:number;height:number; boxes:Box[]; wires:Wire[]; network:boolean; cyclic:boolean; heads:{x:number;title:string}[]}

export const palette = [
  ['#7453e8','#f0ebff'],['#168f82','#e2f6f1'],['#347ad9','#e8f2ff'],
  ['#df8136','#fff0e1'],['#b250a7','#faeafa'],['#4d869c','#e4f3fa'],['#b5912e','#fff6cf']
]
const festivalColors=[0,0,1,3,1,3,2,4]
export function paint(g:Graph,id:string){
  const n=g.nodes.findIndex(n=>n.id===id)
  const forced=g.input.example==='festival'?festivalColors[Number(id.slice(1))]:undefined
  return palette[forced??(n%palette.length)]
}

/** A node can be placed after all its predecessors have been placed.
 * Anything left over is in, or depends on, a cycle. */
export function rank(g:Graph) {
  const ranks=new Map(g.nodes.map(n=>[n.id,0]))
  const pending=new Map(g.nodes.map(n=>[n.id,g.links.filter(e=>e.to===n.id).length]))
  const queue=g.nodes.filter(n=>!pending.get(n.id)).map(n=>n.id)
  for(const id of queue){
    for(const e of g.links.filter(e=>e.from===id)){
      ranks.set(e.to,Math.max(ranks.get(e.to)!,ranks.get(id)!+1))
      pending.set(e.to,pending.get(e.to)!-1)
      if(!pending.get(e.to))queue.push(e.to)
    }
  }
  return {ranks,cyclic:queue.length<g.nodes.length}
}
export function layout(g:Graph,mode:'flow'|'network',width=980,height=580,minimumMax=0):Chart{
  const {ranks,cyclic}=rank(g)
  const network=cyclic||mode==='network'
  const boxes:Box[]=[],wires:Wire[]=[],heads:Chart['heads']=[]
  const small=width<690
  const bw=small?110:Math.min(178,Math.max(145,Math.round(width*.18)))
  const pad=26
  const max=Math.max(minimumMax,...g.nodes.map(n=>totals(g,n.id).max))||1
  function add(id:string, x:number,y:number,rail:number){
    const [color,tone]=paint(g,id)
    boxes.push({id,x,y,w:bw,h:small?59:Math.max(72,rail+10),rail,color,tone})
  }
  if(network) {
    // Separate concentric rings of nodes would obscure links. Keep one ring and grow the canvas.
    const n=g.nodes.length
    const radius=Math.max(1,n/Math.PI/2)
    width=Math.max(width,(bw+28)*2*radius+bw+(small?34:140))
    height=Math.max(height,104*2*radius+(small?140:185))
    const rotation=n%2===0 ? Math.PI/n : 0
    const ring:string[]=[]
    function visit(id:string){
      if(ring.includes(id))return
      ring.push(id)
      for(const link of g.links) {
        if(link.from===id)visit(link.to)
        if(link.to===id)visit(link.from)
      }
    }
    for(const node of g.nodes)visit(node.id)
    ring.forEach((id,i)=>{
      const a=i*2*Math.PI/n - Math.PI/2+rotation
      add(id,width/2+Math.cos(a)*(width/2-bw/2-(small?14:55)),height/2+Math.sin(a)*(height/2-(small?49:74)),0)
    })
  } else {
    const cols=1+Math.max(...ranks.values())
    const groups=Array.from({length:cols},(_,i)=>g.nodes.filter(n=>ranks.get(n.id)===i))
    // Order the first column by the average position of its neighbours.
    // This puts a source that splits in two between sources that have a single destination.
    const adjacent=groups[1].map(n=>n.id)
    function centre(id:string){
      const positions=g.links.filter(e=>e.from===id).map(e=>adjacent.indexOf(e.to)).filter(i=>i>=0)
      return positions.reduce((sum,n)=>sum+n,0)/(positions.length||1)
    }
    groups[0].sort((a,b)=>centre(a.id)-centre(b.id))
    const breadth=Math.max(...groups.map(arr=>arr.length))
    width=Math.max(width,small?breadth*126:cols*bw+(cols-1)*128+2*pad)
    height=Math.max(height,small?cols*135-25:breadth*138+100)
    groups.forEach((group,i)=>{
      if(small){
        const y=43+i*(height-86)/(cols-1)
        group.forEach(({id},j)=>add(id,(j+.5)*width/group.length,y,0))
        return
      }
      const x=pad+bw/2+i*(width-2*pad-bw)/(cols-1)
      if(g.input.example==='festival'&&cols===3)heads.push({x,title:['Arrivals','Stages','After the show'][i]})
      const top=heads.length?52:10
      const space=(height-top-14)/group.length
      group.forEach(({id},j)=>{
        const rail=g.weighted?Math.max(4,totals(g,id).max/max*94):0
        add(id,x,top+(j+.5)*space,rail)
      })
    })
  }
  // Flow mode keeps the time axis aligned. Network mode allows free placement.
  const key:Placement=network?(small?'ring':'network'):(small?'stack':'wide')
  for(const b of boxes){
    const position=g.nodes.find(n=>n.id===b.id)?.position?.[key]
    if(!position)continue
    const bound=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v))
    const x=network||small?bound(position[0]*width,b.w/2+8,width-b.w/2-8):b.x
    const y=network||!small?bound(position[1]*height,b.h/2+(heads.length?46:10),height-b.h/2-10):b.y
    if(!boxes.some(c=>c!==b&&Math.abs(c.x-x)<(c.w+b.w)/2+7&&Math.abs(c.y-y)<(c.h+b.h)/2+7)){
      b.x=x;b.y=y
    }
  }
  const box=(id:string)=>boxes.find(b=>b.id===id)!
  const offsets=new Map<string,number>()
  const stroke=(e:Link)=>network?2.4:g.weighted?Math.max(2,e.value/max*(small?72:94)):3
  for(const b of boxes){
    for(const field of ['from','to'] as const){
      const other=field==='from'?'to':'from'
      const axis=small?'x':'y'
      const ordered=g.links.filter(e=>e[field]===b.id).sort((a,c)=>box(a[other])[axis]-box(c[other])[axis])
      const span=(e:Link)=>g.weighted?stroke(e):Math.min(14,48/ordered.length)
      let y=b[axis]-ordered.reduce((v,e)=>v+span(e),0)/2
      for(const e of ordered){offsets.set(field+e.id,y+span(e)/2);y+=span(e)}
    }
  }
  for(const e of g.links) {
    const a=box(e.from),b=box(e.to)
    if(!network&&small){
      const x1=offsets.get('from'+e.id)!,y1=a.y+a.h/2,x2=offsets.get('to'+e.id)!,y2=b.y-b.h/2
      const d=(y2-y1)*.52
      const path='M'+x1+' '+y1+' C'+x1+' '+(y1+d)+' '+x2+' '+(y2-d)+' '+x2+' '+y2
      const t=.28
      const x=x1+(x2-x1)*(3*t*t-2*t*t*t)
      const y=y1+(y2-y1)*(.52*3*t*(1-t)*(1-t)+.48*3*t*t*(1-t)+t*t*t)
      wires.push({edge:e,d:path,width:stroke(e),x,y,start:[x1,y1],end:[x2,y2]})
    }else if(!network){
      const x1=a.x+a.w/2,y1=offsets.get('from'+e.id)!,x2=b.x-b.w/2,y2=offsets.get('to'+e.id)!
      const d=(x2-x1)*.52
      const path='M'+x1+' '+y1+' C'+(x1+d)+' '+y1+' '+(x2-d)+' '+y2+' '+x2+' '+y2
      wires.push({edge:e,d:path,width:stroke(e),x:(x1+x2)/2,y:(y1+y2)/2,start:[x1,y1],end:[x2,y2]})
    }else{
      const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy)
      const curve=g.links.some(r=>r.to===e.from&&r.from===e.to)?Math.min(100,len/3):Math.min(30,len/14)
      const cx=(a.x+b.x)/2-dy/len*curve, cy=(a.y+b.y)/2+dx/len*curve
      function point(b:Box,extra:number):[number,number]{
        const t=Math.min((b.w/2+extra)/Math.abs(cx-b.x),(b.h/2+extra)/Math.abs(cy-b.y))
        return [b.x+(cx-b.x)*t,b.y+(cy-b.y)*t]
      }
      const start=point(a,2),end=point(b,6)
      wires.push({edge:e,d:'M'+start.join(' ')+' Q'+cx+' '+cy+' '+end.join(' '),
        width:stroke(e),x:(start[0]+2*cx+end[0])/4,y:(start[1]+2*cy+end[1])/4,start,end})
    }
  }
  return {width,height,boxes,wires,network,cyclic,heads}
}
