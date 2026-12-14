import test from 'node:test'
import assert from 'node:assert/strict'
import {home} from '../lib/pages.ts'
import {examples} from '../lib/examples.ts'
import {readFile} from 'node:fs/promises'

function report(n,featured=false){
 return {...examples[0],id:crypto.randomUUID(),code:'SP-2026-00'+n,
 doc:{...examples[0].doc,featured,example:false,title:'Lab note '+n}}
}
test('The homepage introduces Strikepoint before any research, including featured reports',()=>{
 for(const rows of [[],examples,[report(1,true),...examples]]){
  const page=home(rows)
  assert.equal(page.match(/<h1\b/g)?.length,1)
  const intro=page.split('class="mission"')[1].split('</section>')[0]
  assert.match(intro,/<h1[^>]*>Independent threat research/)
  assert.match(intro,/Strikepoint Security is a cybersecurity research organization/)
  assert.match(intro,/href="\/about"/)
  if(rows.length)assert.ok(page.indexOf('class="lead-story"')>page.indexOf('class="mission"'))
 }
})
test('Real research takes precedence over bundled training reports',()=>{
 const releases=[report(1),report(2,true),...examples]
 const page=home(releases)
 const lead=page.split('class="lead-story"')[1].split('</section>')[0]
 assert.match(lead,/Lab note 2/)
 assert.doesNotMatch(lead,/Example report|sp-ex-/)
 const recent=page.split('class="block recent"')[1].split('</section>')[0]
 assert.match(recent,/Lab note 1/)
 assert.doesNotMatch(recent,/Lab note 2/)
 assert.match(home([report(1),...examples]),/<h2><a href="\/research\/sp-2026-001">Lab note 1/)
})
test('The empty research site keeps its lab introduction and research navigation',()=>{
 const html=home([])
 assert.doesNotMatch(html,/sp-ex-|lead-story|globe\.webp/)
 assert.match(html,/<h2>Strikepoint Labs<\/h2>/)
 for(const path of ['/labs','/research','/intelligence','/hunting','/about'])assert.ok(html.includes('href="'+path+'"'))
})
test('Editorial cover series has matching WebP artwork, topic metadata and example labels',async()=>{
 const page=home(examples)
 assert.match(page,/Network traffic<\/span>/)
 assert.match(page,/Featured research<span>Example report/)
 assert.equal((page.match(/class="example"/g)||[]).length,3)
 for(const {doc} of examples){
  assert.ok(page.includes('/art/'+doc.art+'.webp'))
  const bytes=await readFile('public/art/'+doc.art+'.webp')
  assert.equal(bytes.toString('ascii',8,12),'WEBP')
  assert.ok(bytes.length<350000)
 }
})
