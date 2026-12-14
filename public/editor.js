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
 if(!res.ok||result.error)throw Error(res.status===401&&url!=='login'?'Session expired. Sign in at /admin in another tab, then retry. Export edits before leaving.':result.error)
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
function dashboard(){
 current=null;dirty=false;previewController?.abort();clearTimeout(previewTimer)
 root.innerHTML=`<div class="sectionhead"><h2>Publications</h2><button class="btn red" id="new">New publication</button></div>
 <div class="actions"><input type="search" class="grow" placeholder="Search title or report ID" aria-label="Search reports" id="query">
 <select id="filter" aria-label="Filter by status">${options(['All states','Draft','Published','Archived'],'All states')}</select>
 <select aria-label="Starting template" id="choose"><option value="">Blank Markdown</option>${options(types)}</select></div><div id="records" class="rows"></div>`
 function show(){
  const result=records.filter(r=>[r.code,r.doc.title].join(' ').toLowerCase().includes($('#query').value.toLowerCase())&&($('#filter').value==='All states'||state(r).startsWith($('#filter').value)))
  $('#records').innerHTML=result.map(r=>`<button data-edit="${esc(r.id)}" class="w-full text-left"><span class="mono">${esc(r.code)}</span><div><h3>${esc(r.doc.title||'Untitled draft')}</h3><p>${esc(r.doc.type)} · Version ${r.version} · ${esc(new Date(r.saved_at).toLocaleString())}</p></div><span>${state(r)}</span></button>`).join('')||'<p class="empty">No matching reports. Choose a template and start a new publication.</p>'
 }
 show();$('#query').oninput=show;$('#filter').onchange=show
 $('#records').onclick=e=>{const b=e.target.closest('[data-edit]');if(b)openEditor(structuredClone(records.find(r=>r.id===b.dataset.edit)))}
 $('#new').onclick=()=>{
  const kind=$('#choose').value,doc=kind?blank(kind):blank()
  if(kind)doc.body=template(kind)
  openEditor({id:crypto.randomUUID(),version:0,code:'New report',doc,archived:false,live_version:null})
 }
}
function openEditor(record){
 current=record;dirty=false;draw();window.scrollTo(0,0)
}
function actions(){
 const r=current
 $('#version').textContent=r.code+' · '+state(r)+(r.version?' · v'+r.version:'')+(dirty?' · Unsaved':'')
 $('#savebuttons').innerHTML=(r.live_version?`<a class="btn small" href="/research/${esc(r.code.toLowerCase())}" target="_blank" rel="noopener">View live</a>`:'')+(r.archived?[['restore','Restore to drafts']]:[['save',r.live_version?'Save changes':'Save draft'],['publish',r.live_version?'Publish update':'Publish'],...(r.live_version?[['unpublish','Unpublish']]:[]),...(r.version?[['archive','Archive']]:[])]).map(([action,label])=>`<button type="button" class="btn small ${action==='publish'?'red':''}" data-commit="${action}">${label}</button>`).join('')
}
function draw(){
 const d=current.doc
 root.innerHTML=`<div class="commandbar"><button class="btn small" id="back">Library</button><span id="version" class="mono grow"></span>
 <button class="btn small" id="export">Export .md</button><div id="savebuttons" class="actions"></div></div>
 <div class="desk"><form id="edit"><fieldset ${current.archived?'disabled':''}>
 <div class="actions tabs">${['Write','Details','Evidence','Files'].map((s,i)=>`<button type="button" data-tab="${i}" aria-pressed="${!i}">${s}</button>`).join('')}</div>
 <div class="stack" data-pane="0">
 ${input('title','Report title',d.title)}
 <label>Summary<textarea name="summary" rows="3" maxlength="440">${esc(d.summary)}</textarea></label>
 <div class="actions"><select id="snippet" class="grow" aria-label="Insert block">${options(Object.keys(inserts))}</select><button type="button" id="insert" class="btn small">Insert block</button>
 <label class="filebutton btn small">Import .md<input id="import" type="file" accept=".md,.markdown,.txt"></label></div>
 <label>Markdown<textarea spellcheck="true" rows="23" name="body" maxlength="160000" placeholder="## Executive Summary">${esc(d.body)}</textarea></label>
 <p>Use level-two headings for collapsible sections. Raw HTML is escaped. Only approved HTTPS references become links.</p></div>
 <div class="stack" data-pane="1" hidden>
 ${input('author','Author',d.author,90)}${picker('type','Report type',types,d.type)}${picker('category','Threat category',categories,d.category)}
 ${input('tags','Tags separated by commas',d.tags.join(', '),850)}
 <div><b>Also list in</b>${sections.map(s=>`<label class="tick"><input name="sections" type="checkbox" value="${s}" ${d.sections.includes(s)?'checked':''}>${s}</label>`).join('')}</div>
 ${picker('confidence','Analytical confidence',confidence,d.confidence)}${picker('tlp','Sharing designation',tlps,d.tlp)}
 ${picker('art','Cover illustration',artworks,d.art)}
 ${input('date','Publication date override (optional)',d.date,10,'date')}${input('revision','Revision date override (optional)',d.revision,10,'date')}
 <label class="tick"><input name="featured" type="checkbox" ${d.featured?'checked':''}>Feature this publication</label>
 <label class="tick"><input name="example" type="checkbox" ${d.example?'checked':''}>Label as an example and omit from feeds</label></div>
 <div class="stack" data-pane="2" hidden><h3>Indicators of compromise</h3><p>Enter original values. Public displays and downloads defang addresses.</p>
 <div id="iocs"></div><button type="button" class="btn" data-add="iocs">Add indicator</button>
 <h3>MITRE ATT&amp;CK</h3><div id="techniques"></div><button type="button" class="btn" data-add="techniques">Add technique</button></div>
 <div class="stack" data-pane="3" hidden><h3>Screenshots &amp; attachments</h3><p>PNG, JPEG, WebP, TXT, CSV or JSON · up to 3 MiB. Redact data and remove metadata first. All listed files become public on publication.</p>
 <label>Upload file<input type="file" id="upload" accept=".jpg,.jpeg,.png,.webp,.txt,.csv,.json"></label>
 <div id="files"></div></div></fieldset></form>
 <div class="preview"><div class="flex justify-between items-center"><b>Live preview</b><button id="wide" class="btn small">Expand</button></div><div id="result"></div></div></div>`
 actions();evidence();files();schedule()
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
    current.doc=checked.doc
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
 root.querySelectorAll('[data-tab]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.tab===i)))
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
 for(const k of ['title','summary','body','author','type','category','confidence','tlp','art','date','revision'])d[k]=f.get(k)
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
 if(action==='publish'&&!confirm('Publish this version and every listed attachment to the public website?'))return
 if(['archive','unpublish'].includes(action)&&!confirm('Save this working copy and remove any public version and its downloads?'))return
 saving=true;root.inert=true
 try{
  const r=await api('commit',{id:current.id,version:current.version,doc:current.doc,action})
  records=[r,...records.filter(x=>x.id!==r.id)]
  current=structuredClone(r);dirty=false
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
 api('reports').then(r=>{records=r;dashboard()}).catch(e=>{root.textContent=e.message})
}
