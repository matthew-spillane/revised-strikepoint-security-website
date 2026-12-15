import {link,isIn,published,type Publication} from './domain.ts'
import {origin,showExamples,type Person,type Directory} from './db.ts'
import {byline,esc,safe,defang,icon,dateLabel,tags,article,iocTable,downloadLinks,codeBlock} from './render.ts'
import {types,categories} from '../public/model.js'

const nav=[['/research','Research'],['/hunting','Threat hunting'],['/labs','Labs'],['/projects','Projects'],['/intelligence','Intelligence'],['/about','About']]
const brand='<a class="brand" href="/" aria-label="Strikepoint Security home"><img src="/mark.svg?v=3" alt="" width="34" height="34"><span>Strikepoint <b>Security</b></span></a>'
const defaultSummary='Independent cyber threat intelligence, threat hunting, and technical investigations from Strikepoint Security.'
export function shell(path:string,title:string,body:string,description=defaultSummary,noindex=false){
 const socialImage=esc(origin())+'/strikepoint-social-v1.png'
 const admin=path.startsWith('/admin')
 const name=title?title+' | Strikepoint Security':'Strikepoint Security — Cyber Threat Research Labs'
 const url=esc(origin()+path)
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>${esc(name)}</title><meta name="description" content="${esc(description)}">
 <meta name="theme-color" content="#111417"><link rel="icon" href="/mark.svg?v=3" type="image/svg+xml">
 ${noindex||admin?'<meta name="robots" content="noindex,nofollow">':`<link rel="canonical" href="${url}">`}
 <meta property="og:title" content="${esc(name)}"><meta property="og:description" content="${esc(description)}">
 <meta property="og:url" content="${url}"><meta property="og:site_name" content="Strikepoint Security">
 <meta property="og:type" content="${path.startsWith('/research/')?'article':'website'}"><meta property="og:image" content="${socialImage}">
 <meta property="og:image:type" content="image/png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
 <meta property="og:image:alt" content="Strikepoint Security logo">
 <meta name="twitter:card" content="summary_large_image"><meta name="twitter:image" content="${socialImage}">
 <meta name="twitter:image:alt" content="Strikepoint Security logo">
 <link rel="alternate" type="application/rss+xml" href="/feed.xml" title="Strikepoint research">
 <link rel="stylesheet" href="/ui.css"><link rel="stylesheet" href="/site.css"><link rel="stylesheet" href="/team.css"><script type="module" src="/site.js"></script>
 ${admin?'<script type="module" src="/editor.js"></script>':''}</head><body>
 <a class="skip" href="#main">Skip to content</a>
 <header class="top"><div class="wrap flex items-center justify-between">${brand}
 <nav id="main-nav" aria-label="Primary">${nav.map(([href,label])=>`<a href="${href}" ${(path===href||path.startsWith(href+'/'))?'aria-current="page"':''}>${label}</a>`).join('')}</nav>
 <div class="tools flex items-center"><button type="button" class="find" aria-label="Search publications" data-search>${icon('Search',19)}<span>Search</span></button>
 <button id="menu" aria-controls="main-nav" aria-expanded="false" aria-label="Toggle navigation">${icon('Menu',24)}</button></div>
 </div></header><main id="main">${body}</main>
 <footer><div class="wrap flex items-center justify-between flex-wrap">${brand}<div class="actions"><a href="https://safelink.strikepointsec.com">SafeLink</a><a href="/about#disclosure">Responsible disclosure</a><a href="/feed.xml">RSS feed</a><a href="/admin">Editor sign in</a></div><span>© ${new Date().getUTCFullYear()} Strikepoint Security</span></div></footer>
 <dialog id="searchbox" aria-label="Search research"><div class="flex items-center justify-between"><h2>Search research</h2><button data-close aria-label="Close">${icon('X')}</button></div><form action="/research" class="actions"><input type="search" class="grow" name="q" placeholder="Keywords, report ID, tags or ATT&CK ID" aria-label="Search terms" autofocus><button class="btn red">Search</button></form></dialog>
 <dialog id="lightbox" aria-label="Full-size screenshot"><button data-close aria-label="Close image">${icon('X',24)}</button><img alt=""></dialog>
 </body></html>`
}
const head=(text:string,href='',label='')=>`<div class="sectionhead"><h2>${text}</h2>${href?`<a href="${href}">${label}</a>`:''}</div>`
const area=(title:string,summary:string)=>`<div class="intro"><div class="wrap"><h1>${title}</h1><p class="lead">${summary}</p></div></div>`
const empty=(message:string)=>`<p class="empty">${message}</p>`

// Short cover lines are reserved for the four bundled examples.
// Editor-authored reports always display the publisher's own title.
const coverLines:Record<string,string>={
 'example-1':'Tracing a phishing email from inbox to landing page',
 'example-2':'Designing an isolated cloud honeypot',
 'example-3':'Direct or relayed? Reading a WebRTC packet capture',
 'example-4':'What shared infrastructure can tell an OSINT analyst'
}
const coverTitle=(p:Publication)=>safe(coverLines[p.id]||p.doc.title)
const stamp=(p:Publication)=>`<time datetime="${esc(published(p))}">${dateLabel(published(p))}</time>`
const cover=(p:Publication,lead=false)=>`<div class="cover"><img ${lead?'fetchpriority="high"':'loading="lazy"'} src="/art/${esc(p.doc.art)}.webp" alt="" width="1288" height="736"></div>`
const card=(p:Publication,expanded=false)=>{
 const d=p.doc
 return `<a class="card" data-art="${esc(d.art)}" href="${link(p)}">${cover(p)}
 <div class="cardtext"><div class="meta"><span>${esc(d.category)}</span>${stamp(p)}${d.example?'<span class="example">Example</span>':''}</div>
 <h3>${expanded?safe(d.title):coverTitle(p)}</h3>${!expanded&&!d.example?`<div class="credit">By ${safe(d.author)}</div>`:''}${expanded?`<p>${safe(d.summary)}</p><div class="credit">${safe(d.author)} · ${esc(p.code)}</div><div class="cardtags">${tags(d)}</div>`:''}</div></a>`
}
const cards=(rows:Publication[],expanded=false)=>rows.length?`<div class="cards">${rows.map(p=>card(p,expanded)).join('')}</div>`:empty('No publications in this section yet.')
const list=(rows:Publication[])=>rows.length?`<div class="rows">${rows.map(p=>`<a href="${link(p)}"><span class="mono">${esc(p.code)}</span><div><h3>${safe(p.doc.title)}</h3><p>${safe(p.doc.summary)}</p><small class="credit">${safe(p.doc.author)}</small></div><span>${p.doc.example?'Example · ':''}${stamp(p)}</span></a>`).join('')}</div>`:empty('New investigations will appear here.')

const focus=[
 ['Threat hunting','/hunting'],['Detection engineering','/hunting#rules'],
 ['Phishing','/research?type=Phishing+investigation'],['Infrastructure &amp; OSINT','/intelligence'],
 ['Digital forensics','/labs#forensics'],['Honeypot research','/research?type=Honeypot+research'],
 ['Malware analysis','/research?type=Malware+analysis'],['Network traffic','/research?category=Network+traffic']
]
function featureGrid(items:string[][]){return '<div class="focus">'+items.map(([,title,text,url])=>`<a href="${url}"><h3>${title}</h3><p>${text}</p></a>`).join('')+'</div>'}

function mission(){
 return `<section class="mission" aria-labelledby="mission-title">
 <h1 id="mission-title">Independent threat research<span aria-hidden="true">.</span></h1>
 <div>
 <p>Strikepoint Security is a cybersecurity research organization. We investigate phishing and malware, trace the infrastructure behind attacks, and publish detection methods that security teams can test.</p>
 <a href="/about">About Strikepoint Security <svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 12h17m-7-7 7 7-7 7"/></svg></a>
 </div>
 </section>`
}

function leadStory(p:Publication){
 const d=p.doc
 return `<section class="lead-story" data-art="${esc(d.art)}">
 <div class="story-copy">
 <div class="kicker">${d.featured?'Featured research':'Latest publication'}${d.example?'<span>Example report</span>':''}</div>
 <h2><a href="${link(p)}">${coverTitle(p)}</a></h2>
 <p>${safe(d.summary)}</p>
 <div class="story-actions"><a class="btn read" href="${link(p)}">${d.type==='Project'?'View project':'Read report'}</a><span>By ${byline(d)}</span>${stamp(p)}</div>
 </div>
 <a class="lead-art" aria-hidden="true" tabindex="-1" href="${link(p)}">${cover(p,true)}</a>
 </section>`
}
export function home(rows:Publication[]){
 const publishedRows=rows.filter(x=>!x.doc.example)
 const pool=publishedRows.length?publishedRows:rows
 const primary=pool.find(x=>x.doc.featured)||pool[0]
 const latest=rows.filter(p=>p!==primary).slice(0,3)
 const investigations=rows.filter(x=>isIn(x.doc,'Investigations')).slice(0,4)
 return shell('/','',`<div class="wrap front">
 ${mission()}
 ${primary?leadStory(primary):''}
 ${latest.length?`<section class="block recent">${head('Latest research','/research','View all research')}${cards(latest)}</section>`:''}
 <section class="block lab-index">
 <div><h2>Strikepoint Labs</h2><p>In our research lab, we use honeypots and network captures to study suspicious activity. We replay it in a controlled environment to see which detection rules catch it and where they miss.</p><a href="/labs">Explore the lab</a></div>
 <div><h2>Research areas</h2><nav class="topics" aria-label="Research areas">${focus.map(([label,url])=>`<a href="${url}">${label}</a>`).join('')}</nav></div>
 </section>
 ${investigations.length?`<section class="block cases">${head('Recent investigations','/intelligence','Threat intelligence')}${list(investigations)}</section>`:''}
 </div>`)
}

export function research(rows:Publication[],params:URLSearchParams){
 const pick=(k:string)=>params.get(k)?.trim().slice(0,150)||''
 const q=pick('q'),type=pick('type'),category=pick('category'),tech=pick('tech'),tag=pick('tag')
 const options=(arr:string[],name:string,label:string)=>`<label>${label}<select name="${name}"><option value="">All</option>${arr.map(x=>`<option value="${esc(x)}" ${pick(name)===x?'selected':''}>${safe(x)}</option>`).join('')}</select></label>`
 const results=rows.filter(p=>{
  const d=p.doc
  const index=[p.code,d.title,d.type,d.summary,d.category,...d.tags,d.author,...d.techniques.flatMap(t=>[t.id,t.name]),d.body,...d.iocs.map(x=>x.value)].join(' ').toLowerCase()
  return (!type||d.type===type)&&(!category||d.category===category)&&(!tech||d.techniques.some(t=>t.id===tech))&&(!tag||d.tags.includes(tag))&&q.toLowerCase().split(/\s+/).every(w=>index.includes(w))
 })
 const filtered=q||category||type||tech||tag
 return shell('/research','Threat Research',area('Threat research','Browse investigations, lab notes, and detection research from Strikepoint Labs.')+`<div class="wrap block">
 <form class="filters" action="/research"><label class="wide">Search<input type="search" name="q" placeholder="Title, keyword or author" maxlength="150" value="${esc(q)}"></label>
 ${options(types,'type','Research type')}${options(categories,'category','Threat category')}${options([...new Set(rows.flatMap(x=>x.doc.techniques.map(t=>t.id)))].sort(),'tech','MITRE ATT&CK')}${options([...new Set(rows.flatMap(x=>x.doc.tags))].sort(),'tag','Tag')}
 <div class="actions"><button class="btn red">Search</button><a href="/research">Reset</a></div></form>
 ${!filtered&&rows.some(p=>p.doc.featured)?head('Featured research')+list(rows.filter(p=>p.doc.featured)):''}
 ${head((filtered?'Search results':'Recent publications')+' <small>'+results.length+'</small>')}
 ${results.length?cards(results,true):empty('No matching publications. Try a broader search or reset the filters.')}</div>`,defaultSummary,!!filtered)
}
export function reportPage(p:Publication,rows:Publication[]){
 const related=rows.filter(x=>x!==p)
 const score=(x:Publication)=>Number(x.doc.category===p.doc.category)*3+Number(x.doc.type===p.doc.type)+x.doc.tags.filter(y=>p.doc.tags.includes(y)).length+x.doc.sections.filter(y=>p.doc.sections.includes(y)).length
 related.sort((a,b)=>score(b)-score(a))
 return shell(link(p),defang(p.doc.title),`<div class="wrap block"><a class="crumb" href="${p.doc.type==='Project'?'/projects':'/research'}">${p.doc.type==='Project'?'All projects':'All research'}</a>${article(p)}
 ${related.length?head('Related research')+cards(related.slice(0,3)):''}</div>`,defang(p.doc.summary),p.doc.example)
}
export function intelligence(rows:Publication[]){
 const data=rows.filter(p=>p.doc.iocs.length&&!p.doc.example),samples=rows.filter(p=>p.doc.iocs.length&&p.doc.example)
 return shell('/intelligence','Threat Intelligence',area('Threat intelligence','Review indicator provenance, confidence, and infrastructure context before using an observation in a detection.')+`<div class="wrap block">
 ${head('Published indicators')}${data.length?`<div class="actions">${downloadLinks('/data/indicators')}</div><p>Values are defanged in both downloads. Review each report before operational use.</p>${iocTable(data,true)}`:empty('No operational indicators have been published.')}
 ${samples.length?`<details class="chapter" open><summary><h2>Example dataset</h2>${icon('ChevronDown')}</summary><p>Reserved examples only. Excluded from bulk exports.</p>${iocTable(samples,true)}<div class="actions">${downloadLinks('/data/'+samples[0].code.toLowerCase())}</div></details>`:''}
 ${head('Infrastructure reports')}${list(rows.filter(p=>isIn(p.doc,'Threat Intelligence')||p.doc.type==='Infrastructure analysis'))}</div>`)
}
export function labs(rows:Publication[]){
 return shell('/labs','Strikepoint Labs',area('Strikepoint Labs','Controlled environments for studying network traffic, validating security tooling, and preserving digital evidence.')+`<div class="wrap block">
 ${head('Project documentation')}${cards(rows.filter(p=>isIn(p.doc,'Strikepoint Labs')||p.doc.type==='Infrastructure analysis'),true)}
 <section id="forensics">${head('Lab methods')}${featureGrid([
 ['Server','Honeypot deployments','Document sensor isolation, allowed traffic, logging boundaries, retention, and the observation window.','/research?type=Honeypot+research'],
 ['Fingerprint','Digital forensics','Preserve the original, hash working copies, and record each custody transfer. Use UTC in timelines.','/research?type=Digital+forensics'],
 ['Braces','Tools and experiments','Record software versions, input data, expected results, and controls. Repeat with one variable changed.','/hunting#rules']])}</section></div>`)
}
export function hunting(rows:Publication[]){
 if(!showExamples()){
  const hunts=rows.filter(p=>isIn(p.doc,'Threat Hunting'))
  return shell('/hunting','Threat Hunting',area('Threat hunting','Field notes on detection logic, telemetry and the evidence behind a hunt.')+`<div class="wrap block" id="rules">${head('Hunt reports')}${hunts.length?list(hunts):empty('No hunt reports have been published yet.')}<a class="crumb" href="/research">Browse all research</a></div>`)
 }
 const samples=[
 ['Sigma','yaml','title: Synthetic Lab Marker\nstatus: experimental\nlogsource:\n    category: process_creation\n    product: windows\ndetection:\n    selection:\n        CommandLine|contains: STRIKEPOINT_TEST_EVENT\n    condition: selection\nfalsepositives:\n    - Authorized lab validation\nlevel: informational'],
 ['YARA','yara','rule Strikepoint_Test_Marker {\n  strings:\n    $marker = "STRIKEPOINT_TEST_EVENT" ascii wide\n  condition:\n    $marker\n}'],
 ['Microsoft Sentinel · KQL','kql','SecurityEvent\n| where EventID == 4688\n| where CommandLine contains "STRIKEPOINT_TEST_EVENT"\n| summarize Events=count() by Computer, bin(TimeGenerated, 1h)'],
 ['Splunk · SPL','spl','index=lab EventCode=4688 CommandLine="*STRIKEPOINT_TEST_EVENT*"\n| stats count by host, user']
 ]
 return shell('/hunting','Threat Hunting',area('Threat hunting','Hunt reports, technical queries, and sample rules for testing how well security tools capture activity.')+`<div class="wrap block">
 ${head('Hunt reports')}${list(rows.filter(p=>isIn(p.doc,'Threat Hunting')))}
 <section id="rules">${head('Detection library')}
 <div class="prose"><p class="notice">Lab examples only. These rules match an inert test string. A match does not establish malicious activity.</p>
 <h3>Hypothesis</h3><p>A known marker should survive collection from a controlled test event to the search index. Compare one labeled event with a clean control. Record the source event ID, ingestion delay, missing fields, and any unexpected matches.</p>
 <p>For process telemetry, confirm command-line collection is enabled and field names match your schema. Test the YARA example against a text fixture containing the marker and a separate control file.</p>
 ${samples.map(([name,lang,text],i)=>`<details class="chapter" ${i===0?'open':''}><summary><h2>${name}</h2>${icon('ChevronDown')}</summary>${codeBlock(text,lang)}</details>`).join('')}
 </div></section></div>`)
}
function person(p:Person,full=false){
 const f=p.profile
 const initials=p.name.split(/\s+/).slice(0,2).map(s=>s[0]).join('')
 const image=/^[a-f\d-]{36}\/[a-f\d-]{36}\.(jpg|png|webp)$/.test(f.avatar)?`<img src="/media/${esc(f.avatar)}" alt="">`:esc(initials)
 const url='/researchers/'+encodeURIComponent(p.slug)
 return `<section class="person"><div class="portrait" aria-hidden="true">${image}</div><div>
 <div class="eyebrow">${safe(f.role||'Security researcher')}</div>
 ${full?`<h1>${safe(p.name)}</h1>`:`<h3><a href="${url}">${safe(p.name)} ↗</a></h3>`}
 ${f.specialty?`<p class="specialty">${safe(f.specialty)}</p>`:''}
 ${f.bio?`<p>${safe(f.bio)}</p>`:''}
 <div class="actions">${f.github&&/^[\w-]+$/.test(f.github)?`<a href="https://github.com/${esc(f.github)}" rel="me noopener">GitHub ↗</a>`:''}
 ${f.linkedin&&/^[\w-]+$/.test(f.linkedin)?`<a href="https://www.linkedin.com/in/${esc(f.linkedin)}/" rel="me noopener">LinkedIn ↗</a>`:''}
 ${full?'':`<a href="${url}">Research &amp; projects</a>`}</div></div></section>`
}
export function researcher(p:Person,rows:Publication[]){
 const work=rows.filter(r=>r.doc.authors?.some(a=>a.slug===p.slug))
 const projects=work.filter(r=>r.doc.type==='Project')
 const reports=work.filter(r=>r.doc.type!=='Project')
 return shell('/researchers/'+p.slug,p.name,`<div class="wrap block"><a class="crumb" href="/about#team">Our team</a>
 ${person(p,true)}${reports.length?head('Published research')+list(reports):''}
 ${projects.length?head('Projects')+cards(projects,true):''}${!work.length?empty('No public work yet.'):''}</div>`,p.profile.bio||defaultSummary)
}
export function projects(rows:Publication[],params:URLSearchParams){
 const q=params.get('q')?.slice(0,120)||''
 const work=rows.filter(({doc:d})=>d.type==='Project'&&[d.title,d.author,d.tools,d.summary,d.repository,d.projectStatus,...d.tags].join(' ').toLowerCase().includes(q.toLowerCase()))
 return shell('/projects','Projects',area('Projects','Tools, field experiments and systems built by the researchers at Strikepoint Labs.')+`<div class="wrap block">
 <form class="actions" action="/projects"><input class="grow" aria-label="Search projects" name="q" value="${esc(q)}" placeholder="Project, researcher or technology"><button class="btn">Search</button></form>
 ${work.length?`<div class="project-list">${work.map(p=>`<section><div class="eyebrow">${esc(p.doc.projectStatus||'Active')} · ${stamp(p)}</div><h2><a href="${link(p)}">${safe(p.doc.title)}</a></h2><p>${safe(p.doc.summary)}</p><p class="credit">By ${byline(p.doc)}</p><div class="actions">${p.doc.tools?`<span class="mono">${safe(p.doc.tools)}</span>`:''}<a href="${link(p)}">Explore project →</a></div></section>`).join('')}</div>`:empty(q?'No matches. Try another search.':'Our first project write-ups are in preparation.')}
 <a class="crumb" href="/labs">Explore Strikepoint Labs</a></div>`,defaultSummary,!!q)
}
export function about(team:Directory={people:[]}){

 const email=team.contact||process.env.CONTACT_EMAIL?.trim()
 return shell('/about','About',area('About Strikepoint Security',team.intro?safe(team.intro):'We’re an independent group of security researchers. We build our own labs, investigate suspicious activity and publish what we learn along the way.')+`<div class="wrap block">
 ${team.people.length?`<section id="team">${head('Who we are')}<div class="people">${team.people.map(p=>person(p)).join('')}</div></section>`:''}
 <div class="prose about"><h2>Inside Strikepoint Labs</h2>
 <p>Our work starts with questions that come up in practice. What can a message header tell us about a suspected phishing attempt? Which events from a honeypot are worth investigating? What does a network capture actually show about how an application communicates?</p>
 <p>We use <a href="/labs">Strikepoint Labs</a> to test those questions. Our <a href="/projects">project write-ups</a> explain how we built the environment. Our <a href="/research">research reports</a> describe the evidence, what we think it means and what remains uncertain.</p>
 <h2>Our mission</h2><p>Make technical investigations useful to defenders. Strikepoint Labs is our research division, where we test ideas in controlled environments and document what the evidence supports.</p>
 <h2>Research methodology</h2><p>Define the question and authorization boundary. Preserve source material, record collection times in UTC, and review independent evidence. Separate confirmed findings from assessments, hypotheses, and unverified claims. State confidence, competing explanations, and collection gaps.</p>
 <p>Where relevant, we use MITRE ATT&amp;CK to describe behaviors and the Diamond Model to examine relationships. STIX 2.1 informs indicator terminology. The CSV and JSON files here are simple tables. TLP 2.0 guides distribution, with public releases restricted to TLP:CLEAR.</p>
 <h2>Ethical research</h2><p>Use owned or expressly authorized environments. Minimize collection, redact personal data, and avoid exposing credentials or live malicious links. Shared infrastructure alone does not establish attribution.</p>
 <h2 id="disclosure">Responsible disclosure</h2><p>For a security issue affecting this site, send the affected page, impact, and a minimal description. Do not access other users’ data or send live samples, credentials, or confidential records. Coordinate a secure channel before sharing sensitive details.</p>
 <p>For third-party vulnerabilities, our approach is to contact the responsible vendor privately, share the evidence needed for remediation, and coordinate release timing based on risk. Material corrections should be recorded in the report’s revision history.</p>
 ${email?`<h2>Contact</h2><p>Send research questions, corrections, and disclosure inquiries to <a href="mailto:${esc(email)}">${esc(email)}</a>.</p>`:''}
 </div></div>`)
}
