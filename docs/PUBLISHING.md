# Publishing with Strikepoint Labs

## Team accounts

Sign in at /admin with email and password. Each person has their own account. Administrators have access to all work, team permissions, the About introduction and contact email. Researchers may release their own work. Contributors save drafts for review. Adding a co-author grants them access to that working copy and its history. Only its lead author or an administrator may change that list. Contributors and secondary authors can request review under Details. Administrators can publish from In review. Everyone should review the live preview before publishing.

Under Team access, reserve the invited email, name, profile address and role. For a pending seat, select Create setup link. Copy it directly to the intended recipient through a private channel. The link and matching email grant the selected role. Never paste links into tickets or public documents. The link works once for 48 hours. Creating another invalidates the previous one. The recipient opens it signed out and chooses their own password. No email is sent automatically. If setup fails after account creation, try normal sign-in first. Never use a new invitation to reset an existing password.

If setup links are disabled, provision a confirmed password login for the reserved address through Supabase Auth. The user must sign in during the invitation window. Cancel stale invitations. Disable access under Team access and revoke Auth sessions when someone leaves. Reassign or remove shared draft access as appropriate.

Under My profile, edit the public name, title, specialties, portrait, bio and social handles. Supply only the portion after github.com/ or linkedin.com/in/. Changes update the public profile immediately. Published bylines are snapshots and refresh on republication.

## Projects and repository imports

Open Projects and choose New project for a structured report. Fill in status and tools. Use the Files tab for screenshots. A published project appears in /projects and on the author pages. Select other appropriate sections under Details. Readers see a repository button only when the public repository field is filled.

Open GitHub in the workspace to start a project, or the GitHub tab of any draft to append material. A public repository URL works without connecting an account. For private work, each researcher should select repositories on GitHub, install the app on only those repositories, choose Connect GitHub and enter the displayed code on GitHub. Check the app name and permissions before approving. Stay on the page until authorization completes. Choose My repositories to refresh the list.

Open a repository to inspect its current default branch. Leave the file path blank for the README or choose a Markdown, source or image path. Markdown and fenced code append to the draft. Attach images individually in an existing draft. The importer omits ordinary inline remote images. Review formatting and remove unsupported image references before publishing. Use Check for updates to compare the last imported commit with the current head. No background sync occurs. The editor retains the last source reference privately. Never assume imported text is safe to share. Review links, secrets, identities, licenses and screenshots, especially for private repositories. The author, administrators and collaborators can see the draft. Disconnect clears the local session. Revoke app access or change selected repositories in GitHub settings for permanent removal.

## From notes to a report

1. Sign in at /admin. Pick a starting template beside **New publication**. Select that button to open a working copy. A blank report also works.
2. Open **Write**. Give the report a descriptive title and a short summary. Use the summary to explain the question and why the reader should care. Write the evidence in Markdown. Delete unused sections entirely. All template instructions in brackets must be replaced or removed for release.
3. Choose **Save draft**. The database assigns the permanent report identifier, for example SP-2026-001. It uses the UTC year of first save and a serialized counter. A draft that never goes live still reserves its number. The public URL uses the lower-case report ID and stays stable across title changes.
4. In **Details**, select type, category, relevant sections, co-authors, cover, tags, confidence, and sharing designation. Multiple featured reports can appear on the library page. The newest featured real publication leads the homepage. Use date overrides for backfilled reports. Otherwise the first publication and most recent release timestamps come from PostgreSQL.
5. Under **Evidence**, add any supported ATT&CK mappings and indicators. Under **Files**, upload redacted material. Select **Insert image** to place a screenshot at the Markdown cursor, then edit its alt text. The image opens full size in the public reader. Unembedded files are listed at the end of the report.
6. Review the live preview. **Expand** gives the full reading layout. Changes in this form remain unsaved until a save or state action succeeds. The preview is rendered by the server and requires an active editor session.
7. Export a Markdown copy if desired. Recheck all labels, data sources, dates, attachments and redactions. Set the report to TLP:CLEAR only when distribution is authorized. **Publish** immediately releases the report and every attached file. There is no scheduling queue.
8. Verify the public link, category listings, related links, downloads and print output while signed out.

## Lifecycle

| Action | Working copy | Public result |
| --- | --- | --- |
| Save draft | Creates or updates a private version | Nothing is published |
| Save changes | Preserves pending edits to a live report | Previous snapshot stays live |
| Publish or publish update | Saves and releases the current version | Replaces the visible snapshot atomically |
| Unpublish | Saves the current copy as a draft | Removes the public page and file access |
| Archive | Saves the report with archived status | Removes the public version |
| Restore to drafts | Makes an archive editable again | Remains private |

Every successful change is written to sp_history. The editor checks the version before committing. If another tab saved first, export your work, reload the newer version and reconcile the changes. There is no automatic merge. Archive is reversible. Public release cannot recall downloaded files, feeds, copies or search caches.

## Where a report appears

- Every release appears in Threat Research. New reports and featured work appear on Home.
- Threat hunt and Detection engineering appear under Threat Hunting. Honeypot research, Digital forensics and Infrastructure analysis appear in Labs.
- Phishing, infrastructure, malware and forensics investigations qualify for Recent investigations. Check **Also list in** for additional placements.
- Infrastructure reports and reports with indicators appear under Intelligence. Samples are clearly labeled and omitted from the aggregate datasets, RSS and sitemap.
- Changing a working copy to a restricted label does not withdraw its previous snapshot. Use **Unpublish** immediately if the existing release must be withdrawn.

