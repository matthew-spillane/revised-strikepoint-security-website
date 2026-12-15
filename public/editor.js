import {githubPanel} from './github-panel.js'
import {blank,types,sections,categories,confidence,tlps,indicators,artworks,template,inserts,importText,exportText} from './model.js'

const $=s=>document.querySelector(s)
const esc=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
let timer
function notice(message,error=false){
 const el=$('#status')
 el.textContent=message;el.hidden=false;el.className=error?'failure':'success'
 clearTimeout(timer);timer=setTimeout(()=>el.hidden=true,error?12000:4000)
}
async function api(url,data,signal){
 const multipart=data instanceof FormData
 const res=await fetch('/api/'+url,{method:data?'POST':'GET',signal,headers:{'X-Strikepoint':'editor',...(!multipart&&data?{'Content-Type':'application/json'}:{})},body:multipart?data:JSON.stringify(data)})
 const result=await res.json().catch(()=>({error:'Request failed. Check your connection and file size.'}))
 if(!res.ok||result.error)throw Error(res.status===401&&!['login','activate'].includes(url)?'Session expired. Sign in at /admin in another tab, then retry. Export edits before leaving.':result.error)
 return result
}
if($('#login'))$('#login').onsubmit=async e=>{
 e.preventDefault()
 const f=e.currentTarget
 f.querySelector('button').disabled=true
 try{await api('login',Object.fromEntries(new FormData(f)));location.replace('/admin')}
 catch(e){notice(e.message,true);f.querySelector('button').disabled=false}
}
const root=$('#workspace')
let records=[],current=null,dirty=false,saving=false,previewTimer,previewController
const state=r=>r.archived?'Archived':r.live_version?(r.version===r.live_version?'Published':'Published · pending edits'):'Draft'
function leave(){return !saving&&(!dirty||confirm('Discard your unsaved changes?'))}
window.addEventListener('beforeunload',e=>{if(dirty||saving){e.preventDefault();e.returnValue=true}})
function options(values,selected){return values.map(v=>`<option ${selected===v?'selected':''} value="${esc(v)}">${esc(v)}</option>`).join('')}
const picker=(key,label,values,selected)=>`<label>${label}<select name="${key}">${options(values,selected)}</select></label>`
const input=(key,label,value,max=160,type='text')=>`<label>${label}<input name="${key}" type="${type}" value="${esc(value)}" maxlength="${max}"></label>`

