import assert from 'node:assert/strict'
import { handle } from '../lib/http.ts'
import { examples } from '../lib/examples.ts'

// Called against an isolated Supabase project or a test-only transport double.
export async function scenario(email,password){
 const origin=process.env.SITE_URL
 let cookie='',last=null
 const id=crypto.randomUUID()
 const send=async(path,data,status=200,publicRead=false)=>{
  const headers={origin,'x-strikepoint':'editor'}
  if(!publicRead)headers.cookie=cookie
  const file=data instanceof FormData
  if(data&&!file)headers['content-type']='application/json'
  const r=await handle(new Request(origin+path,{method:data?'POST':'GET',headers,body:file?data:JSON.stringify(data)}))
  assert.equal(r.status,status,path+' returned '+r.status)
  if(r.headers.has('set-cookie')){
   const s=r.headers.get('set-cookie')
   assert.match(s,/HttpOnly; SameSite=Strict/)
   cookie=s.split(';')[0]
  }
  return r
 }
 const doc=structuredClone(examples[0].doc)
 doc.title='Synthetic workflow check '+id
 doc.date='';doc.revision=''
 doc.example=true;doc.featured=false
 let version=0
 const save=async(action)=>{
  const res=await send('/api/commit',{id,version,action,doc})
  last=await res.json()
  assert.equal(last.version,++version)
 }
 await send('/api/login',{email,password})
 try{
  assert.match(await (await send('/admin')).text(),/id="workspace"/)
  const preview=await (await send('/api/preview',{id,doc})).json()
  assert.ok(preview.html.includes(id))
  const form=new FormData()
  form.set('id',id);form.set('file',new File(['synthetic test file'],'example.txt',{type:'text/plain'}))
  const asset=await (await send('/api/upload',form)).json()
  doc.files=[asset]
  const media='/media/'+asset.key
  await send(media,undefined,404,true)
  await save('save')
  const path='/research/'+last.code.toLowerCase()
  await send(path,undefined,404,true)
  await save('publish')
  assert.equal(await (await send(media,undefined,200,true)).text(),'synthetic test file')
  assert.ok((await (await send(path,undefined,200,true)).text()).includes(id))
  await send('/api/commit',{id,version:1,action:'save',doc},409)
  doc.title='Pending edit '+id
  await save('save')
  assert.doesNotMatch(await (await send(path,undefined,200,true)).text(),/Pending edit/)
  await save('publish')
  assert.match(await (await send(path,undefined,200,true)).text(),/Pending edit/)
  await save('unpublish')
  await send(path,undefined,404,true)
  await send(media,undefined,404,true)
  await save('archive')
  assert.equal(last.archived,true)
  await save('restore')
  assert.equal(last.archived,false)
  await send(path,undefined,404,true)
  assert.ok((await (await send('/api/reports')).json()).some(x=>x.id===id))
 }finally{
  if(last&&!last.archived)await save('archive')
  await send('/api/logout',{})
  await send('/api/reports',undefined,401)
 }
}
