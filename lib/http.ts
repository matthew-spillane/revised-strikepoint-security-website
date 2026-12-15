import {github,ghCookie} from './github.ts'
import {about,researcher,projects,home,hunting,labs,intelligence,research,reportPage,shell} from './pages.ts'
import {administration} from './admin.ts'
import {command,insist,Problem,asObject,uuid,validKey,validate,link,revised,published,type Publication} from './domain.ts'
import {checkFile,mime} from './files.ts'
import {article,dataset,defang,esc} from './render.ts'
import * as db from './db.ts'

const common={
 'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
 'Referrer-Policy':'no-referrer','X-Frame-Options':'DENY','X-Content-Type-Options':'nosniff',
 'Cross-Origin-Resource-Policy':'same-origin','Cross-Origin-Opener-Policy':'same-origin',
 'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=()',
 'Cache-Control':'private, no-store, max-age=0'
}
function response(body:BodyInit,type='text/html; charset=utf-8',status=200,headers:Record<string,string>={}){
 return new Response(body,{status,headers:{...common,'Content-Type':type,...headers}})
}
const json=(data:unknown,status=200,cookie?:string)=>response(JSON.stringify(data),'application/json; charset=utf-8',status,cookie?{'Set-Cookie':cookie}:{})
function xml(rows:Publication[],rss:boolean,profiles:string[]=[]){
 const base=db.origin(),url=(s:string)=>esc(base+s)
 const live=rows.filter(x=>!x.doc.example)
 const content=rss?`<rss version="2.0"><channel><title>Strikepoint Security</title><link>${url('/')}</link><description>Threat research and technical investigations</description>${live.slice(0,50).map(p=>`<item><title>${esc(defang(p.doc.title))}</title><link>${url(link(p))}</link><guid>${url(link(p))}</guid><description>${esc(defang(p.doc.summary))}</description><pubDate>${new Date(p.doc.date?published(p):p.published_at).toUTCString()}</pubDate></item>`).join('')}</channel></rss>`:
 `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['/','/research','/labs','/hunting','/intelligence','/projects','/about',...profiles].map(path=>'<url><loc>'+url(path)+'</loc></url>').join('')}${live.map(p=>`<url><loc>${url(link(p))}</loc><lastmod>${revised(p)}</lastmod></url>`).join('')}</urlset>`
 return response('<?xml version="1.0" encoding="UTF-8"?>'+content,rss?'application/rss+xml; charset=utf-8':'application/xml; charset=utf-8')
}
async function api(req:Request,path:string,token:string){
 if(req.method==='GET'&&path==='/api/workspace'){await db.requireEditor(token);return json(await db.workspace(token))}
 if(req.method==='GET'&&path==='/api/reports'){await db.requireEditor(token);return json(await db.drafts(token))}
 insist(req.method==='POST','Method not allowed.',405)
 insist(req.headers.get('origin')===db.origin()&&req.headers.get('x-strikepoint')==='editor'&&(!req.headers.has('sec-fetch-site')||req.headers.get('sec-fetch-site')==='same-origin'),'Request origin rejected.',403)
 if(path==='/api/logout'){await db.logout(token);const r=json({ok:true},200,db.cookie());r.headers.append('Set-Cookie',ghCookie(token));return r}
 if(path!=='/api/login'&&path!=='/api/activate')await db.requireEditor(token)
 const max=path==='/api/upload'?3250000:['/api/login','/api/activate'].includes(path)?4096:1400000
 const size=Number(req.headers.get('content-length'))
 insist(size>=0&&size<=max,'Request too large.',413)
 const reader=req.body?.getReader(),parts:Uint8Array[]=[]
 let count=0
 if(reader)while(true){
  const {value,done}=await reader.read()
  if(done)break
  count+=value.length
  if(count>max){await reader.cancel();throw new Problem('Request too large.',413)}
  parts.push(value)
 }
 const body=new Uint8Array(Buffer.concat(parts)),content=req.headers.get('content-type')||''
 if(path==='/api/upload'){
  insist(content.startsWith('multipart/form-data;'),'Expected file upload.')
  const form=await new Response(body,{headers:{'Content-Type':content}}).formData().catch(()=>null)
  const file=form?.get('file'),id=form?.get('id')
  insist(file instanceof File&&typeof id==='string'&&uuid.test(id),'Missing report or file.')
  const {ext,name,bytes}=await checkFile(file)
  const key=id+'/'+crypto.randomUUID()+'.'+ext
  await db.upload(token,key,mime[ext],bytes)
  return json({key,name})
 }
 insist(content.split(';')[0]==='application/json','Expected JSON.')
 const data=asObject(await new Response(body).json().catch(()=>null))
 if(path==='/api/login'){
  const {email,password}=data
  insist(typeof email==='string'&&email.includes('@')&&email.length<=254&&typeof password==='string'&&password.length>0&&password.length<=512,'Check your credentials.')
  return json({ok:true},200,await db.login(email,password))
 }
 if(path==='/api/activate')return json({ok:true},200,await db.activate(data))
 if(path==='/api/manage')return json(await db.manage(token,data))
 if(path==='/api/github'){
  const result=await github(req,token,data)
  return json(result.data,200,result.cookie)
 }
 if(path==='/api/commit')return json(await db.commit(token,command(data)))
 if(path==='/api/preview'){
  const id=data.id
  insist(typeof id==='string'&&uuid.test(id),'Invalid report.')
  const doc=validate(data.doc,false,id),now=new Date().toISOString()
  const first=typeof data.first==='string'&&Number.isFinite(Date.parse(data.first))?new Date(data.first).toISOString():now
  return json({doc,html:article({id,code:typeof data.code==='string'?data.code.slice(0,30):'Draft',doc,published_at:first,revised_at:now},true)})
 }
 throw new Problem('Endpoint not found.',404)
}
export async function handle(req:Request):Promise<Response>{
 const url=new URL(req.url),path=url.pathname.replace(/\/+$/,'')||'/',token=db.session(req)
 const isApi=path.startsWith('/api/')
 try{
  if(isApi)return await api(req,path,token)
  insist(['HEAD','GET'].includes(req.method),'Method not allowed.',405)
  if(path==='/admin'){
   let authorized=false
   if(token)try{await db.requireEditor(token);authorized=true}catch(e){if(!(e instanceof Problem)||e.status>=500)throw e}
   return response(administration(authorized))
  }
  if(path==='/about')return response(about(await db.directory()))
  if(/^\/researchers\/[a-z0-9-]+$/.test(path)){
   const person=(await db.directory()).people.find(p=>p.slug===path.split('/')[2])
   insist(person,'Researcher not found.',404)
   return response(researcher(person,await db.publications()))
  }
  if(path==='/robots.txt')return response('User-agent: *\nDisallow: /admin\nDisallow: /api/\nDisallow: /media/\nSitemap: '+db.origin()+'/sitemap.xml\n','text/plain')
  if(path.startsWith('/media/')){
   const key=path.slice(7),ext=key.split('.').at(-1)!
   insist(validKey(key),'File not found.',404)
   const file=await db.download(token,key).catch(e=>{if(token)return db.download('',key);throw e})
   const inline=mime[ext].startsWith('image/')
   return response(file.body!,mime[ext],200,{'Content-Disposition':(inline?'inline':'attachment')+'; filename="'+key.split('/')[1]+'"','Content-Security-Policy':"default-src 'none'; sandbox",'X-Robots-Tag':'noindex'})
  }
  const code=/^\/(?:projects|research)\/(sp-(?:\d{4}|ex)-\d{3,})$/.exec(path)?.[1]
  const data=/^\/data\/(indicators|sp-(?:\d{4}|ex)-\d{3,})\.(csv|json)$/.exec(path)
  insist(code||data||['/','/research','/projects','/labs','/hunting','/intelligence','/feed.xml','/sitemap.xml'].includes(path),'Page not found.',404)
  const rows=await db.publications()
  if(data){
   const subset=rows.filter(p=>p.doc.iocs.length&&(data[1]==='indicators'?!p.doc.example:p.code.toLowerCase()===data[1]))
   insist(subset.length,'No dataset available.',404)
   const csv=data[2]==='csv'
   return response(dataset(subset,csv),csv?'text/csv; charset=utf-8':'application/json',200,{'Content-Disposition':'attachment; filename="'+data[1]+'.'+data[2]+'"'})
  }
  if(code){
   const report=rows.find(x=>x.code.toLowerCase()===code)
   insist(report,'Publication not found.',404)
   return response(reportPage(report,rows))
  }
  switch(path){
   case '/feed.xml':return xml(rows,true)
   case '/sitemap.xml':return xml(rows,false,(await db.directory()).people.map(p=>'/researchers/'+p.slug))
   case '/projects':return response(projects(rows,url.searchParams))
   case '/research':return response(research(rows,url.searchParams))
   case '/hunting':return response(hunting(rows))
   case '/labs':return response(labs(rows))
   case '/intelligence':return response(intelligence(rows))
   default:return response(home(rows))
  }
 }catch(e){
  const status=e instanceof Problem?e.status:503
  const message=e instanceof Problem?e.message:'The service is temporarily unavailable. Please try again.'
  if(!(e instanceof Problem))console.error('Strikepoint request failed',e instanceof Error?e.name:'Error')
  if(isApi)return json({error:message},status)
  return response(shell('/',String(status),`<section class="wrap block error"><div class="eyebrow">Error ${status}</div><h1>${esc(message)}</h1><a class="btn" href="/">Return home</a></section>`,undefined,true),undefined,status)
 }
}
