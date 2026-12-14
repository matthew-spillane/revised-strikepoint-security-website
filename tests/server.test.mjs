import test from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createServer} from 'node:net'

test('Portable HTTP server delivers the public pages, assets, errors and feed', {timeout:20000},async t=>{
 const sock=createServer()
 sock.listen(0,'localhost')
 await once(sock,'listening')
 const {port}=sock.address()
 await new Promise(resolve=>sock.close(resolve))
 const url='http://localhost:'+port
 const child=spawn(process.execPath,['serve.mjs'],{env:{...process.env,PORT:String(port),SITE_URL:url,SHOW_EXAMPLES:'true',SUPABASE_URL:'',SUPABASE_PUBLISHABLE_KEY:''},stdio:['ignore','pipe','inherit'],windowsHide:true})
 t.after(()=>{child.kill()})
 await once(child.stdout,'data')
 for(const path of ['/','/about','/research','/hunting','/labs','/intelligence','/site.css','/ui.css','/art/phishing.webp','/site.js','/model.js','/mark.svg','/editor.js','/admin','/research/sp-ex-003','/data/sp-ex-001.json','/sitemap.xml','/feed.xml']){
  const r=await fetch(url+path)
  assert.equal(r.status,200,path)
  assert.ok((await r.arrayBuffer()).byteLength>70,path)
 }
 assert.equal((await fetch(url+'/api/reports')).status,401)
 assert.equal((await fetch(url+'/missing')).status,404)
 assert.equal((await fetch(url+'/api/commit',{method:'POST',body:'{}'})).status,403)
})
