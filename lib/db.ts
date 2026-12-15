import {Problem,insist,published,type Publication,type Working,type command} from './domain.ts'
import {examples} from './examples.ts'

export function origin(){
 const fallback=process.env.VERCEL_ENV==='production'?'https://www.strikepointsec.com':
  process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3000'
 return new URL(process.env.SITE_URL||fallback).origin
}
export const configured=()=>!!(process.env.SUPABASE_URL&&process.env.SUPABASE_PUBLISHABLE_KEY)
export const showExamples=()=>process.env.VERCEL_ENV!=='production'&&!configured()&&process.env.SHOW_EXAMPLES!=='false'
export function cookie(token='',seconds=0){
 const secure=origin().startsWith('https:')
 return (secure?'__Host-':'')+'sp-session='+token+'; HttpOnly; SameSite=Strict; Path=/; Max-Age='+seconds+(secure?'; Secure':'')
}
export function session(req:Request){
 const name=(origin().startsWith('https:')?'__Host-':'')+'sp-session='
 return req.headers.get('cookie')?.split(';').map(x=>x.trim()).find(x=>x.startsWith(name))?.slice(name.length)||''
}
async function backend(path:string,token='',init:RequestInit={}){
 insist(configured(),'Connect Supabase to enable the editorial workspace.',503)
 const url=new URL(process.env.SUPABASE_URL!)
 insist(url.protocol==='https:'||['localhost','127.0.0.1'].includes(url.hostname),'Check database configuration.',503)
 const key=process.env.SUPABASE_PUBLISHABLE_KEY!
 insist(!key.startsWith('sb_secret_'),'Use a publishable key.',503)
 if(key.startsWith('eyJ'))insist(JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString()).role==='anon','Use an anonymous key.',503)
 const h=new Headers(init.headers)
 h.set('apikey',key)
 if(token||key.startsWith('eyJ'))h.set('Authorization','Bearer '+(token||key))
 const res=await fetch(url.origin+path,{...init,headers:h,cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!res.ok){
  if(res.status===429)throw new Problem('Too many requests. Wait before retrying.',429)
  if(path.includes('/auth/v1/token'))throw new Problem('Sign-in failed. Check your account and password.',401)
  if(path.includes('/storage/')&&init.method!=='POST')throw new Problem('File not found.',404)
  if(res.status===401||res.status===403)throw new Problem('Sign in with an authorized editor account.',401)
  if(res.status===409&&path.endsWith('sp_manage'))throw new Problem('That member or profile address already exists.',409)
  if(res.status===409)throw new Problem('A newer version exists. Export your edits before reloading.',409)
  if(res.status===422)throw new Problem('An attachment is missing. Remove it or upload it again.',422)
  throw new Problem('The data service could not complete this request. Check the migration and configuration.',503)
 }
 return res
}
function post(payload:unknown){return {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}}
export async function requireEditor(token:string){
 insist(token&&token.length<=6500,'Sign in to continue.',401)
 const result=await backend('/rest/v1/rpc/sp_is_editor',token,post({}))
 insist(await result.json()===true,'Sign in with an authorized editor account.',403)
}
export async function login(email:string,password:string){
 const result=await backend('/auth/v1/token?grant_type=password','',post({email,password}))
 const {access_token,expires_in}=await result.json()
 const member=await rpc('sp_claim',access_token)
 insist(member===true,'This account has no active invitation.',403)
 return cookie(access_token,Math.min(expires_in,3600))
}
export async function logout(token:string){
 if(token)await backend('/auth/v1/logout?scope=local',token,{method:'POST'}).catch(()=>null)
}
async function list<T>(path:string,token=''){
 let start=0
 const all:T[]=[]
 while(true){
  const page:T[]=await (await backend('/rest/v1/'+path+'&limit=100&offset='+start,token)).json()
  if(!page.length)break
  all.push(...page)
  if(page.length<100)break
  start+=page.length
 }
 return all
}
export async function publications(){
 let rows:Publication[]=[]
 const some=process.env.SUPABASE_URL||process.env.SUPABASE_PUBLISHABLE_KEY
 if(some&&!configured())throw new Problem('Incomplete database configuration.',503)
 if(configured())rows=await list<Publication>('sp_publications?select=*&order=published_at.desc,code.desc')
 if(showExamples())rows.push(...examples)
 return rows.sort((a,b)=>Number(a.doc.example)-Number(b.doc.example)||published(b).localeCompare(published(a)))
}
export const drafts=(token:string)=>list<Working>('sp_reports?select=*&order=saved_at.desc,code.desc',token)
export async function commit(token:string,payload:ReturnType<typeof command>):Promise<Working>{
 return (await backend('/rest/v1/rpc/sp_commit',token,post(payload))).json()
}
const bucket='/storage/v1/object/sp-research/'
export async function upload(token:string,key:string,mime:string,data:Uint8Array){
 await backend(bucket+key,token,{method:'POST',headers:{'Content-Type':mime,'cache-control':'max-age=0','x-upsert':'false'},body:new Blob([new Uint8Array(data)],{type:mime})})
}
export async function download(token:string,key:string){
 return backend(bucket+key,token)
}

