import test from 'node:test'
import assert from 'node:assert/strict'
import {scenario} from './scenario.mjs'
import {handle} from '../lib/http.ts'

test('HTTP contract with isolated Supabase test double • full editorial lifecycle',async t=>{
 process.env.SITE_URL='https://site.invalid'
 process.env.SUPABASE_URL='https://project.invalid'
 process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test'
 let row,live
 const files=new Map()
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const path=new URL(url).pathname,authorized=init.headers.get('authorization')==='Bearer editor'
  assert.equal(init.headers.get('apikey'),'sb_publishable_test')
  const json=(o,status=200)=>Response.json(o,{status})
  if(path==='/auth/v1/token')return json({access_token:'editor',expires_in:3600})
  if(path.endsWith('sp_claim')||path.endsWith('sp_is_editor'))return json(authorized)
  if(path.endsWith('sp_directory'))return json({people:[]})
  if(path.endsWith('sp_publications'))return json(live?[live]:[])
  if(path.startsWith('/storage/v1/object/sp-research/')){
   const key=path.slice('/storage/v1/object/sp-research/'.length)
   if(authorized&&init.method==='POST'){files.set(key,init.body);return json({})}
   return authorized||live?.doc.files.some(f=>f.key===key)?new Response(files.get(key)):json({},404)
  }
  if(!authorized)return json({},403)
  if(path.endsWith('/logout'))return json({})
  if(path.endsWith('sp_reports'))return json(row?[row]:[])
  if(path.endsWith('sp_commit')){
   const {p_id:id,p_version:version,p_action:action,p_doc:doc}=JSON.parse(init.body)
   if(version!==(row?.version||0))return json({},409)
   const now=new Date().toISOString()
   row={id,doc,version:version+1,code:'SP-2026-001',archived:action==='archive',live_version:row?.live_version||null,saved_at:now}
   if(action==='publish'){
    row.live_version=row.version;live={id,code:row.code,doc,published_at:now,revised_at:now}
   }
   if(['archive','restore','unpublish'].includes(action)){live=null;row.live_version=null}
   return json(row)
  }
  throw Error('Unexpected service request')
 })
 const rejected=await handle(new Request(process.env.SITE_URL+'/api/reports',{headers:{cookie:'__Host-sp-session=outsider'}}))
 assert.equal(rejected.status,403)
 await scenario('editor@example.org','test-only')
 assert.equal(row.archived,true)
 assert.equal(live,null)
})
