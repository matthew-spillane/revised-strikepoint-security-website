import {test} from 'node:test'
import assert from 'node:assert/strict'
import {githubPath,github,ghCookie} from '../lib/github.ts'
import {repository,validate,link} from '../lib/domain.ts'
import {examples} from '../lib/examples.ts'
import {blank,exportText,importText} from '../public/model.js'
import {about,projects,researcher,reportPage} from '../lib/pages.ts'
import {handle} from '../lib/http.ts'

delete process.env.SITE_URL
const slug='test-author',person={slug,name:'Test Author',profile:{role:'Researcher',bio:'<script>test()</script>',github:'editor',linkedin:'tester'}}
const project={...examples[0],doc:{...examples[0].doc,...blank('Project'),title:'Field notes',summary:'A lab project',body:'## Overview\nAn example.',author:person.name,authors:[person],tools:'Python',repository:'sample/repo',projectStatus:'Active'}}
const info={repo:'owner/secret',file:'internal.md',private:true,sha:'b'.repeat(40)}
test('Public profiles, project routes, credits and safe links',()=>{
 const page=about({people:[person]})
 assert.match(page,/researchers\/test-author/)
 assert.ok(!page.includes('<script>test()'))
 assert.match(page,/linkedin.com\/in\/tester/)
 assert.ok(link(project).startsWith('/projects/'))
 assert.match(reportPage(project,[]),/href="\/researchers\/test-author"/)
 assert.match(reportPage(project,[]),/https:\/\/github.com\/sample\/repo/)
 assert.match(researcher(person,[project]),/Field notes/)
 assert.match(projects([project],new URLSearchParams('q=python')),/Field notes/)
 assert.doesNotMatch(projects([project],new URLSearchParams('q=absent')),/Field notes/)
})
test('Private provenance and ad hoc publication are guarded',()=>{
 const doc={...project.doc,sourceInfo:info}
 assert.throws(()=>validate(doc,true),/private source/)
 assert.throws(()=>validate({...doc,repository:info.repo,confirmPrivate:true},true),/private repository/)
 assert.equal(validate({...doc,confirmPrivate:true},true).tools,'Python')
 assert.equal(importText(exportText(doc)).repository,'sample/repo')
 assert.doesNotMatch(exportText(doc),/internal\.md|sourceInfo/)
})
test('GitHub inputs keep requests inside one repository',()=>{
 assert.equal(repository('https://github.com/owner/project/'),'owner/project')
 for(const s of ['https://evil.org/o/r','owner/..','owner/repo/contents','owner/a?x=y','owner/repo#hash','/owner/repo'])assert.throws(()=>repository(s))
 for(const s of ['../.env','/testing','a/./b','env/.env.prod','dir\\file','a//b'])assert.throws(()=>githubPath(s))
 assert.equal(githubPath('a b/test#1.md'),'a%20b/test%231.md')
})
test('Repository access is isolated per session and stage, pinned to a commit',async t=>{
 const token='one',cookie=ghCookie(token,'access:example',300)
 assert.doesNotMatch(cookie,/example/)
 const req=new Request('https://site.invalid',{headers:{cookie}})
 const sha='a'.repeat(40)
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  assert.equal(init.headers.Authorization,'Bearer example')
  assert.equal(new URL(url).hostname,'api.github.com')
  if(url.includes('commits?'))return Response.json([{sha}])
  if(url.includes('git/trees/'))return Response.json({tree:[{type:'blob',path:'README.md'}]})
  if(url.includes('readme?')){
   assert.ok(url.endsWith('ref='+sha))
   return Response.json({type:'file',encoding:'base64',size:5,content:'aGVsbG8=',path:'README.md'})
  }
  return Response.json({private:true,default_branch:'main',name:'repo'})
 })
 assert.equal((await github(req,'different',{op:'repos'})).data.connected,false)
 const m=(await github(req,token,{op:'inspect',repo:'sample/repo'})).data
 assert.deepEqual(m.files,['README.md'])
 assert.equal((await github(req,token,{op:'read',repo:m.repo,sha,file:''})).data.text,'hello')
})
const origin='https://site.invalid'
function request(path,data,cookie=''){
 return handle(new Request(origin+'/api/'+path,{method:'POST',headers:{origin,'x-strikepoint':'editor','content-type':'application/json',cookie},body:JSON.stringify(data)}))
}
test('No anonymous management, no arbitrary grants, setup can only create the matching approved email once',async t=>{
 process.env.SITE_URL=origin
 process.env.SUPABASE_URL='https://project.invalid'
 process.env.SUPABASE_PUBLISHABLE_KEY='sb_publishable_test'
 process.env.SUPABASE_SECRET_KEY='sb_secret_only_in_test'
 const data={email:'invitee@example.org',code:'c'.repeat(64),password:'test-only-passphrase'}
 let created=0,operations=0
 t.mock.method(globalThis,'fetch',async(url,init)=>{
  const path=new URL(url).pathname
  if(path.endsWith('sp_take_invite')||path.endsWith('/admin/users')){
   assert.equal(init.headers.apikey,process.env.SUPABASE_SECRET_KEY)
   if(path.endsWith('sp_take_invite'))return Response.json(!created&&JSON.parse(init.body).address===data.email?data.email:null)
   created++
   assert.equal(JSON.parse(init.body).email,data.email)
   return Response.json({id:'new-user'})
  }
  assert.equal(init.headers.get('apikey'),'sb_publishable_test')
  if(path.endsWith('sp_claim')||path.endsWith('sp_is_editor'))return Response.json(true)
  if(path.endsWith('sp_workspace'))return Response.json({me:{slug,level:'researcher'}})
  if(path.endsWith('sp_manage'))operations++
  return Response.json({access_token:'ok',expires_in:3600})
 })
 assert.equal((await request('manage',{})).status,401)
 assert.equal((await request('manage',{op:'role',slug:'other',level:'administrator'},'__Host-sp-session=abc')).status,403)
 assert.equal(operations,0)
 assert.equal((await request('activate',{...data,email:'other@example.org'})).status,403)
 const first=await request('activate',data)
 assert.equal(first.status,200)
 assert.match(first.headers.get('set-cookie'),/HttpOnly/)
 assert.doesNotMatch(await first.text(),/secret|password|access_token/)
 assert.equal((await request('activate',data)).status,403)
 assert.equal(created,1)
})
