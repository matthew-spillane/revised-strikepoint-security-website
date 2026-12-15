import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { handle } from '../lib/http.ts'
import { article, dataset, defang, markdown } from '../lib/render.ts'
import { validate, command, validKey } from '../lib/domain.ts'
import { checkFile } from '../lib/files.ts'
import { examples } from '../lib/examples.ts'
import { types, template, blank, exportText, importText } from '../public/model.js'

delete process.env.SUPABASE_URL
delete process.env.SUPABASE_PUBLISHABLE_KEY
process.env.SITE_URL='http://localhost:3000'
process.env.SHOW_EXAMPLES='true'
const id=crypto.randomUUID()
const pub=examples[0],doc=pub.doc
const get=(path,init)=>handle(new Request(process.env.SITE_URL+path,init))
test('All sections, all examples, default login and errors',async()=>{
 for(const path of ['/','/research','/intelligence','/hunting','/labs','/about','/admin',...examples.map(p=>'/research/'+p.code.toLowerCase())]){
  const r=await get(path)
  assert.equal(r.status,200,path)
  const html=await r.text()
  assert.match(html,/<!doctype html>/)
  assert.equal(html.includes('undefined'),false,path)
  assert.match(r.headers.get('content-security-policy'),/frame-ancestors 'none'/)
  if(path==='/admin')assert.match(html,/Publishing is disabled/)
 }
 assert.equal((await get('/research/missing')).status,404)
 assert.equal((await get('/unknown')).status,404)
})
test('All homepage asset references are packaged',async()=>{
 const html=await (await get('/')).text()
 for(const [,asset] of html.matchAll(/(?:src|href)="(\/[^"]+\.(?:js|webp|css|svg))"/g))assert.ok((await readFile('public'+asset)).length>0)
})
test('Filters by term, tag, category, type and ATT&CK',async()=>{
 for(const s of ['q=phishing','category=Phishing','tag=DNS','type=Phishing+investigation','tech=T1566.002']){
  const html=await (await get('/research?'+s)).text()
  assert.match(html,/Phishing Infrastructure Investigation/)
  assert.doesNotMatch(html,/WebRTC Network Traffic/)
 }
 assert.match(await (await get('/research?q=never-ever-match')).text(),/No matching/)
})
test('Demonstrations are labeled and excluded from operational outputs',async()=>{
 for(const p of examples){
  assert.match(article(p),/Example publication/)
  assert.deepEqual(validate(p.doc,true,p.id),p.doc)
 }
 assert.equal((await get('/data/indicators.json')).status,404)
 for(const path of ['/feed.xml','/sitemap.xml'])assert.doesNotMatch(await (await get(path)).text(),/sp-ex-/i)
 for(const format of ['csv','json']){
  const r=await get('/data/sp-ex-001.'+format)
  assert.match(r.headers.get('content-disposition'),/attachment/)
  assert.match(await r.text(),/portal\[\.\]example\[\.\]org/)
 }
})
test('Templates and Markdown export round-trip with evidence',()=>{
 assert.equal(types.length,10)
 assert.equal(template(types[0]).split('## ').length-1,18)
 for(const t of types)assert.ok(template(t).includes('## '))
 for(const p of examples)assert.deepEqual(importText(exportText(p.doc)),p.doc)
 assert.equal(importText('# Heading\n\n## Intro\nText').title,'Heading')
 assert.equal(importText('Notes without a title').body,'Notes without a title')
})
test('Untrusted HTML, links, remote images, and diagram text are inert',()=>{
 const body=['<script>alert(1)</script>','[click](javascript:alert(1))','[MITRE](https://attack.mitre.org/)','[other](https://example.org/path)','![load](https://example.org/x)','```network\n<svg onload=alert(1)> -> Viewer\n```','```js\n"<script>"\n```'].join('\n\n')
 const html=markdown({...doc,body}).content
 assert.doesNotMatch(html,/<script|<svg onload|href="javascript|href="https:\/\/example|<img /i)
 assert.match(html,/href="https:\/\/attack.mitre.org\/"/)
 assert.match(html,/example\[\.\]org/)
 assert.equal(defang('https://portal.example.org/a'),'hxxps[://]portal[.]example[.]org/a')
 assert.doesNotMatch(markdown({...doc,body,iocs:[{value:'attack.mitre.org',type:'Domain'}]}).content,/href=/)
})
test('Markdown sections and labels render accessibly',()=>{
 const html=article({...pub,doc:{...doc,body:'## Scope\n\n> [!CONFIRMED] Fixture\n\n> [!ASSESSMENT] Inference\n\n## Test\n\n```sql\nSELECT 1\n```'}})
 for(const item of ['section-1','section-2','Confirmed finding','Analytical assessment','data-copy','<details','class="keyword"','Table of contents'])assert.ok(html.includes(item),item)
})
test('Spreadsheet formula prefixes are quoted and broken',()=>{
 const csv=dataset([{...pub,doc:{...doc,iocs:[{...doc.iocs[0],notes:'=2+2',source:'@test'}]}}],true)
 assert.ok(csv.includes("'=2+2")&&csv.includes("'@test"))
})
test('Publish rejects incomplete, restricted and invalid documents',()=>{
 assert.equal(validate(blank()).title,'')
 for(const v of [{...doc,title:''},{...doc,tlp:'TLP:RED'},{...doc,revision:'2020-12-01'},{...doc,iocs:[{...doc.iocs[0],value:'http://bad'}]},{...doc,techniques:[{...doc.techniques[0],id:'xyz'}]},{...doc,body:template(types[0])}]){
  assert.throws(()=>validate(v,true,id))
 }
 assert.throws(()=>command({id,doc,action:'archive',version:0}))
 assert.throws(()=>command({id,doc,action:'remove',version:1}))
 assert.equal(command({id,doc,action:'save',version:0}).p_id,id)
})
test('Media paths and content validation',async()=>{
 const key=id+'/'+crypto.randomUUID()+'.png'
 assert.ok(validKey(key))
 assert.ok(!validKey('../file.txt'))
 assert.throws(()=>validate({...doc,files:[{key,name:'img.png'}]},true,crypto.randomUUID()))
 for(const file of [new File(['<svg/>'],'bad.png',{type:'image/png'}),new File(['=SUM(1)'],'bad.csv'),new File(['a'],'bad.json'),new File(['a'],'bad.exe'),new File(['x'.repeat(3145729)],'big.txt')]){
  await assert.rejects(checkFile(file))
 }
 assert.equal((await checkFile(new File(['{"a":1}'],'safe.json'))).ext,'json')
 assert.equal((await checkFile(new File([await readFile('public/art/cloud.webp')],'cloud.webp'))).ext,'webp')
})
test('Unauthorized and cross-site requests fail closed',async()=>{
 assert.equal((await get('/api/reports')).status,401)
 for(const route of ['commit','preview','upload']){
  const headers={'X-Strikepoint':'editor',Origin:'https://elsewhere.invalid'}
  assert.equal((await get('/api/'+route,{method:'POST',headers})).status,403)
  headers.Origin=process.env.SITE_URL
  assert.equal((await get('/api/'+route,{method:'POST',headers})).status,401)
 }
 assert.equal((await get('/api/signup',{method:'POST'})).status,403)
})
test('No publication fallback when example display is disabled',async()=>{
 process.env.SHOW_EXAMPLES='false'
 assert.equal((await get('/research/sp-ex-001')).status,404)
 assert.doesNotMatch(await (await get('/')).text(),/Phishing Infrastructure Investigation/)
 process.env.SHOW_EXAMPLES='true'
})
