import { isIP } from 'node:net'
import { template,types,categories,sections,confidence,artworks,tlps,indicators } from '../public/model.js'

export type Indicator={type:string,value:string,confidence:string,observed:string,source:string,notes:string}
export type Technique={id:string,name:string,notes:string}
export type Asset={key:string,name:string}
export const repoPattern=/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[\w.-]{1,100}$/
export function repository(value:unknown){
 const r=str(value,180,'GitHub repository',false).replace(/^https:\/\/github\.com\//i,'').replace(/\/$/,'')
 insist(!r||(repoPattern.test(r)&&!/^\.+$/.test(r.split('/')[1])),'Use a GitHub repository in owner/name format.')
 return r
}
export type Report={
 authors?:{name:string,slug:string}[],coauthors?:string[],review?:boolean,
 projectStatus?:string,tools?:string,repository?:string,sourceInfo?:{repo:string,sha:string,file:string,private:boolean},
 title:string,summary:string,author:string,body:string,type:string,category:string,
 tags:string[],sections:string[],confidence:string,tlp:string,featured:boolean,
 example:boolean,art:string,iocs:Indicator[],techniques:Technique[],files:Asset[],date:string,revision:string
}
export type Publication={id:string,code:string,doc:Report,published_at:string,revised_at:string}
export type Working={id:string,code:string,doc:Report,version:number,live_version:number|null,archived:boolean,saved_at:string}
export type Action='save'|'publish'|'unpublish'|'archive'|'restore'
export class Problem extends Error {
 status:number
 constructor(message:string,status=400){super(message);this.status=status}
}
export function insist(test:unknown,msg:string,status=400):asserts test {if(!test)throw new Problem(msg,status)}
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/
export function validKey(key:string){
 const [owner,file,...other]=key.split('/')
 return !other.length&&uuid.test(owner)&&uuid.test(file?.split('.')[0])&&/^[a-f0-9-]+\.(png|jpg|webp|csv|txt|json)$/.test(file)
}
export function asObject(v:unknown):Record<string,unknown>{
 insist(v&&typeof v==='object'&&!Array.isArray(v),'Expected an object.')
 return v as Record<string,unknown>
}
function str(x:unknown,max:number,label:string,required=true){
 insist(typeof x==='string'&&x.length<=max&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u202a-\u202e\u2066-\u2069]/.test(x)&&(!required||x.trim()),'Check '+label+' (up to '+max+' characters).')
 return x.trim()
}
function choice(x:unknown,allowed:string[],label:string){insist(typeof x==='string'&&allowed.includes(x),'Invalid '+label+'.');return x}
function array(x:unknown,max:number,label:string){insist(Array.isArray(x)&&x.length<=max,'Check '+label+' (limit '+max+').');return x as unknown[]}
function day(x:unknown,required=false){
 const s=str(x,10,'date',required)
 if(s)insist(/^\d{4}-\d{2}-\d{2}$/.test(s)&&!isNaN(Date.parse(s))&&new Date(s).toISOString().startsWith(s)&&s<=new Date().toISOString().slice(0,10),'Use a valid date no later than today, in UTC.')
 return s
}
function checkIndicator(x:unknown,publish:boolean):Indicator{
 const o=asObject(x),type=choice(o.type,indicators,'indicator type')
 const value=str(o.value,1500,'indicator',publish)
 if(value&&publish){
  const n:Record<string,number>={MD5:32,'SHA-1':40,'SHA-256':64,'SHA-512':128}
  let ok=false
  if(type==='Domain')ok=value.length<=253&&/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/i.test(value)
  else if(type==='URL'){try{const u=new URL(value);ok=/^https?:\/\/\S+$/i.test(value)&&!u.username&&!u.password}catch{}}
  else if(type.startsWith('IP'))ok=isIP(value)===Number(type.at(-1))&&!value.includes('%')
  else ok=value.length===n[type]&&/^[0-9a-f]+$/i.test(value)
  insist(ok,'Invalid '+type+' indicator. Enter the original value without defanging.')
 }
 return {type,value,confidence:choice(o.confidence,confidence,'confidence'),observed:day(o.observed,publish),source:str(o.source,200,'indicator source',publish),notes:str(o.notes,500,'notes',false)}
}
export function validate(raw:unknown,publish=false,id=''):Report{
 const v=asObject(raw),tlp=choice(v.tlp,tlps,'TLP')
 insist(!publish||tlp==='TLP:CLEAR','Only TLP:CLEAR reports may be published.')
 const date=day(v.date),revision=day(v.revision)
 insist(!revision||(date&&revision>=date),'Set a publication date before or on the revision date.')
 const body=str(v.body,160000,'Markdown',publish)
 const files=array(v.files,30,'files').map(f=>{
  const o=asObject(f),key=str(o.key,100,'file key')
  insist(validKey(key)&&key.startsWith(id+'/'),'File belongs to another report. Reattach it to this draft.')
  return {key,name:str(o.name,110,'filename')}
 })
 insist(new Set(files.map(f=>f.key)).size===files.length,'Duplicate attachment.')
 if(publish){
  const instructions=new Set(types.flatMap(t=>template(t).split('\n').filter((x:string)=>x.startsWith('['))))
  insist(!body.split('\n').some(line=>instructions.has(line.trim())),'Replace all template instructions or delete unused sections before publishing.')
  for(const m of body.matchAll(/!\[[^\]]*\]\(([^)\s]+)/g))insist(files.some(f=>'/media/'+f.key===m[1]&&/\.(png|jpg|webp)$/.test(f.key)),'Reattach each image with the image upload control.')
 }
 const extra:Partial<Report>={}
 if(v.coauthors!==undefined)extra.coauthors=[...new Set(array(v.coauthors,10,'co-authors').map(x=>str(x,64,'profile')))]
 if(v.review!==undefined)extra.review=v.review===true
 if(v.projectStatus!==undefined)extra.projectStatus=choice(v.projectStatus,['Active','Completed','Experimental','Maintained','Retired'],'project status')
 if(v.repository!==undefined)extra.repository=repository(v.repository)
 if(v.tools!==undefined)extra.tools=str(v.tools,260,'technology stack',false)
 if(v.sourceInfo){
  const s=asObject(v.sourceInfo)
  insist(typeof s.sha==='string'&&/^[0-9a-f]{40}$/.test(s.sha),'Invalid source version.')
  extra.sourceInfo={repo:repository(s.repo),sha:s.sha,file:str(s.file,500,'source path',false),private:s.private===true}
  if(extra.sourceInfo.private){
   insist(!extra.repository||extra.repository.toLowerCase()!==extra.sourceInfo.repo.toLowerCase(),'Remove the private repository link.')
   if(publish)insist(v.confirmPrivate===true,'Review private source material before public release.')
  }
 }
 return {...extra,title:str(v.title,160,'title',publish),summary:str(v.summary,440,'summary',publish),author:str(v.author,920,'author',publish),body,date,revision,files,tlp,
  type:choice(v.type,types,'research type'),category:choice(v.category,categories,'category'),art:choice(v.art,artworks,'cover'),
  confidence:choice(v.confidence,confidence,'confidence'),featured:v.featured===true,example:v.example===true,
  tags:[...new Set(array(v.tags,20,'tags').map(t=>str(t,40,'tag')))],
  sections:[...new Set(array(v.sections,4,'sections').map(s=>choice(s,sections,'section')))],
  iocs:array(v.iocs,500,'indicators').map(o=>checkIndicator(o,publish)),
  techniques:array(v.techniques,60,'techniques').map(t=>{
   const o=asObject(t),tid=str(o.id,9,'technique ID',publish).toUpperCase()
   insist(!publish||!tid||/^T\d{4}(\.\d{3})?$/.test(tid),'Use an ATT&CK ID such as T1566.002.')
   return {id:tid,name:str(o.name,120,'technique name',publish),notes:str(o.notes,440,'technique evidence',publish)}
  })}
}
export function command(value:unknown){
 const o=asObject(value),id=str(o.id,36,'report ID')
 insist(uuid.test(id)&&typeof o.version==='number'&&Number.isSafeInteger(o.version)&&o.version>=0,'Invalid report or version.')
 const action=choice(o.action,['save','publish','unpublish','archive','restore'],'operation') as Action
 insist(o.version>0||['save','publish'].includes(action),'Save this report first.')
 return {p_id:id,p_version:o.version,p_action:action,p_doc:validate(o.doc,action==='publish',id)}
}
export const link=(p:Publication)=>(p.doc.type==='Project'?'/projects/':'/research/')+p.code.toLowerCase()
export const published=(p:Publication)=>p.doc.date||p.published_at.slice(0,10)
export const revised=(p:Publication)=>p.doc.revision||p.revised_at.slice(0,10)
export function isIn(d:Report,section:string){
 return d.sections.includes(section)||(section==='Threat Intelligence'&&!!d.iocs.length)||
 (section==='Threat Hunting'&&['Threat hunt','Detection engineering'].includes(d.type))||
 (section==='Strikepoint Labs'&&['Digital forensics','Honeypot research'].includes(d.type))||
 (section==='Investigations'&&['Phishing investigation','Infrastructure analysis','Digital forensics','Malware analysis'].includes(d.type))
}
