// Produce a self-contained read-only tour with only the built-in examples.
// The live environment and database are never consulted by this script.
import {readFile,writeFile} from 'node:fs/promises'
import {examples} from '../lib/examples.ts'
import {link} from '../lib/domain.ts'
import {dataset} from '../lib/render.ts'
import {home,research,hunting,labs,intelligence,about,projects} from '../lib/pages.ts'
import {administration} from '../lib/admin.ts'

process.env.SITE_URL='https://strikepointsec.com'
process.env.CONTACT_EMAIL='research@strikepointsec.com'
delete process.env.SUPABASE_URL
delete process.env.SUPABASE_PUBLISHABLE_KEY
delete process.env.REFERENCE_HOSTS
const {reportPage}=await import('../lib/pages.ts')
const css=(await readFile('public/ui.css','utf8'))+'\n'+await readFile('public/site.css','utf8')+'\n'+await readFile('public/team.css','utf8')
const script=await readFile('public/site.js','utf8')
const body=html=>html.split('<main id="main">')[1].split('</main>')[0]
const pages={'/':home(examples),'/research':research(examples,new URLSearchParams()),'/hunting':hunting(examples),'/labs':labs(examples),'/intelligence':intelligence(examples),'/about':about(),'/projects':projects(examples,new URLSearchParams()),'/admin':administration(false)}
for(const p of examples)pages[link(p)]=reportPage(p,examples)
let start=pages['/']
 .replace(/<link [^>]*>|<script [^>]*><\/script>/g,'').replace('</head>','<style>'+css+'</style></head>')
 .replace('Editor sign in','Publishing setup').replace('© ','Offline preview · © ')
 .replace('Strikepoint Security — Cyber Threat Research Labs','Strikepoint Security — Offline preview')
 .replace('</body></html>','')
const records=examples.map(p=>({url:link(p),type:p.doc.type,category:p.doc.category,tag:p.doc.tags,tech:p.doc.techniques.map(t=>t.id),text:[p.code,p.doc.title,p.doc.author,p.doc.summary,p.doc.body,p.doc.tags.join(' '),p.doc.category,p.doc.type,p.doc.techniques.map(t=>t.id+' '+t.name).join(' '),p.doc.iocs.map(i=>i.value).join(' ')].join(' ').toLowerCase()}))
const templates=Object.entries(pages).map(([path,html])=>'<template data-route="'+path+'">'+body(html)+'</template>').join('')
const art={}
for(const name of ['mark.svg',...['network','cloud','osint','phishing','detection'].map(k=>'art/'+k+'.webp')]){
 const uri='data:'+(name.endsWith('svg')?'image/svg+xml':'image/webp')+';base64,'+(await readFile('public/'+name)).toString('base64')
 art['/'+name]=uri
}
const feed='data:application/rss+xml;base64,'+Buffer.from('<rss version="2.0"><channel><title>Strikepoint Security</title><link>https://strikepointsec.com/</link><description>Examples are excluded from the live feed.</description></channel></rss>').toString('base64')
let html=(start+templates).replaceAll('href="/feed.xml"','download="feed.xml" href="'+feed+'"')
for(const p of examples.filter(p=>p.doc.iocs.length)){
 for(const ext of ['csv','json']){
  const name=p.code.toLowerCase()+'.'+ext
  const data=Buffer.from(dataset([p],ext==='csv')).toString('base64')
  html=html.replaceAll('href="/data/'+name+'" download','href="data:application/octet-stream;base64,'+data+'" download="'+name+'"')
 }
}
html=html.replaceAll('/mark.svg?v=3','/mark.svg').replace(/src="\/(mark\.svg|art\/\w+\.webp)"/g,(_,name)=>'data-image="/'+name+'"')
// Keep the landing page readable when a previewer suppresses scripts.
// Reuse its embedded artwork on the other routes to keep the file small.
const firstTemplate=html.indexOf('<template data-route=')
const remaining={...art}
html=html.replace(/data-image="([^"]+)"/g,(match,key,offset)=>{
 if(offset>=firstTemplate)return match
 delete remaining[key]
 return match+' src="'+art[key]+'"'
})
html+='<script>const images='+JSON.stringify(remaining)+';for(const img of document.querySelectorAll("img[data-image]"))images[img.dataset.image]=img.getAttribute("src");const index='+JSON.stringify(records).replaceAll('<','\\u003c')+';\n'+script+`
function route(){
 const url=new URL(location.hash.slice(1)||'/','https://strikepointsec.com')
 const path=url.pathname
 const view=Array.from(document.querySelectorAll('template')).find(t=>t.dataset.route===path)
 if(!view)return
 const pane=document.querySelector('main')
 pane.replaceChildren(view.content.cloneNode(true))
 document.querySelectorAll('[data-image]').forEach(el=>el.src=images[el.dataset.image])
 document.querySelectorAll('#main-nav a').forEach(a=>{
  if(path===a.getAttribute('href')||(path.startsWith('/research/')&&a.getAttribute('href')==='/research'))a.setAttribute('aria-current','page')
  else a.removeAttribute('aria-current')
 })
 document.querySelector('#main-nav').classList.remove('open')
 menu.setAttribute('aria-expanded','false')
 const f=document.querySelector('form.filters')
 if(f&&url.search){
  const p=url.searchParams
  for(const [k,v] of p)if(f.elements.namedItem(k))f.elements.namedItem(k).value=v
  const feature=pane.querySelector('.rows')
  if(feature){feature.previousElementSibling.remove();feature.remove()}
  let count=0
  for(const a of pane.querySelectorAll('.card')){
   const r=index.find(x=>x.url===a.getAttribute('href'))
   const ok=['type','category'].every(k=>!p.get(k)||r[k]===p.get(k))&&['tag','tech'].every(k=>!p.get(k)||r[k].includes(p.get(k)))&&(p.get('q')||'').toLowerCase().split(/ +/).every(k=>r.text.includes(k))
   if(!ok)a.remove();else count++
  }
  pane.querySelector('.sectionhead h2').textContent='Search results ('+count+')'
  if(!count)pane.querySelector('.cards').textContent='No matching publications.'
 }
 if(url.hash)document.getElementById(url.hash.slice(1))?.scrollIntoView()
 else window.scrollTo(0,0)
}
function go(s){if(location.hash==='#'+s)route();else location.hash=s}
document.addEventListener('click',e=>{
 const a=e.target.closest('a')
 if(!a)return
 const href=a.getAttribute('href')
 if(href.startsWith('/')){e.preventDefault();go(href)}
 else if(href.startsWith('#')){e.preventDefault();const dest=document.getElementById(href.slice(1));if(dest)dest.scrollIntoView()}
})
document.addEventListener('submit',e=>{
 e.preventDefault();document.querySelector('dialog[open]')?.close()
 go('/research?'+new URLSearchParams(new FormData(e.target)))
})
window.addEventListener('hashchange',route)
route()
</script></body></html>`
await writeFile(process.argv[2]||'Strikepoint-Preview.html',html)
