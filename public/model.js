// Shared by the server, import/export tools and the browser editor.
export const formats = {
  'Technical report': ['Executive Summary','Key Findings','Research Scope','Background and Context','Investigation Methodology','Technical Analysis','Infrastructure Analysis','Attack Chain','Tactics, Techniques, and Procedures','MITRE ATT&CK Mapping','Indicators of Compromise','Detection Opportunities','Mitigation and Recommendations','Intelligence Assessment and Confidence','Limitations','Conclusion','References','Revision History'],
  'Phishing investigation': ['Executive Summary','Message Provenance and Scope','Header and Authentication Review','Delivery Timeline','Infrastructure and Redirects','Confirmed Findings','Indicators of Compromise','Defensive Actions','Limitations and Confidence','References'],
  'Threat hunt': ['Hypothesis','Scope and Time Window','Data Sources and Coverage','Hunting Query','Baseline and Exceptions','Investigation Findings','Confidence and Limitations','Detection Follow-up','References'],
  'Malware analysis': ['Executive Summary','Sample Provenance and Hashes','Analysis Environment','Static Observations','Behavioral Evidence','MITRE ATT&CK Mapping','Indicators of Compromise','Detection Opportunities','Limitations and Confidence','References'],
  'Honeypot research': ['Research Question','Deployment and Isolation','Telemetry and Retention','Observation Window','Data Quality','Observed Behavior','Analytical Assessment','Limitations','References'],
  'Digital forensics': ['Case Scope and Authorization','Chain of Custody','Acquisition and Integrity','Tools and Versions','Artifact Review','Timeline','Findings','Alternative Explanations','Limitations','References'],
  'Infrastructure analysis': ['Executive Summary','Scope and Sources','Evidence Timeline','Relationships','Diamond Model Assessment','Alternative Explanations','Indicators of Compromise','Confidence and Limitations','References'],
  'Security advisory': ['Summary','Affected Versions','Impact and Severity','Evidence and Exposure','Mitigation','Verification','Coordinated Disclosure Timeline','References','Revision History'],
  'Project':['Overview','Architecture','Tools and Technologies','Implementation','Screenshots','Results','Limitations','Related Research'],
  'Detection engineering': ['Detection Objective','Hypothesis','Required Telemetry','Detection Logic','Test Cases','False Positives','Triage Guidance','Coverage Gaps','MITRE ATT&CK Mapping','References']
}
export const types=Object.keys(formats)
export const categories=['Phishing','Cloud security','Network traffic','Infrastructure','Credential abuse','Malware','Endpoint','Vulnerability','Other']
export const sections=['Investigations','Threat Hunting','Strikepoint Labs','Threat Intelligence']
export const confidence=['Unassessed','Low','Moderate','High']
export const tlps=['TLP:CLEAR','TLP:GREEN','TLP:AMBER','TLP:AMBER+STRICT','TLP:RED']
export const indicators=['IPv4','IPv6','Domain','URL','MD5','SHA-1','SHA-256','SHA-512']
export const artworks=['phishing','cloud','network','osint','detection']
export const inserts={
  'Table':'| Artifact | Source | Interpretation |\n| --- | --- | --- |\n| [item] | [source] | [assessment] |',
  'Timeline':'```timeline\nYYYY-MM-DD HH:MM UTC | Evidence received\nYYYY-MM-DD HH:MM UTC | Review completed\n```',
  'Network diagram':'```network\nClient -> Resolver -> DNS service\nClient -> Web service\n```',
  'Code':'```sql\nSELECT event_time, event_type FROM lab_events ORDER BY event_time;\n```',
  'Finding':'> [!CONFIRMED] Replace with a finding supported by evidence.',
  'Assessment':'> [!ASSESSMENT] Explain your reasoning and confidence.',
  'Hypothesis':'> [!HYPOTHESIS] State a testable hypothesis.',
  'Unverified':'> [!UNVERIFIED] Describe the information gap.',
  'Reference':'[MITRE ATT&CK](https://attack.mitre.org/)'
}
const prompts={
  'Executive Summary':'State what prompted the investigation, the strongest finding and the action readers can take.',
  'Key Findings':'Separate observed evidence from interpretation. Use the finding and assessment callouts.',
  'Research Scope':'Record authorization, systems, dates in UTC, exclusions and collection boundaries.',
  'Diamond Model Assessment':'Consider adversary, capability, infrastructure and victim. Mark unknown vertices explicitly.',
  'MITRE ATT&CK Mapping':'Use the mapping fields for each supported technique. Explain what evidence supports each mapping.',
  'Indicators of Compromise':'Use the structured indicator fields for values, dates, confidence, context and sources. Note expiry and shared services.',
  'Intelligence Assessment and Confidence':'Explain source reliability, corroboration, alternatives and what would change your judgment.',
  'Revision History':'Record the date, editor and reason for each material change.',
  'References':'Cite sources with publisher, title, date and a verified URL. Do not link indicators.',
  'Hypothesis':'State a falsifiable prediction and describe the evidence that would disprove it.',
  'Chain of Custody':'Record the custodian, time, transfer and integrity verification. Redact private identifiers.',
  'Detection Logic':'Provide a versioned rule, its expected data fields and its intended scope.',
  'Limitations':'Record missing telemetry, sample bias, competing explanations and unresolved questions.'
}
export function template(type){
  return (formats[type]||[]).map(x=>'## '+x+'\n\n['+(prompts[x]||'Document '+x.toLowerCase()+' here. Remove this section if unused.')+']').join('\n\n')
}
export function blank(type=types[0]){
 const i=types.indexOf(type)
 return {title:'',summary:'',author:'Strikepoint Labs',type,category:categories[[8,0,4,5,1,6,3,7,8,6][i]],tags:[],sections:[[0],[0,3],[1],[0,2],[2],[0,2],[0,3],[3],[2],[1]][i].map(n=>sections[n]),confidence:confidence[0],tlp:tlps[0],featured:false,example:false,art:artworks[[2,0,4,4,1,2,3,4,2,4][i]],body:'',iocs:[],techniques:[],files:[],date:'',revision:''}
}
export function exportText(doc){
 const {body,sourceInfo,review,authors,coauthors,...metadata}=doc
 return '<!-- strikepoint-v1 '+encodeURIComponent(JSON.stringify(metadata)).replaceAll('-','%2D')+' -->\n'+body
}
export function importText(text){
 const header=text.match(/^<!-- strikepoint-v1 (\S+) -->\r?\n/)
 if(header){
   const meta=JSON.parse(decodeURIComponent(header[1]))
   const base=blank()
   for(const key of [...Object.keys(base),'repository','projectStatus','tools'])if(Object.hasOwn(meta,key))base[key]=meta[key]
   return {...base,body:text.slice(header[0].length)}
 }
 const title=text.match(/^#\s+([^\n]+)\r?\n/)
 return {...blank(),title:title?.[1].trim()||'',body:title?text.slice(title[0].length).trimStart():text}
}
