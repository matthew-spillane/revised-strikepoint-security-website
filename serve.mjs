// The portable Node 24 entry point and Next use the same Web Request handler.
import http from 'node:http'
import { readFile } from 'node:fs/promises'
import { handle } from './lib/http.ts'
const port = Number(process.env.PORT || 3000)
const host = process.env.SITE_URL?.startsWith('http://127.0.0.1:') ? '127.0.0.1' : 'localhost'
const types={js:'text/javascript',css:'text/css',svg:'image/svg+xml',webp:'image/webp',png:'image/png',woff2:'font/woff2'}
http.createServer(async (req,res)=>{
  try {
    const url=new URL('http://'+host+':'+port+req.url)
    const file=url.pathname.slice(1)
    if(/^(?:art\/)?[a-z0-9_-]+\.(?:css|js|svg|png|webp|woff2)$/i.test(file)){
      const data=await readFile(new URL('./public/'+file,import.meta.url)).catch(()=>null)
      if(data){res.writeHead(200,{'Content-Type':types[file.split('.').pop()],'X-Content-Type-Options':'nosniff'});res.end(data);return}
    }
    const method=req.method
    const r=await handle(new Request(url,{
      method,headers:req.headers, ...(method==='POST'?{body:req,duplex:'half'}:{})
    }))
    const headers=Object.fromEntries(r.headers)
    if(r.headers.has('set-cookie'))headers['set-cookie']=r.headers.getSetCookie()
    res.writeHead(r.status,headers)
    res.end(method==='HEAD'?undefined:Buffer.from(await r.arrayBuffer()))
  }catch{res.writeHead(500);res.end('Request failed.')}
}).listen(port,host,()=>console.log('Strikepoint Security • http://'+host+':'+port))
