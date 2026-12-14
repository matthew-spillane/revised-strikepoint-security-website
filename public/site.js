const $=selector=>document.querySelector(selector)
const menu=$('#menu')
menu.addEventListener('click',()=>{
 const open=menu.getAttribute('aria-expanded')!=='true'
 menu.setAttribute('aria-expanded',String(open))
 $('#main-nav').classList.toggle('open',open)
})
function search(){ $('#searchbox').showModal();$('#searchbox input').focus() }
$('[data-search]').onclick=search
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'){menu.setAttribute('aria-expanded','false');$('#main-nav').classList.remove('open')}
 if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!$('dialog[open]')&&!e.target.closest('input,textarea,select,[contenteditable]')){
  e.preventDefault();search()
 }
})
document.addEventListener('click',async e=>{
 const t=e.target.closest('button,a')
 if(!t)return
 if(t.matches('[data-close]'))t.closest('dialog').close()
 if(t.matches('[data-copy]')){
  const code=t.closest('.code').querySelector('code')
  try{await navigator.clipboard.writeText(code.textContent);t.textContent='Copied'}
  catch{const r=document.createRange();r.selectNodeContents(code);getSelection().removeAllRanges();getSelection().addRange(r);t.textContent='Select & copy'}
  setTimeout(()=>{t.textContent='Copy'},1800)
 }
 if(t.matches('[data-print]'))window.print()
 if(t.matches('[data-shot]')){
  const dialog=$('#lightbox'),img=t.querySelector('img')
  dialog.querySelector('img').src=img.src
  dialog.querySelector('img').alt=img.alt
  dialog.showModal()
 }
 if(t.matches('.toc a')){
  const dest=document.getElementById(t.hash.slice(1))
  if(dest)dest.open=true
 }
})
let collapsed=[]
window.onbeforeprint=()=>{collapsed=[...document.querySelectorAll('details:not([open])')];collapsed.forEach(el=>el.open=true)}
window.onafterprint=()=>collapsed.forEach(el=>el.open=false)
for(const d of document.querySelectorAll('dialog'))d.addEventListener('click',e=>{if(e.target!==d)return;const r=d.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)d.close()})