if($('#login')&&/^#setup=[\da-f]{64}$/.test(location.hash)){
 const code=location.hash.slice(7)
 history.replaceState(null,'','/admin')
 const f=$('#login')
 $('.signin h1').textContent='Set your password'
 $('.signin p').textContent='Enter your invited email address and choose a password of at least 12 characters. This link works once.'
 f.querySelector('input[type=password]').autocomplete='new-password'
 f.querySelector('input[type=password]').minLength=12
 f.querySelector('button').textContent='Activate account'
 f.onsubmit=async e=>{
  e.preventDefault();f.querySelector('button').disabled=true
  try{await api('activate',{...Object.fromEntries(new FormData(f)),code});location.replace('/admin')}
  catch(e){notice(e.message,true);f.querySelector('button').disabled=false}
 }
}
let team,section='Overview'
const admin=()=>team.me.level==='administrator'
const owner=r=>r.owner_slug||team.me.slug
function credit(r){
 const slugs=[owner(r),...(r.doc.coauthors||[])]
 return slugs.map(s=>team.people.find(p=>p.slug===s)?.name||r.doc.authors?.find(p=>p.slug===s)?.name||s).join(', ')
}
function create(kind,templateBody=true){
 const doc=kind?blank(kind):blank()
 if(kind&&templateBody)doc.body=template(kind)
 openEditor({id:crypto.randomUUID(),version:0,code:'New report',doc,owner_slug:team.me.slug,archived:false,live_version:null})
}
function dashboard(page=section){
 current=null;dirty=false;previewController?.abort();clearTimeout(previewTimer)
 section=page
 const scopes={'Overview':r=>!r.archived,'My publications':r=>owner(r)===team.me.slug,'All publications':()=>true,
  'Projects':r=>r.doc.type==='Project','Drafts':r=>!r.archived&&r.version!==r.live_version,
  'In review':r=>r.review,'Collaborations':r=>r.doc.coauthors?.includes(team.me.slug)||owner(r)===team.me.slug&&r.doc.coauthors?.length}
 const groups=[Object.keys(scopes),['Media library','Templates','GitHub'],['My profile',...(admin()?['Team access','Site settings']:[])]]
 root.innerHTML=`<div class="workspace"><aside><b>${esc(team.me.name)}</b><p class="mono">${esc(team.me.level)}</p>
 <nav aria-label="Workspace">${groups.map(g=>`<div>${g.map(x=>`<button data-section="${x}" aria-pressed="${x===page}">${x}</button>`).join('')}</div>`).join('')}</nav></aside>
 <section id="panel"><div class="sectionhead"><h2>${page}</h2>${scopes[page]?`<button class="btn red" id="new">New ${page==='Projects'?'project':'publication'}</button>`:''}</div>
 <div id="content"></div></section></div>`
 const c=$('#content')
 root.querySelectorAll('[data-section]').forEach(b=>b.onclick=()=>{if(leave())dashboard(b.dataset.section)})
 if(page==='Templates'){
  c.innerHTML=`<div class="templates">${types.map(t=>`<button data-template="${esc(t)}"><b>${esc(t)} →</b><p>${esc(template(t).split('\n').filter(x=>x.startsWith('## ')).slice(0,3).map(s=>s.slice(3)).join(' · '))}</p></button>`).join('')}</div>`
  c.querySelectorAll('button').forEach(b=>b.onclick=()=>create(b.dataset.template))
  return
 }
 if(page==='Media library'){
  c.innerHTML=`<div class="templates">${records.flatMap(r=>r.doc.files.map(f=>`<a href="/media/${esc(f.key)}" target="_blank" rel="noopener">${/\.(png|jpg|webp)$/.test(f.key)?`<img loading="lazy" src="/media/${esc(f.key)}" alt="">`:''}${esc(f.name)}<p>${esc(r.code)} · ${esc(r.doc.title)}</p></a>`)).join('')||'<p>Files from your saved write-ups will appear here.</p>'}</div>`
  return
 }
 if(page==='GitHub'){
  c.innerHTML='<p>Choose a repository to start a project draft, or use the GitHub tab inside any write-up.</p><div class="stack" id="github"></div>'
  attachGithub(c.querySelector('#github'),null)
  return
 }
 if(!scopes[page])return settings(c,page)
 const pool=records.filter(scopes[page])
 c.innerHTML=`${page==='Overview'?`<div class="counts">${[['Published',records.filter(r=>r.live_version).length],['Drafts',records.filter(scopes.Drafts).length],['In review',records.filter(scopes['In review']).length]].map(([label,n])=>`<div><b>${n}</b> ${label}</div>`).join('')}</div><h3>Recent work</h3>`:''}
 <div class="actions"><input type="search" class="grow" placeholder="Title, author or report ID" aria-label="Search reports" id="query">
 <select id="filter" aria-label="Filter by status">${options(['All states','Draft','Published','Archived'],'All states')}</select>
 ${page!=='Projects'?`<select aria-label="Starting template" id="choose"><option value="">Blank Markdown</option>${options(types)}</select>`:''}</div><div id="records" class="rows"></div>`
 function show(){
  const result=pool.filter(r=>[r.code,r.doc.title,r.doc.author].join(' ').toLowerCase().includes($('#query').value.toLowerCase())&&($('#filter').value==='All states'||state(r).startsWith($('#filter').value)))
  $('#records').innerHTML=result.map(r=>`<button data-edit="${esc(r.id)}" class="w-full text-left"><span class="mono">${esc(r.code)}</span><div><h3>${esc(r.doc.title||'Untitled draft')}</h3><p>${esc(r.doc.author)} · ${esc(r.doc.type)} · v${r.version} · ${esc(new Date(r.saved_at).toLocaleDateString())}</p></div><span>${r.review?'In review':state(r)}</span></button>`).join('')||'<p class="empty">No matching write-ups in this view.</p>'
 }
 show();$('#query').oninput=show;$('#filter').onchange=show
 $('#records').onclick=e=>{const b=e.target.closest('[data-edit]');if(b)openEditor(structuredClone(records.find(r=>r.id===b.dataset.edit)))}
 $('#new').onclick=()=>create($('#choose')?.value|| (page==='Projects'?'Project':''))
}
function settings(c,page){
 const me=team.me,p=me.profile,s=team.settings
 const levels=['contributor','researcher','administrator']
 const area=(name,label,value,max)=>`<label>${label}<textarea rows="5" name="${name}" maxlength="${max}">${esc(value)}</textarea></label>`
 if(page==='My profile'){
  c.innerHTML=`<form class="stack" data-op="profile"><a class="crumb" target="_blank" href="/researchers/${esc(me.slug)}">View public profile ↗</a>
  ${input('name','Public name',me.name,80)}${input('role','Professional title',p.role,80)}${input('specialty','Research specialties',p.specialty,180)}
  ${area('bio','About me',p.bio,1200)}${input('github','GitHub username',p.github,39)}${input('linkedin','LinkedIn profile handle',p.linkedin,100)}
  ${p.avatar?`<img width="80" src="/media/${esc(p.avatar)}" alt="Current portrait"><label class="tick"><input type="checkbox" name="remove">Remove photo</label>`:''}
  <label>Public profile photo · JPG, PNG or WebP up to 3 MiB<input type="file" id="portrait" accept=".jpg,.jpeg,.png,.webp"></label>
  <button class="btn red">Save public profile</button></form>`
 }else if(page==='Site settings'){
  c.innerHTML=`<form class="stack" data-op="settings">${area('intro','About page introduction (leave blank for default)',s.intro,480)}
  ${input('contact','Public research contact email',s.contact,254,'email')}<button class="btn red">Save settings</button></form>`
 }else{
  c.innerHTML=`<p>Administrators manage the website and all work. Researchers publish their own reports. Contributors can save drafts and request review. Co-authors can edit shared drafts.</p>
  <div id="invite-box" role="status"></div>
  ${team.people.map(m=>`<form class="member" data-op="role"><input type="hidden" name="slug" value="${esc(m.slug)}"><div class="grow"><b>${esc(m.name)}</b><p>${m.pending?'Pending setup':'Active account'} · ${esc(m.slug)}</p></div>
   ${m.slug===me.slug?'<span>Administrator · You</span>':`${picker('level','Access',[...levels,'disabled'],m.level)}<button class="btn small">Save role</button>
   ${m.pending?`${team.linksEnabled&&m.level!=='disabled'?'<button type="button" data-op="link" class="btn small">Create setup link</button>':''}<button type="button" data-op="cancel" class="btn small">Cancel invitation</button>`:''}`}</form>`).join('')}
   <form class="stack" data-op="invite"><h3>Invite a researcher</h3>${input('email','Private email address','',254,'email')}${input('name','Public name','',80)}${input('slug','Profile address (e.g. alex-smith)','',64)}
   ${picker('level','Site access',levels,levels[0])}<p>${team.linksEnabled?'Reserve a seat, then create a setup link and privately deliver it to the invitee.':'An existing, verified Supabase account is required.'}</p><button class="btn red">Reserve invitation</button></form>`
 }
 c.querySelectorAll('form').forEach(f=>{
  f.oninput=()=>dirty=true
  async function submit(op){
   if(saving)return
   const data={...Object.fromEntries(new FormData(f)),op}
   if(['role','invite','cancel','link'].includes(op)&&!confirm(op==='link'?'Create a one-time setup link? This replaces any previous link for this person.':op==='cancel'?'Cancel this pending invitation?':'Set '+data.slug+' to '+data.level+'?'))return
   saving=true
   try{
    root.inert=true
    if(op==='profile'){
     data.avatar=data.remove?'':p.avatar||''
     const file=$('#portrait').files[0]
     if(file){
      const form=new FormData();form.set('file',file);form.set('id',me.media)
      data.avatar=(await api('upload',form)).key
     }
    }
    const result=await api('manage',data)
    if(result.link){
     $('#invite-box').innerHTML=`<section class="subform stack"><b>Private setup link for ${esc(data.slug)}</b><p>Valid once for 48 hours. Send it directly to the invited person. Anyone with this link and their email can activate the account.</p><input readonly aria-label="Private setup link" value="${esc(result.link)}"><div class="actions"><button class="btn" id="copy-invite">Copy private link</button><button class="btn" id="hide-invite">Hide</button></div></section>`
     $('#copy-invite').onclick=()=>navigator.clipboard.writeText(result.link).then(()=>notice('Private setup link copied.')).catch(()=>$('#invite-box input').select())
     $('#hide-invite').onclick=()=>$('#invite-box').replaceChildren()
     $('#invite-box').scrollIntoView({block:'center'})
     return
    }
    team=result;dashboard(page);notice('Saved.')
   }catch(e){notice(e.message,true)}finally{saving=false;root.inert=false}
  }
  f.onsubmit=e=>{e.preventDefault();submit(f.dataset.op)}
  f.querySelectorAll('button[data-op]').forEach(b=>b.onclick=()=>submit(b.dataset.op))
 })
}
function openEditor(record){
 current=record;current.doc.author=credit(current)
 if(record.source_info)current.doc.sourceInfo=record.source_info
 current.doc.review=!!record.review
 dirty=false;draw();window.scrollTo(0,0)
}
function actions(){
 const r=current,canPublish=admin()||(team.me.level==='researcher'&&owner(r)===team.me.slug)
 $('#version').textContent=r.code+' · '+state(r)+(r.version?' · v'+r.version:'')+(dirty?' · Unsaved':'')
 $('#savebuttons').innerHTML=(r.live_version?`<a class="btn small" href="/${r.doc.type==='Project'?'projects':'research'}/${esc(r.code.toLowerCase())}" target="_blank" rel="noopener">View live</a>`:'')+(r.archived?[['restore','Restore to drafts']]:[['save',r.live_version?'Save changes':'Save draft'],['publish',r.live_version?'Publish update':'Publish'],...(r.live_version?[['unpublish','Unpublish']]:[]),...(r.version?[['archive','Archive']]:[])]).filter(([a])=>a==='save'||canPublish).map(([action,label])=>`<button type="button" class="btn small ${action==='publish'?'red':''}" data-commit="${action}">${label}</button>`).join('')
}
function draw(){
 const d=current.doc
 root.innerHTML=`<div class="commandbar"><button class="btn small" id="back">Library</button><span id="version" class="mono grow"></span>
 <button class="btn small" id="export">Export .md</button><div id="savebuttons" class="actions"></div></div>
 <div class="desk"><form id="edit"><fieldset ${current.archived?'disabled':''}>
 <div class="actions tabs">${['Write','Details','Evidence','Files','GitHub'].map((s,i)=>`<button type="button" data-tab="${i}" aria-pressed="${!i}">${s}</button>`).join('')}</div>
 <div class="stack" data-pane="0">
 <div class="credit">By <b id="authors">${esc(d.author)}</b> · <button type="button" data-tab="1">Details</button></div>
 ${input('title',d.type==='Project'?'Project title':'Report title',d.title)}
 <div class="stack" id="project-fields" ${d.type==='Project'?'':'hidden'}>
 ${picker('projectStatus','Project status',['Active','Completed','Experimental','Maintained','Retired'],d.projectStatus||'Active')}
 ${input('tools','Tools and technologies',d.tools,260)}</div>
 <label>Summary<textarea name="summary" rows="3" maxlength="440">${esc(d.summary)}</textarea></label>
 <div class="actions"><select id="snippet" class="grow" aria-label="Insert block">${options(Object.keys(inserts))}</select><button type="button" id="insert" class="btn small">Insert block</button>
 <label class="filebutton btn small">Import .md<input id="import" type="file" accept=".md,.markdown,.txt"></label></div>
 <label>Markdown<textarea spellcheck="true" rows="23" name="body" maxlength="160000" placeholder="## Executive Summary">${esc(d.body)}</textarea></label>
 <p>Use level-two headings for collapsible sections. Raw HTML is escaped. Only approved HTTPS references become links.</p></div>
 <div class="stack" data-pane="1" hidden>
 <div><b>Lead author · ${esc(team.people.find(p=>p.slug===owner(current))?.name)}</b><p>Co-authors can view and edit this working copy.</p>
 ${team.people.filter(p=>p.slug!==owner(current)&&!p.pending&&p.level!=='disabled').map(p=>`<label class="tick"><input type="checkbox" name="coauthors" value="${esc(p.slug)}" ${d.coauthors?.includes(p.slug)?'checked':''} ${admin()||owner(current)===team.me.slug?'':'disabled'}>${esc(p.name)}</label>`).join('')}</div>
 ${input('repository','Public GitHub repository (owner/name)',d.repository,180)}
 ${picker('type','Report type',types,d.type)}${picker('category','Threat category',categories,d.category)}
 ${input('tags','Tags separated by commas',d.tags.join(', '),850)}
 <div><b>Also list in</b>${sections.map(s=>`<label class="tick"><input name="sections" type="checkbox" value="${s}" ${d.sections.includes(s)?'checked':''}>${s}</label>`).join('')}</div>
 ${picker('confidence','Analytical confidence',confidence,d.confidence)}${picker('tlp','Sharing designation',tlps,d.tlp)}
 ${picker('art','Cover illustration',artworks,d.art)}
 ${input('date','Publication date override (optional)',d.date,10,'date')}${input('revision','Revision date override (optional)',d.revision,10,'date')}
 <label class="tick"><input name="review" type="checkbox" ${d.review?'checked':''}>Request editorial review on save</label>
 <label class="tick" ${admin()?'':'hidden'}><input name="featured" type="checkbox" ${d.featured?'checked':''}>Feature this publication</label>
 <label class="tick"><input name="example" type="checkbox" ${d.example?'checked':''}>Label as an example and omit from feeds</label></div>
 <div class="stack" data-pane="2" hidden><h3>Indicators of compromise</h3><p>Enter original values. Public displays and downloads defang addresses.</p>
 <div id="iocs"></div><button type="button" class="btn" data-add="iocs">Add indicator</button>
 <h3>MITRE ATT&amp;CK</h3><div id="techniques"></div><button type="button" class="btn" data-add="techniques">Add technique</button></div>
 <div class="stack" data-pane="3" hidden><h3>Screenshots &amp; attachments</h3><p>PNG, JPEG, WebP, TXT, CSV or JSON · up to 3 MiB. Redact data and remove metadata first. All listed files become public on publication.</p>
 <label>Upload file<input type="file" id="upload" accept=".jpg,.jpeg,.png,.webp,.txt,.csv,.json"></label>
 <div id="files"></div></div><div class="stack" id="github" data-pane="4" hidden></div></fieldset></form>
 <div class="preview"><div class="flex justify-between items-center"><b>Live preview</b><button id="wide" class="btn small">Expand</button></div><div id="result"></div></div></div>`
 actions();evidence();files();schedule()
 attachGithub($('#github'),current)
 $('#edit').onsubmit=e=>e.preventDefault()
 $('#edit').oninput=e=>{if(e.target.name){sync();changed()}}
 $('#back').onclick=()=>{if(leave())dashboard()}
 $('#wide').onclick=e=>{e.target.textContent=$('.desk').classList.toggle('expanded')?'Split view':'Expand'}
 $('#insert').onclick=()=>append(inserts[$('#snippet').value])
 $('#export').onclick=()=>{
  const a=document.createElement('a')
  a.download=current.code+'.md';a.href=URL.createObjectURL(new Blob([exportText(current.doc)],{type:'text/markdown'}));a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)
 }
 $('#import').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f||!confirm('Replace the working content with this Markdown file?'))return
  try{
   if(f.size>3000000)throw Error('Import file too large.')
   const target=current,text=await f.text()
   if(target!==current)return
   const incoming=importText(text)
   if(!text.startsWith('<!-- strikepoint-v1 ')){
    incoming.title=incoming.title||d.title;current.doc={...d,body:incoming.body,title:incoming.title}
   }else{
    if(incoming.files.some(f=>!f.key.startsWith(current.id+'/')))throw Error('Files belong to another report. Import into the original report or remove the metadata line and reattach files.')
    const checked=await api('preview',{id:current.id,doc:incoming})
    if(target!==current)return
    current.doc={...checked.doc,author:d.author,coauthors:d.coauthors,sourceInfo:d.sourceInfo}
   }
   draw();changed()
  }catch(e){notice(e.message,true)}
 }
 $('#upload').onchange=async e=>{
  const f=e.target.files[0];e.target.value=''
  if(!f||saving)return
  if(f.size>3145728||d.files.length>=30)return notice('Use up to 30 files, each at most 3 MiB.',true)
  saving=true;root.inert=true
  const form=new FormData();form.set('file',f);form.set('id',current.id)
  try{const item=await api('upload',form);d.files.push(item);files();changed();notice('File uploaded. Save the draft to retain its reference.')}
  catch(e){notice(e.message,true)}finally{saving=false;root.inert=false}
 }
}
function tab(i){
 root.querySelectorAll('.tabs [data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tab===i)))
 root.querySelectorAll('[data-pane]').forEach(x=>x.hidden=x.dataset.pane!==i)
}
function append(text){
 tab('0')
 const b=$('[name=body]')
 b.setRangeText('\n\n'+text+'\n\n',b.selectionStart,b.selectionEnd,'end');b.focus();sync();changed()
}
function evidence(){
 for(const key of ['iocs','techniques']){
  $('#'+key).innerHTML=current.doc[key].map((o,i)=>`<div class="subform stack" data-kind="${key}" data-n="${i}">${key==='iocs'?
   picker('type','Indicator type',indicators,o.type)+input('value','Value',o.value,1500)+picker('confidence','Confidence',confidence,o.confidence)+input('observed','Observed (UTC)',o.observed,10,'date')+input('source','Source',o.source,200)+input('notes','Context',o.notes,500):
   input('id','Technique ID',o.id,9)+input('name','Name',o.name,120)+input('notes','Evidence and rationale',o.notes,440)}
  <button class="btn small" type="button" data-remove="${i}" data-key="${key}">Remove</button></div>`).join('')
 }
}
function files(){
 $('#files').innerHTML=current.doc.files.map((f,i)=>`<div class="subform actions"><a href="/media/${esc(f.key)}" target="_blank" rel="noopener">${esc(f.name)}</a>
 ${/\.(png|jpg|webp)$/.test(f.key)?`<button class="btn small" type="button" data-image="${i}">Insert image</button>`:''}
 <button class="btn small" data-key="files" data-remove="${i}" type="button">Detach</button></div>`).join('')
}
function sync(){
 const d=current.doc,form=$('#edit'),f=new FormData(form)
 for(const k of ['title','summary','body','tools','repository','projectStatus','type','category','confidence','tlp','art','date','revision'])d[k]=f.get(k)
 if(admin()||owner(current)===team.me.slug)d.coauthors=f.getAll('coauthors')
 d.author=credit(current);$('#authors').textContent=d.author
 $('#project-fields').hidden=d.type!=='Project'
 d.review=f.has('review')
 d.tags=f.get('tags').split(',').map(s=>s.trim()).filter(Boolean)
 d.sections=f.getAll('sections');d.featured=f.has('featured');d.example=f.has('example')
 for(const item of form.querySelectorAll('[data-kind]')){
  const row=d[item.dataset.kind][Number(item.dataset.n)]
  for(const field of item.querySelectorAll('[name]'))row[field.name]=field.value
 }
}
function changed(){dirty=true;actions();schedule()}
function schedule(){
 clearTimeout(previewTimer);previewController?.abort()
 previewTimer=setTimeout(async()=>{
  previewController=new AbortController()
  try{
   const out=await api('preview',{id:current.id,code:current.code,first:current.first_published_at,doc:current.doc},previewController.signal)
   $('#result').innerHTML=out.html
  }catch(e){if(e.name!=='AbortError'&&$('#result'))$('#result').textContent=e.message}
 },360)
}
async function save(action){
 if(saving)return
 const confirmPrivate=action==='publish'&&current.doc.sourceInfo?.private===true
 if(confirmPrivate&&!confirm('This draft contains material imported from a private repository. Confirm that you have permission to publish it and have removed private references, credentials and sensitive details.'))return
 if(action==='publish'&&!confirm('Publish this version and every listed attachment to the public website?'))return
 if(['archive','unpublish'].includes(action)&&!confirm('Save this working copy and remove any public version and its downloads?'))return
 saving=true;root.inert=true
 try{
  const r=await api('commit',{id:current.id,version:current.version,doc:{...current.doc,confirmPrivate},action})
  records=[r,...records.filter(x=>x.id!==r.id)]
  current=structuredClone(r);current.doc.review=r.review;current.doc.sourceInfo=r.source_info;dirty=false
  $('[name=review]').checked=!!r.review
  attachGithub($('#github'),current)
  if(action==='archive'||action==='restore')dashboard()
  else{actions();schedule()}
  notice(r.code+' · '+state(r))
 }catch(e){notice(e.message,true)}finally{saving=false;root.inert=false}
}
if(root){
 root.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b||!current)return
  const a=b.dataset,d=current.doc
  if(a.tab)tab(a.tab)
  if(a.commit)save(a.commit)
  if(a.add){
   d[a.add].push(a.add==='iocs'?{type:indicators[0],value:'',observed:'',source:'',notes:'',confidence:confidence[0]}:{id:'',name:'',notes:''})
   evidence();changed()
  }
  if(a.remove!==undefined){
   d[a.key].splice(Number(a.remove),1);files();evidence();changed()
  }
  if(a.image!==undefined){const f=d.files[Number(a.image)];append('![Screenshot](/media/'+f.key+')')}
 })
 $('#logout').onclick=async()=>{if(leave()){try{await api('logout',{});dirty=false;location.replace('/admin')}catch(e){notice(e.message,true)}}}
 Promise.all([api('reports'),api('workspace')]).then(([r,w])=>{records=r;team=w;dashboard()}).catch(e=>{root.textContent=e.message})
}

function attachGithub(el,record){
 githubPanel(el,{record,settings:team.settings,api,esc,notice,apply:(doc,body,image)=>{
  if(!el.isConnected||saving)return
  if(!record)create('Project',false)
  const d=current.doc
  const wasPrivate=d.sourceInfo?.private
  Object.assign(d,doc)
  if(wasPrivate)d.sourceInfo.private=true
  if(image)d.files.push(image)
  if(body)d.body+=(d.body?'\n\n':'')+body
  draw();changed();tab('0')
 }})
}
