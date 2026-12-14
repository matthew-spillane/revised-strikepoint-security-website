import {blank,types} from '../public/model.js'
import type {Publication,Report} from './domain.ts'

function sample(n:number,format:number,fields:Partial<Report>):Publication{
 const when='2026-01-0'+(5-n)+'T12:00:00.000Z'
 return {id:'example-'+n,code:'SP-EX-00'+n,published_at:when,revised_at:when,
 doc:{...blank(types[format]),...fields,example:true,author:'Strikepoint Labs'}}
}
export const examples=[
 sample(1,1,{title:'Phishing Infrastructure Investigation',featured:true,tags:['Email security','DNS','OSINT'],
 summary:'What email headers, redirects, and DNS records can tell us about a suspicious link, and where the evidence stops.',
 body:`## Executive Summary

This example uses reserved names and documentation addresses. It describes a reporting method. No message was collected and no infrastructure was identified as malicious.

## Message evidence

Preserve the original message and note who supplied it. Record the visible sender separately from the envelope sender and authentication results.

| Artifact | Record | Important limitation |
| --- | --- | --- |
| Header | Receiving system and time | Sender-provided fields can be inaccurate |
| Link | Original destination | A visible label may differ from the destination |
| DNS record | Source and observation time | Shared hosting can explain overlap |

## Evidence timeline

`+ '```timeline\nIntake | Preserve the message and redact personal information.\nReview | Compare trusted header fields with mail gateway records.\nAssessment | Record missing evidence and alternative explanations.\n```'+`

## Infrastructure Analysis

> [!HYPOTHESIS] Two messages might use the same landing page. Compare independently recorded destinations before grouping them.

> [!UNVERIFIED] A shared hosting provider alone does not establish a relationship between senders.

## Detection Opportunities

Review mail gateway records for the documented destination, then compare activity against expected business use.

## References

[MITRE ATT&CK — Spearphishing Link](https://attack.mitre.org/techniques/T1566/002/)`,
 iocs:[{type:'Domain',value:'portal.example.org',confidence:'Unassessed',observed:'2026-01-04',source:'Documentation example',notes:'Reserved domain. Do not block.'},{type:'IPv4',value:'192.0.2.10',confidence:'Unassessed',observed:'2026-01-04',source:'Documentation example',notes:'Synthetic address only.'}],
 techniques:[{id:'T1566.002',name:'Spearphishing Link',notes:'Illustrative mapping only. Confirm delivery evidence before applying this label.'}]}),
 sample(2,4,{title:'Cloud-Based Honeypot Deployment and Threat Analysis',tags:['Honeypots','Telemetry','Cloud'],sections:['Strikepoint Labs','Threat Hunting'],
 summary:'How to isolate a cloud sensor and check for duplicate log entries before counting connections.',
 body:`## Research Question

Which event fields would let a reviewer distinguish repeated connections from duplicate log delivery? This project outline contains no observed traffic.

## Deployment and Isolation

Document tenancy, network boundaries, outbound restrictions and retention. Use an isolated environment and synthetic credentials.

`+'```network\nIsolated sensor -> Log collector -> Review queue\nLog collector -> Restricted archive\n```'+`

## Telemetry Review

> [!HYPOTHESIS] Repeated event IDs may indicate duplicate delivery. Compare source timestamps with ingestion timestamps before counting events.

`+'```sql\nSELECT event_id, COUNT(*) AS copies\nFROM lab_events\nGROUP BY event_id\nHAVING COUNT(*) > 1;\n```'+`

## Limitations

This example query assumes a unique source event ID. Without that guarantee, duplicates require additional review. A sensor records only what reaches its own interface.`}),
 sample(3,5,{title:'WebRTC Network Traffic and Communication Architecture Analysis',category:'Network traffic',tags:['WebRTC','Packet analysis','Privacy'],
 summary:'Compare a packet capture with the selected WebRTC candidate pair to distinguish direct and relayed media.',
 body:`## Scope

Use two systems under your control. Record consent, software versions, collection times and the boundaries of the capture. No communication platform was tested for this example.

## Candidate media paths

`+'```network\nPeer A -> Peer B\nPeer A -> TURN relay -> Peer B\n```'+`

## Artifact Review

| Question | Evidence to retain |
| --- | --- |
| Which path was selected? | Selected candidate pair and timestamps |
| Did the path change? | Session event log and packet metadata |
| Who had access to the capture? | Custody and redaction record |

> [!ASSESSMENT] A capture at one endpoint cannot establish how another system stores data.

## References

[IETF RFC 8445 — Interactive Connectivity Establishment](https://www.rfc-editor.org/rfc/rfc8445)`}),
 sample(4,6,{title:'Threat Infrastructure Discovery Using OSINT',tags:['OSINT','Infrastructure','Attribution'],
 summary:'Two domains share an IP address. What other evidence would support a connection between their operators?',
 body:`## Scope and Sources

This worksheet uses no live targets. List the publisher, original observation window, retrieval date and collection limitations of each source.

## Relationship Review

| Relationship | Competing explanation |
| --- | --- |
| Shared IP address | Multiple customers on one platform |
| Similar certificate | Provider-managed issuance |
| Repeated page layout | Common public template |

## Diamond Model Assessment

Record infrastructure and capability separately. Leave the adversary and victim fields unknown until evidence supports them.

> [!UNVERIFIED] No connection to a named actor is asserted in this example.

## Limitations

Recheck historical relevance and independence before using a source to corroborate another report.`})
]
