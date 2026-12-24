const http = require('node:http')
const fs = require('node:fs')
const port=Number(process.env.PORT||4180)
http.createServer((req,res)=>{
  if(req.url==='/models'||req.url==='/answer')return require('./ollama.cjs').handleModel(req,res,port)
  if(req.url==='/quote-inbox'){
    if(req.headers.host!=='127.0.0.1:'+port||req.headers['x-flowline']!=='watch'||req.method!=='GET'){
      res.writeHead(403);res.end();return
    }
    const custom=process.env.FLOWLINE_QUOTE_FILE
    try{
      const file=custom||'samples/revised-quote.txt'
      const stat=fs.statSync(file)
      if(!stat.isFile()||stat.size>4800)throw Error('Invalid file')
      const quote=fs.readFileSync(file,'utf8').trim()
      if(quote.length>1200||!quote)throw Error('Invalid quote')
      res.writeHead(200,{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'})
      res.end(JSON.stringify({quote,demo:!custom}))
    }catch{res.writeHead(422);res.end()}
    return
  }
  if(!['/','/flowline','/Flowline.html'].includes(req.url)||!['GET','HEAD'].includes(req.method)){
    res.writeHead(404);res.end();return
  }
  res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'})
  fs.createReadStream('dist/Flowline.html').pipe(res)
}).listen(port,'127.0.0.1',()=>console.log('Flowline running on http://127.0.0.1:'+port+'/flowline'))
