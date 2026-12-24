import {DocumentSource,checkDocs} from './retrieve'
declare const DecompressionStream:new(format:'gzip')=>TransformStream<Uint8Array,Uint8Array>
declare global {
  interface Window {flowlinePDF:string[];flowlineImport:(src:string)=>Promise<any>}
}
let reader:Promise<any>|undefined
async function start(){
  const [main,worker]=await Promise.all(window.flowlinePDF.map(async b=>{
    const compressed=Uint8Array.from(atob(b),c=>c.charCodeAt(0))
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('gzip'))
    return URL.createObjectURL(new Blob([await new Response(stream).arrayBuffer()],{type:'text/javascript'}))
  }))
  const pdf=await window.flowlineImport(main)
  pdf.GlobalWorkerOptions.workerSrc=worker
  return pdf
}
export async function readDocument(file:File):Promise<DocumentSource>{
  if(file.size>8000000)throw Error('Use a file under 8 MB.')
  const name=file.name,pages:string[]=[]
  if(/\.pdf$/i.test(name)){
    const pdf=await (reader??=start())
    const task=pdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:false,disableFontFace:true,useWorkerFetch:false,disableAutoFetch:true,isOffscreenCanvasSupported:false})
    try{
      const doc=await task.promise
      if(doc.numPages>80)throw Error('Choose a PDF with up to 80 pages.')
      for(let i=1;i<=doc.numPages;i++){
        const page=await doc.getPage(i)
        const content=await page.getTextContent()
        const text=content.items.map((v:{str?:string;hasEOL?:boolean})=>(v.str??'')+(v.hasEOL?'\n':' ')).join('').replace(/[^\S\n]+/g,' ').replace(/ +([.,!?])/g,'$1').replace(/ *\n */g,'\n').trim()
        pages.push(text)
        if(pages.join('').length>300000)throw Error('Too much text. Try a shorter document.')
        page.cleanup()
      }
    }finally{await task.destroy()}
  }else if(/\.(txt|md)$/i.test(name))pages.push(await file.text())
  else throw Error('Choose a PDF, TXT or Markdown file.')
  if(!pages.join('').trim())throw Error('No readable text found. For scanned PDFs paste a transcript instead.')
  return checkDocs([{name,pages}])[0]
}
