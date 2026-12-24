// Local build with no external requests. TypeScript emits CommonJS for both the app and Node tests.
const fs=require('node:fs')
const read=file=>fs.readFileSync(file,'utf8')
const packed=file=>require('node:zlib').gzipSync(fs.readFileSync('vendor/pdfjs/'+file),{level:9}).toString('base64')
const modules=fs.readdirSync('.build').filter(x=>x.endsWith('.js')).map(file=>{
  const id='./'+file.slice(0,-3)
  return JSON.stringify(id)+':function(require,exports){\n'+read('.build/'+file)+'\n}'
})
const runtime = [
  'window.flowlineImport=(src)=>import(src)',
  '/*! Mozilla PDF.js 5.6.205 — bundled unmodified under Apache-2.0\n'+read('vendor/pdfjs/LICENSE')+'\n*/',
  'window.flowlinePDF='+JSON.stringify([packed('pdf.min.mjs'),packed('pdf.worker.min.mjs')]),
  '/*! React and React DOM\n'+read('node_modules/react/LICENSE')+'\n*/',
  read('node_modules/react/umd/react.production.min.js'),
  read('node_modules/react-dom/umd/react-dom.production.min.js'),
  '(function(){const modules={'+modules.join(',\n')+'};',
  'const cache={"react":React,"react-dom/client":ReactDOM};',
  'function load(name){if(!cache[name]){cache[name]={};modules[name](load,cache[name])}return cache[name]}',
  'load("./index")})()'
].join('\n;\n')
const page='<!doctype html><html lang="en"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Flowline · Diagram studio</title><style>'+read('src/style.css')+read('src/studio.css')+read('src/assistant.css')+read('src/editor.css')+read('src/workflows.css')+read('src/textStudio.css')+'</style></head><body><div id="root"></div><script>'+runtime.replace(/<\/script/gi,'<\\/script')+'</script></body></html>'
fs.mkdirSync('dist',{recursive:true})
fs.writeFileSync('dist/Flowline.html',page)
console.log('Built dist/Flowline.html')
