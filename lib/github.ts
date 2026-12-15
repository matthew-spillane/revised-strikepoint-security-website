import {createCipheriv,createDecipheriv,createHash,randomBytes} from 'node:crypto'
import {insist,repository,uuid} from './domain.ts'
import {origin,workspace,upload} from './db.ts'
import {checkFile,mime} from './files.ts'

export function ghCookie(token:string,value='',seconds=0){
 const secure=origin().startsWith('https:')
 let data=''
 if(value){
  const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',createHash('sha256').update('github:'+token).digest(),iv)
  data=Buffer.concat([iv,cipher.update(value,'utf8'),cipher.final(),cipher.getAuthTag()]).toString('base64url')
 }
 return (secure?'__Host-':'')+'sp-github='+data+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+seconds+(secure?'; Secure':'')
}
function read(req:Request,token:string){
 try{
  const name=ghCookie(token).split('=')[0]+'='
  const encoded=req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name))?.slice(name.length)
  if(!encoded)return ''
  const b=Buffer.from(encoded,'base64url')
  const cipher=createDecipheriv('aes-256-gcm',createHash('sha256').update('github:'+token).digest(),b.subarray(0,12))
  cipher.setAuthTag(b.subarray(-16))
  return Buffer.concat([cipher.update(b.subarray(12,-16)),cipher.final()]).toString()
 }catch{return ''}
}
async function request(path:string,auth:string,params?:Record<string,string>){
 const r=await fetch((params?'https://github.com/login/':'https://api.github.com/')+path,{
  method:params?'POST':'GET',body:params?new URLSearchParams(params):undefined,cache:'no-store',redirect:'error',
  headers:{Accept:'application/json','User-Agent':'Strikepoint-Labs-Reader',...(auth?{Authorization:'Bearer '+auth}:{})},
  signal:AbortSignal.timeout(16000)})
 insist(r.ok,r.status===401?'Reconnect GitHub.':r.status===403?'GitHub denied access or reached its rate limit. Check the app installation.':'GitHub could not open that repository or file. Check the path and app permissions.',400)
 const stream=r.body!.getReader(),parts:Uint8Array[]=[]
 let n=0
 while(true){
  const {done,value}=await stream.read()
  if(done)break
  n+=value.length
  if(n>6000000){await stream.cancel();insist(false,'Response too large. Choose a smaller file.')}
  parts.push(value)
 }
 return JSON.parse(Buffer.concat(parts).toString())
}
export function githubPath(value:unknown){
 insist(typeof value==='string'&&value.length<=500&&!/[\\\x00-\x1f]/.test(value),'Invalid repository path.')
 if(!value)return ''
 const parts=value.split('/')
 insist(parts.every(p=>p&&p!=='.'&&p!=='..'&&!/^\.env(?:\.|$)/i.test(p)),'Choose a file inside the repository.')
 return parts.map(encodeURIComponent).join('/')
}
export async function github(req:Request,token:string,d:Record<string,unknown>):Promise<{data:unknown,cookie?:string}>{
 const raw=read(req,token),auth=raw.startsWith('access:')?raw.slice(7):''
 const op=d.op
 if(op==='disconnect')return {data:{},cookie:ghCookie(token)}
 if(op==='connect'||op==='poll'){
  const {settings}=await workspace(token)
  const client_id=settings.githubClient
  insist(typeof client_id==='string'&&/^[\w.-]{10,60}$/.test(client_id),'GitHub App not configured.')
  if(op==='connect'){
   const v=await request('device/code','',{client_id})
   insist(v.device_code&&v.user_code,'GitHub device login is unavailable. Check app settings.')
   return {data:{code:v.user_code,interval:v.interval},cookie:ghCookie(token,'pending:'+v.device_code,Math.min(v.expires_in,900))}
  }
  insist(raw.startsWith('pending:'),'Start connecting again.')
  const v=await request('oauth/access_token','',{client_id,device_code:raw.slice(8),grant_type:'urn:ietf:params:oauth:grant-type:device_code'})
  if(['authorization_pending','slow_down'].includes(v.error))return {data:{waiting:true,slower:v.error==='slow_down'}}
  insist(v.access_token,'GitHub authorization expired or was declined.')
  return {data:{connected:true},cookie:ghCookie(token,'access:'+v.access_token,Math.min(v.expires_in||3600,3600))}
 }
 if(op==='repos'){
  if(!auth)return {data:{connected:false,repos:[]}}
  const {installations}=await request('user/installations?per_page=100',auth)
  const repos:string[]=[]
  for(const ins of installations.slice(0,15)){
   for(let i=1;i<=10;i++){
    const page=await request('user/installations/'+Number(ins.id)+'/repositories?per_page=100&page='+i,auth)
    repos.push(...page.repositories.map((r:{full_name:string})=>r.full_name))
    if(page.repositories.length<100)break
   }
  }
  return {data:{connected:true,repos:repos.sort()}}
 }
 const repo=repository(d.repo)
 insist(repo&&['inspect','read','image'].includes(String(op)),'Choose a repository.')
 const prefix='repos/'+repo+'/'
 const meta=await request('repos/'+repo,auth)
 const priv=meta.private!==false||meta.visibility!=='public'
 const branch=encodeURIComponent(meta.default_branch)
 const sha=op==='inspect'?(await request(prefix+'commits?per_page=1&sha='+branch,auth))[0]?.sha:d.sha
 insist(typeof sha==='string'&&/^[a-f0-9]{40}$/.test(sha),'Choose a repository with a valid commit.')
 if(op==='inspect'){
  const entries=await request(prefix+'git/trees/'+sha+'?recursive=1',auth).catch(()=>null)
  const files=(entries?.tree||[]).filter((t:{type:string,path:string})=>t.type==='blob'&&/\.(md|markdown|png|jpg|jpeg|webp|py|go|rs|ts|jsx?|tsx|yaml|yml|sh|sql|txt|json|css|yara?|ps1|c|cpp|java|kql|spl)$/i.test(t.path)).slice(0,750).map((t:{path:string})=>t.path)
  return {data:{repo,sha,private:priv,files,description:String(meta.description||'').slice(0,440),language:meta.language||'',name:meta.name}}
 }
 const path=githubPath(d.file)
 const file=await request(prefix+(path?'contents/'+path:'readme')+'?ref='+sha,auth)
 insist(file.type==='file'&&file.encoding==='base64'&&file.size<=1048576,'Select a file up to 1 MiB.')
 const bytes=Buffer.from(file.content,'base64')
 if(op==='image'){
  insist(typeof d.id==='string'&&uuid.test(d.id)&&/\.(png|jpe?g|webp)$/i.test(file.name),'Choose a supported image.')
  const item=await checkFile(new File([new Uint8Array(bytes)],file.name))
  const key=d.id+'/'+crypto.randomUUID()+'.'+item.ext
  await upload(token,key,mime[item.ext],item.bytes)
  return {data:{key,name:item.name}}
 }
 insist(!bytes.includes(0)&&bytes.length<=160000,'Select a text file under 160 KB.')
 return {data:{text:bytes.toString('utf8'),file:file.path,private:priv}}
}
