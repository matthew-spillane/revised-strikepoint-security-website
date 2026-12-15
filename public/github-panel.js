// Repository access is session-only. Importing always modifies the unsaved draft.
export function githubPanel(el,{record,settings,api,esc,notice,apply}){
 const prior=record?.doc.sourceInfo
 const app=settings.githubApp
 const gh=(op,payload={})=>api('github',{op,...payload})
 const $=s=>el.querySelector(s)
 const button=(op,label)=>`<button type="button" class="btn small" data-gh="${op}">${label}</button>`
 const launch=app&&/^[a-z0-9-]+$/.test(app)?`<a href="https://github.com/apps/${app}/installations/new" target="_blank" rel="noopener">Select repositories on GitHub ↗</a>${button('connect','Connect GitHub')}${button('repos','My repositories')}${button('disconnect','Disconnect')}`:''
 el.innerHTML=`<div class="actions">${launch}</div>
 <p>Public projects work by URL. For private repositories, install the reader on selected repositories and authorize this session. Access ends at sign-out or session expiry.</p>
 <div id="device"></div><div id="repos"></div>
 ${prior?`<div class="subform">Last import · ${esc(prior.repo)} at ${esc(prior.sha.slice(0,8))} ${prior.private?' · Private source':''} ${button('inspect','Check for updates')}</div>`:''}
 <label>Repository<input id="repo" value="${esc(prior?.repo||record?.doc.repository||'')}" placeholder="https://github.com/owner/project"></label>
 <div class="actions">${button('inspect','Open repository')}</div>
 <div id="repo-info" class="stack"></div><p id="msg" role="status"></p>`
 let meta,pollId=0
 const device=$('#device')
 function message(text){$('#msg').textContent=text}
 function status(err){message(err.message);notice(err.message,true)}
 async function list(){
  const v=await gh('repos')
  $('#repos').innerHTML=v.connected? v.repos.length?`<label>Connected repositories<select id="repo-picker"><option value="">Select a repository</option>${v.repos.map(s=>`<option>${esc(s)}</option>`).join('')}</select></label>`:'Connected. Select repositories on GitHub, then refresh this list.':'Connect GitHub to browse your repositories.'
  if($('#repo-picker'))$('#repo-picker').onchange=e=>{$('#repo').value=e.target.value;$('#repo-info').replaceChildren()}
 }
 async function connect(){
  const ticket=++pollId
  const v=await gh('connect')
  $('#device').innerHTML=`<div class="subform"><p>Enter <b class="mono">${esc(v.code)}</b> on GitHub to authorize Strikepoint Labs Reader.</p><a class="btn" href="https://github.com/login/device" target="_blank" rel="noopener">Authorize on GitHub ↗</a></div>`
  let wait=Math.max(5,Number(v.interval)||5)
  async function poll(){
   if(ticket!==pollId||!el.isConnected||!device.isConnected)return
   try{
    const out=await gh('poll')
    if(out.waiting){if(out.slower)wait+=5;setTimeout(poll,wait*1000);return}
    $('#device').textContent='Connected for this session.'
    await list()
   }catch(e){status(e)}
  }
  setTimeout(poll,wait*1000)
 }
 async function inspect(){
  $('#repo-info').replaceChildren()
  meta=await gh('inspect',{repo:$('#repo').value})
  const update=meta.repo===prior?.repo?(prior.sha===meta.sha?'Current commit':'A newer commit is available'):''
  $('#repo-info').innerHTML=`<div class="subform"><b>${esc(meta.repo)}</b><p>${esc(meta.description)}</p>
  <p class="mono">${meta.private?'Private':'Public'} · ${esc(meta.language)} · ${esc(meta.sha.slice(0,8))} ${update}</p></div>
  ${meta.private?'<p class="notice">Review private material before importing. Drafts are shared with co-authors and administrators. No private repository link is added.</p>':''}
  <label>File path (blank for README)<input id="ghfile" list="ghfiles" placeholder="README.md"><datalist id="ghfiles">${meta.files.map(s=>`<option value="${esc(s)}"></option>`).join('')}</datalist></label>
  <div class="actions">${button('markdown','Import Markdown')}${button('code','Insert code')}${record?button('image','Attach image'):''}${!meta.private?button('link','Link repository'):''}</div>
  <p>Files are appended to the draft. Import images individually and review all links. Remote images are omitted.</p>`
 }
 async function insert(op){
  const m=meta,file=$('#ghfile').value.trim()
  if(m.private&&!confirm('Import this private file into a shared editorial draft?'))return
  const src={repo:m.repo,sha:m.sha,private:m.private,file}
  const doc={sourceInfo:src}
  if(!record?.doc.title)doc.title=m.name.slice(0,160)
  if(!record?.doc.tools)doc.tools=m.language
  if(!m.private){
   doc.repository=m.repo
   if(!record?.doc.summary)doc.summary=m.description
  }
  if(op==='link'){apply(doc,'');return}
  if(op==='image'){
   if(record.doc.files.length>=30)throw Error('The attachment limit is 30 files.')
   const img=await gh('image',{...src,id:record.id})
   apply(doc,'![Project screenshot](/media/'+img.key+')',img);return
  }
  const data=await gh('read',src)
  src.file=data.file
  if(data.private){src.private=true;delete doc.repository}
  let body=data.text
  if(op==='code'){
   const fence=String.fromCharCode(96).repeat(Math.max(3,...(body.match(/\x60+/g)||[]).map(s=>s.length+1)))
   body=fence+data.file.split('.').at(-1).replace(/\W/g,'').slice(0,16)+'\n'+body+'\n'+fence
  }else{
   body=body.replace(/!\[([^\]]*)\]\([^)\n]+\)/g,'[Image omitted — $1]').replace(/^<!-- strikepoint-v1 .*?-->\r?\n/,'')
  }
  if((record?.doc.body?.length||0)+body.length+2>160000)throw Error('This file would exceed the Markdown limit.')
  apply(doc,body)
 }
 $('#repo').oninput=()=>{$('#repo-info').replaceChildren();meta=null}
 el.onclick=async e=>{
  const op=e.target.closest('[data-gh]')?.dataset.gh
  if(!op)return
  el.inert=true;message('Working…')
  try{
   if(op==='connect')await connect()
   else if(op==='repos')await list()
   else if(op==='disconnect'){
    pollId++;await gh(op);$('#repos').replaceChildren();$('#device').textContent='Disconnected.';$('#repo-info').replaceChildren()
   }else if(op==='inspect')await inspect()
   else await insert(op)
   message('')
  }catch(err){status(err)}finally{el.inert=false}
 }
}
