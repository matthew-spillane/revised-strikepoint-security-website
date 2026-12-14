import {Problem,insist,published,type Publication,type Working,type command} from './domain.ts'
import {examples} from './examples.ts'

export function origin(){
 const fallback=process.env.VERCEL_ENV==='production'?'https://www.strikepointsec.com':
  process.env.VERCEL_URL?'https://'+process.env.VERCEL_URL:'http://localhost:3000'
 return new URL(process.env.SITE_URL||fallback).origin
}
export const configured=()=>!!(process.env.SUPABASE_URL&&process.env.SUPABASE_PUBLISHABLE_KEY)
export const showExamples=()=>process.env.SHOW_EXAMPLES==='true'||(!configured()&&process.env.SHOW_EXAMPLES!=='false')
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
 await requireEditor(access_token)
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