export type Person={slug:string,name:string,profile:Record<string,string>}
export type Directory={people:Person[],contact?:string,intro?:string}
export async function rpc(name:string,token='',args:unknown={}){
 return (await backend('/rest/v1/rpc/'+name,token,post(args))).json()
}
export async function directory():Promise<Directory>{
 return configured()?rpc('sp_directory'):{people:[]}
}
export async function workspace(token:string){
 const w=await rpc('sp_workspace',token)
 insist(w?.me?.slug,'Sign in with an active account.',403)
 return {...w,linksEnabled:!!process.env.SUPABASE_SECRET_KEY}
}
function input(value:unknown,n:number,required=false){
 const s=typeof value==='string'?value.trim():''
 insist(s.length<=n&&(!required||s)&&!/[\x00-\x08\x0b-\x1f\u202a-\u202e]/.test(s),'Check the form and required fields.')
 return s
}
export async function manage(token:string,d:Record<string,unknown>){
 const op=input(d.op,20,true),slug=input(d.slug,64),level=input(d.level,20)
 const w=await workspace(token)
 if(op==='profile'){
  const profile={role:input(d.role,80),specialty:input(d.specialty,180),bio:input(d.bio,1200),github:input(d.github,39),linkedin:input(d.linkedin,100),avatar:input(d.avatar,100)}
  insist(/^[a-z\d-]*$/i.test(profile.github)&&/^[\w-]*$/.test(profile.linkedin),'Enter a GitHub username and LinkedIn profile handle, without URLs.')
  await rpc('sp_manage',token,{op,data:{name:input(d.name,80,true),profile}})
 }else{
  insist(w.me.level==='administrator','Administrator access required.',403)
  if(op==='settings'){
   const contact=input(d.contact,254)
   insist(!contact||/^[\w.+-]+@[\w.-]+\.[a-z]{2,}$/i.test(contact),'Check the public contact address.')
   await rpc('sp_manage',token,{op,data:{...w.settings,contact,intro:input(d.intro,480)}})
  }else{
   insist(/^[a-z0-9][a-z0-9-]{1,63}$/.test(slug)&&slug!==w.me.slug,'Choose a different member or profile address.')
   if(op==='cancel')await rpc('sp_manage',token,{op,data:{slug}})
   else if(op==='link'){
    insist(w.linksEnabled,'The server is not configured for setup links.',503)
    const code=await rpc('sp_setup_link',token,{target:slug})
    return {link:origin()+'/admin#setup='+code}
   }else{
    insist(['administrator','researcher','contributor','disabled'].includes(level),'Invalid role.')
    if(op==='role')await rpc('sp_manage',token,{op,data:{slug,level}})
    else{
     const email=input(d.email,254,true).toLowerCase()
     insist(op==='invite'&&level!=='disabled'&&/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),'Check the email and permissions.')
     await rpc('sp_manage',token,{op,data:{slug,level,email,name:input(d.name,80,true),listed:false}})
    }
   }
  }
 }
 return workspace(token)
}
// Never expose a generic privileged request method. Only redeem an issued invitation
// and create that exact new user. An existing account cannot have its password reset here.
export async function activate(d:Record<string,unknown>){
 const key=process.env.SUPABASE_SECRET_KEY
 insist(configured()&&key?.startsWith('sb_secret_'),'Setup links are unavailable.',503)
 const code=input(d.code,64,true),address=input(d.email,254,true).toLowerCase(),password=d.password
 insist(/^[\da-f]{64}$/.test(code)&&typeof password==='string'&&password.length>=12&&password.length<=128,'Use a valid setup link and a password of 12–128 characters.')
 const url=new URL(process.env.SUPABASE_URL!)
 insist(url.protocol==='https:','Secure service required.',503)
 const send=(path:string,payload:unknown)=>fetch(url.origin+path,{...post(payload),cache:'no-store',redirect:'error',
  headers:{'Content-Type':'application/json',apikey:key!},signal:AbortSignal.timeout(12000)})
 const result=await send('/rest/v1/rpc/sp_take_invite',{code,address})
 insist(result.ok,'Invitation service unavailable.',503)
 const email=await result.json()
 insist(email&&email===address,'This link has expired, was used, or does not match your email.',403)
 const auth=await send('/auth/v1/admin/users',{email,password,email_confirm:true})
 insist(auth.ok,'Could not create a new account. For an existing account, sign in normally. Otherwise ask for a fresh setup link.',422)
 return login(email,password)
}