## Markdown conventions

Use one or two hash marks for a major, expandable section. The title comes from Details or Write, so a duplicate heading is unnecessary. Smaller headings stay inside their parent section. Tables use GitHub-flavored Markdown. Source HTML is displayed as text. Do not embed scripts, remote images or HTML diagrams.

```markdown
## Investigation methodology

Review the collection window and identify missing logs.

| Evidence | Source | Limitation |
| --- | --- | --- |
| Test event | Controlled lab | Synthetic fixture |

> [!CONFIRMED] State the supported observation and cite the evidence.

> [!ASSESSMENT] Explain what you infer and the strongest alternative.

> [!HYPOTHESIS] State what evidence would confirm or disprove the idea.

> [!UNVERIFIED] Identify the unresolved source or gap.

## References

[MITRE ATT&CK](https://attack.mitre.org/)
```

Fenced blocks tagged `timeline` use one timestamp and event per line. A `network` block uses a separate path on each line. The renderer creates simple node-and-connection diagrams with text labels. For complex topologies, insert a redacted PNG diagram with meaningful alt text.

````markdown
```timeline
YYYY-MM-DD 14:00 UTC | Preserve the authorized source
YYYY-MM-DD 14:30 UTC | Review the collection scope
```

```network
Endpoint -> Collector -> Analyst
Collector -> Restricted archive
```

```sql
SELECT event_time, event_type
FROM lab_events
ORDER BY event_time;
```
````

The editor includes these snippets under **Insert block**. Code highlighting is lexical and works best with SQL, Sigma YAML, YARA, JSON, KQL and common scripting syntax. Public copy buttons copy the displayed defanged text. Check code containing dotted identifiers before reusing it.

### Citations and data

Use explicit Markdown links for verified references. The publication renderer makes HTTPS links clickable only for approved hosts. The default list is in lib/render.ts. Additional exact host names can be set with REFERENCE_HOSTS, for example a trusted vendor's documentation hostname. Review hosts for redirects and user-generated content before adding them. Other references are displayed as defanged text. A URL or domain recorded as an indicator suppresses reference links to that host in the same report. Avoid publishing sensitive query strings anywhere.

Enter raw values for IPv4, IPv6, domain, HTTP(S) URL, MD5, SHA-1, SHA-256, or SHA-512. Use ASCII host names or Punycode. Supply observation date, confidence, source, and context. Explain shared hosting, data age and false-positive concerns. Reserved examples must stay labeled and must never enter a blocklist. CSV and JSON are review datasets. The reader replaces dots in domains and IPv4 addresses and defangs URL schemes. It also neutralizes spreadsheet formula prefixes in generated CSV. These files are not STIX bundles.

### Uploads and imports

- Use redacted screenshots or small TXT, JSON, or CSV attachments. No executables, archives, raw malware, SVG, HTML, PDF or packet captures. Record a sample hash or a redacted summary instead. Image decoding is capped at 36 million pixels. Images are re-encoded without metadata and may change byte-for-byte. Retain forensic originals separately.
- Uploads go directly from the authenticated server to a private Supabase bucket using opaque names. The Files tab associates a reference with the report. Save after uploading. Detaching removes the reference from the working copy. Publish the updated version or unpublish to change existing public access. Remove Markdown references to detached images too.
- Import a UTF-8 Markdown report with **Import .md**. A leading level-one title is extracted from ordinary Markdown. Review any front matter, replace remote images and reinsert attachments. Markdown exported here includes an encoded metadata comment with tags, indicators and file references. This is reversible encoding, not encryption. Treat exports like the source material.
- Reimport a file with attachment references into its original report. To move it elsewhere, remove the first metadata comment, reattach the files and rebuild structured fields. Binaries are never embedded in Markdown.
- Nine templates and four examples are included as files. Regenerate them with `node scripts/export-examples.mjs` after changing the template definitions or examples. That script overwrites the corresponding bundled files.

## Analysis and release checklist

- Define authorization, scope, observation window, source reliability and evidence handling. Use UTC timestamps.
- Distinguish evidence from assessments. High confidence requires strong, corroborated evidence. Moderate confidence indicates meaningful support with gaps. Low confidence indicates fragmentary evidence or material competing explanations. Unassessed means no judgment has been reached.
- Cite the behavior behind each [MITRE ATT&CK](https://attack.mitre.org/) technique or sub-technique. The editor validates ID structure. Verify the current technique, name and applicability yourself.
- When useful, consider adversary, capability, infrastructure and victim as separate vertices in the Diamond Model. Record unknowns explicitly. The [STIX 2.1 specification](https://docs.oasis-open.org/cti/stix/v2.1/os/stix-v2.1-os.html) is a terminology reference.
- Apply [FIRST TLP 2.0](https://www.first.org/tlp/) based on the source's distribution instructions. Confirm permission for disclosure separately. Only TLP:CLEAR can be released through this site.
- Confirm consent, remove identifiers and secrets, check citations and align release timing with affected parties. Inspect every downloadable artifact independently. Correct substantive errors with a dated note under Revision History.

These conventions guide editorial decisions. They do not imply certification or formal framework compliance.
