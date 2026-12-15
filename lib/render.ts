import {Lexer,type Token,type Tokens} from './vendor/marked.js'
import {icons} from './icons.ts'
import {repoPattern,link,published,revised,type Report,type Publication} from './domain.ts'

export const esc=(x:unknown)=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
export function defang(x:string){
 return x.replace(/\b(https?|ftps?|wss?):\/\//gi,(_,s:string)=>s.toLowerCase().replace('http','hxxp')+'[://]')
 .replace(/[\u3002\uff0e\uff61]/g,'.')
 .replace(/(?<![\p{L}\p{N}_-])(?:[\p{L}\p{N}_-]{1,63}\.)+(?:[\p{L}]{2,63}|xn--[a-z0-9-]{2,59})(?![\p{L}\p{N}_-])/giu,m=>m.replaceAll('.','[.]'))
 .replace(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g,m=>m.replaceAll('.','[.]'))
}
export const safe=(s:string)=>esc(defang(s))
export const icon=(name:string,size=18)=>`<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${icons[name]||icons.FileText}</svg>`
export const dateLabel=(s:string)=>new Date(s.slice(0,10)+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
export const readTime=(d:Report)=>Math.max(1,Math.ceil(d.body.trim().split(/\s+/).length/205))+' min read'
export function tags(d:Report){return d.tags.map(x=>`<span class="tag topic">${safe(x)}</span>`).join('')}
export function downloadLinks(base:string){
 return ['csv','json'].map(f=>`<a class="btn small" href="${esc(base)}.${f}" download>${icon('Download',15)}${f.toUpperCase()}</a>`).join('')
}
function highlight(raw:string){
 // Escape every fragment, including comments and string literals.
 const re=/(#[^\n]*|\/\/[^\n]*|-- [^\n]*)|("(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')|\b(select|from|count|where|order|by|group|as|having|limit|join|with|and|or|not|true|false|null|like|rule|meta|strings|condition|any|of|them|all|let|extend|project|summarize|sort|take|stats|search|table|for|in|if|else|return|const|function|import|def|case|when|then|end)\b|(\b\d+\b)|([a-z_][\w-]*)(?=:)/gi
 let html='',i=0
 for(const m of raw.matchAll(re)){
  const cls=m[1]?'muted':m[2]?'literal':m[3]?'keyword':m[4]?'number':'field'
  html+=esc(raw.slice(i,m.index))+'<span class="'+cls+'">'+esc(m[0])+'</span>'
  i=m.index+m[0].length
 }
 return html+esc(raw.slice(i))
}
export const codeBlock=(text:string,lang='text')=>`<div class="code"><div class="flex items-center justify-between"><span>${esc(lang)}</span><button type="button" data-copy>${icon('Copy',15)} Copy</button></div><pre tabindex="0"><code>${highlight(defang(text))}</code></pre></div>`
function special(text:string,lang:string){
 const rows=text.split('\n').filter(x=>x.trim())
 if(lang==='timeline')return '<ol class="timeline">'+rows.map(x=>{const [when,...rest]=x.split('|');return `<li><b>${safe(when)}</b>${safe(rest.join('|'))}</li>`}).join('')+'</ol>'
 if(lang==='network')return '<div class="diagram" role="group" aria-label="Network paths">'+rows.map(x=>'<div>'+x.split(/\s*->\s*/).map(n=>'<span>'+icon('Server',16)+safe(n)+'</span>').join('<b aria-label="connects to">→</b>')+'</div>').join('')+'</div>'
 return codeBlock(text,lang)
}
function verified(href:string,doc:Report){
 try{
 const u=new URL(href)
 const hosts=['attack.mitre.org','www.first.org','docs.oasis-open.org','www.cisa.gov','csrc.nist.gov','www.rfc-editor.org','sigmahq.io','yara.readthedocs.io',...(process.env.REFERENCE_HOSTS||'').split(',').map(x=>x.trim().toLowerCase())]
 if(u.protocol!=='https:'||u.username||u.password||u.port||!hosts.includes(u.hostname))return false
 return !doc.iocs.some(i=>i.value&&((i.type==='URL'&&new URL(i.value).hostname===u.hostname)||(i.type==='Domain'&&(u.hostname===i.value.toLowerCase()||u.hostname.endsWith('.'+i.value.toLowerCase())))))
 }catch{return false}
}
export function markdown(doc:Report){
 const toc:{id:string,title:string}[]=[]
 function render(tokens:Token[],depth=0):string{
  if(depth>32)return ''
  const walk=(ts:Token[]=[])=>render(ts,depth+1)
  return tokens.map((t):string=>{
   switch(t.type){
    case 'paragraph':return '<p>'+walk(t.tokens)+'</p>'
    case 'text':return t.tokens?walk(t.tokens):safe(t.text)
    case 'space':case 'def':return ''
    case 'escape':case 'html':return safe(t.text)
    case 'br':return '<br>'
    case 'hr':return '<hr>'
    case 'strong':case 'em':case 'del':return '<'+t.type+'>'+walk(t.tokens)+'</'+t.type+'>'
    case 'codespan':return '<code>'+safe(t.text)+'</code>'
    case 'code':return special(t.text,(t.lang||'text').split(/\s+/)[0].slice(0,32))
    case 'list':{const tag=t.ordered?'ol':'ul';return '<'+tag+'>'+t.items.map((i:Tokens.ListItem)=>'<li>'+walk(i.tokens)+'</li>').join('')+'</'+tag+'>'}
    case 'link':{
     const label=walk(t.tokens)
     if(t.raw.startsWith('[')&&verified(t.href,doc))return `<a href="${esc(t.href)}" rel="noreferrer noopener" target="_blank">${label} ${icon('ExternalLink',13)}</a>`
     return label+(t.text===t.href?'':' ('+safe(t.href)+')')
    }
    case 'image':{
     const file=doc.files.find(f=>'/media/'+f.key===t.href&&/\.(png|jpg|webp)$/.test(f.key))
     return file?`<button type="button" class="shot" data-shot aria-label="View full-size image"><img src="${esc(t.href)}" alt="${safe(t.text||file.name)}" loading="lazy"></button>`:'[Image unavailable — '+safe(t.text)+']'
    }
    case 'blockquote':{
     const call=/^\[!(CONFIRMED|ASSESSMENT|HYPOTHESIS|UNVERIFIED)\]\s*/.exec(t.text)
     if(!call)return '<blockquote>'+walk(t.tokens)+'</blockquote>'
     const names:Record<string,string>={CONFIRMED:'Confirmed finding',ASSESSMENT:'Analytical assessment',HYPOTHESIS:'Hypothesis',UNVERIFIED:'Unverified information'}
     return `<aside class="callout ${call[1].toLowerCase()}"><b>${names[call[1]]}</b>${safe(t.text.slice(call[0].length))}</aside>`
    }
    case 'table':{
     const row=(cells:Tokens.TableCell[],tag:string)=>'<tr>'+cells.map(cell=>'<'+tag+'>'+walk(cell.tokens)+'</'+tag+'>').join('')+'</tr>'
     return '<div class="scroll"><table><thead>'+row(t.header,'th')+'</thead><tbody>'+t.rows.map((r:Tokens.TableCell[])=>row(r,'td')).join('')+'</tbody></table></div>'
    }
    case 'heading':return '<h3>'+walk(t.tokens)+'</h3>'
    default:return safe(t.raw)
   }
  }).join('')
 }
 const tokens=Lexer.lex(doc.body,{gfm:true})
 let html='',group:Token[]=[],open=false
 function section(title:string,content:string){
  const id='section-'+(toc.length+1)
  toc.push({id,title})
  html+=`<details id="${id}" class="chapter" open><summary><h2>${safe(title)}</h2>${icon('ChevronDown')}</summary>${content}</details>`
 }
 let pending=''
 for(const t of tokens){
  if(t.type==='heading'&&t.depth<=2){
   if(open)section(pending,render(group));else html+=render(group)
   group=[];pending=t.text;open=true
  }else group.push(t)
 }
 if(open)section(pending,render(group));else html+=render(group)
 return {toc,get content(){return html},section}
}
export function iocTable(rows:Publication[],withSource=false){
 return `<div class="scroll"><table class="iocs"><thead><tr><th>Indicator</th><th>Type</th><th>Confidence</th><th>Observed</th><th>Source &amp; context</th>${withSource?'<th>Report</th>':''}</tr></thead><tbody>${rows.map(p=>p.doc.iocs.map(i=>`<tr><td><code>${safe(i.value)}</code></td><td>${esc(i.type)}</td><td>${esc(i.confidence)}</td><td>${esc(i.observed)}</td><td>${safe(i.source)}<br><span class="muted">${safe(i.notes)}</span></td>${withSource?`<td><a href="${link(p)}">${esc(p.code)}</a></td>`:''}</tr>`).join('')).join('')}</tbody></table></div>`
}
export function byline(d:Report){
 return Array.isArray(d.authors)&&d.authors.length?d.authors.map(a=>`<a href="/researchers/${encodeURIComponent(a.slug)}">${safe(a.name)}</a>`).join(' &amp; '):safe(d.author)
}
function projectInfo(d:Report){
 const repo=d.repository&&repoPattern.test(d.repository)&&!/^\.+$/.test(d.repository.split('/')[1])?d.repository:''
 return d.type==='Project'||repo?`<div class="project-info">${d.type==='Project'?`<strong>${esc(d.projectStatus||'Active')}</strong>${d.tools?`<span>${safe(d.tools)}</span>`:''}`:''}
 ${repo?`<a href="https://github.com/${esc(repo)}" target="_blank" rel="noopener noreferrer">View on GitHub ↗</a>`:''}</div>`:''
}
export function article(p:Publication,preview=false){
 const d=p.doc,m=markdown(d)
 if(d.techniques.length)m.section('ATT&CK techniques','<div class="scroll"><table><thead><tr><th>ID</th><th>Technique</th><th>Evidence &amp; rationale</th></tr></thead><tbody>'+d.techniques.map(t=>`<tr><td><code>${esc(t.id)}</code></td><td>${safe(t.name)}</td><td>${safe(t.notes)}</td></tr>`).join('')+'</tbody></table></div>')
 if(d.iocs.length)m.section('Indicator dataset',iocTable([p])+(preview?'':`<div class="actions">${downloadLinks('/data/'+p.code.toLowerCase())}</div>`))
 const files=d.files.filter(f=>!/\.(png|jpg|webp)$/.test(f.key)||!d.body.includes(f.key))
 if(files.length)m.section('Supporting files',files.map(f=>`<p><a href="/media/${esc(f.key)}" download>${icon('Download',16)} ${safe(f.name)}</a></p>`).join(''))
 return `<article class="report" data-art="${esc(d.art)}">
 <div class="eyebrow">${esc(p.code)} &nbsp; / &nbsp; ${esc(d.type)}</div>
 <h1>${safe(d.title)||'Untitled report'}</h1><p class="lead">${safe(d.summary)}</p>
 ${d.example?'<p class="notice"><b>Example publication.</b> This is a reporting exercise. Dates, indicators and analysis are illustrative. Do not use for blocking or attribution.</p>':''}
 <div class="byline"><span>By ${byline(d)}</span><span>Published ${dateLabel(published(p))}</span>${revised(p)!==published(p)?`<span>Revised ${dateLabel(revised(p))}</span>`:''}<span>${readTime(d)}</span>${preview?'':`<button type="button" data-print>${icon('Printer',16)} Print</button>`}</div>
 <div class="report-meta"><span class="tag">${esc(d.tlp)}</span><span class="tag">${esc(d.category)}</span><span class="tag">Confidence · ${esc(d.confidence)}</span>${tags(d)}</div>
 ${projectInfo(d)}<div class="reading"><nav class="toc" aria-label="Table of contents"><b>On this page</b>${m.toc.map(t=>`<a href="#${t.id}">${safe(t.title)}</a>`).join('')}</nav>
 <div class="prose min-w-0">${m.content}</div></div></article>`
}
export function dataset(rows:Publication[],csv:boolean){
 const items=rows.flatMap(p=>p.doc.iocs.map(i=>({report:p.code,example:p.doc.example,...i,value:defang(i.value),source:defang(i.source),notes:defang(i.notes)})))
 if(!csv)return JSON.stringify(items,null,2)
 const quote=(value:unknown)=>{const text=String(value);return '"'+(/^[\s\u0000-\u001f]*[=+@\-\t\r\n]/.test(text)?"'":'')+text.replaceAll('"','""')+'"'}
 const keys=['report','example','type','value','confidence','observed','source','notes'] as const
 return [keys.join(','),...items.map(item=>keys.map(k=>quote(item[k])).join(','))].join('\r\n')+'\r\n'
}
