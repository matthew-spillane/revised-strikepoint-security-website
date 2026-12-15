# Strikepoint Security

A publication site and a private Markdown workspace for Strikepoint Labs. The public frontend, administration area, feeds and downloads all use the same server-side request handler. The default production target is Next.js App Router on Vercel with a dedicated Supabase project.

## Start here

1. Install Node.js 24 LTS. Unzip the project and open a terminal in the folder containing package.json.
2. To explore the four public examples immediately, run `node serve.mjs` and open [localhost:3000](http://localhost:3000). Stop with Ctrl+C. This standalone entry point requires no package installation for public reading. It uses the real server. Publishing stays disabled without Supabase. Image processing requires the installed dependencies.
3. For development and deployment, install the packages and copy the environment template.

```powershell
npm install
Copy-Item .env.example .env.local
npm run dev
```

On macOS or Linux, use `cp .env.example .env.local`. Keep the development URL exactly `http://localhost:3000`. If the port changes, update SITE_URL and restart. Run only one server on the port at a time. For the portable entry point with configuration, use `npm run standalone`.

This distribution includes package.json and a vendored Markdown lexer with its license. Generate package-lock.json with the first successful npm install, review the resolved versions and commit the lockfile. Use `npm ci` thereafter. No secrets are supplied.

## Configure Supabase

Use a new project for this site. The migration assumes Supabase Auth, Storage, and the public Data API schema. Existing permissive policies on a shared project could defeat the intended isolation.

1. In Authentication settings, **disable new user signups**. Disable anonymous sign-ins, unused external providers, and unneeded account linking. Retain email/password sign-in. Set the Supabase Site URL to https://www.strikepointsec.com/admin. Do not enable public signup to create the editor.
2. Run [the foundation migration](supabase/migrations/202612130001_strikepoint.sql) and then [the team migration](supabase/migrations/202612140001_team.sql) once in order. For an existing v1 installation, apply only the team migration. Check the legacy editors list first because all existing editors will retain administrator access.
3. In Authentication → Users, create an email/password user directly, confirm the correct email, and set a long unique password. Copy that user's UUID. Use [admin.sql](supabase/admin.sql) in SQL Editor, replacing the placeholder with this UUID. A user without this separate membership cannot enter the editor.
4. In the project API settings, copy the project URL and **publishable** key. Put both in .env.local. A legacy anon key is also supported. Keep any administrative key separate from the publishable key. Standard publishing needs only the publishable key.
5. Restart the server. Open [/admin](http://localhost:3000/admin) and sign in. Confirm an incognito visitor cannot access /api/reports or an unpublished attachment. Test a draft, a public example, and unpublishing before the real launch.
6. Use Team access to disable an account, revoke sessions in Supabase Auth and verify access is denied. Use Supabase for password resets.

The app uses Supabase Auth, PostgREST RPC, and private Storage over HTTPS. Requests forward the user's short-lived access token from a same-site HttpOnly cookie. Production cookies require HTTPS. The token expires after its configured lifetime or one hour, whichever comes first. No refresh token is stored. After expiry, sign in again in another tab and retry the save. The browser keeps unsaved work in the open form only. Save frequently. Signing out clears the cookie. Access tokens already issued can remain usable until expiration, so disable the affected member immediately after a suspected compromise.

## Configuration

| Name | Local or preview value | Production value |
| --- | --- | --- |
| SITE_URL | http://localhost:3000 | https://www.strikepointsec.com |
| SUPABASE_URL | Isolated Supabase project URL | Production project URL |
| SUPABASE_PUBLISHABLE_KEY | Matching publishable key | Production publishable key |
| SHOW_EXAMPLES | true | false when ready to remove the training reports |
| CONTACT_EMAIL | research@strikepointsec.com is a proposed address | Replace with a verified receiving mailbox |
| REFERENCE_HOSTS | Optional comma-separated domain names | Only reviewed exact HTTPS citation hosts |

Every setting is server-side. SITE_URL is also the permitted Origin for all editor writes and the base for canonical links. Use the actual host, with no path. Redirect other hosts to it. Preview deployments need their own matching origin to accept sign-in. Use an isolated project for preview or leave both database values empty. With no configured database the four labeled examples appear unless explicitly disabled. A partial or failing database configuration returns an error instead of showing substitute data.

## Team configuration

Setup links are optional. Use a dedicated Supabase secret key as SUPABASE_SECRET_KEY only on the trusted production server. Store as a Vercel Secret, exclude previews, and keep it out of client code. It has broad project privileges. Its only uses in this application are consuming an invitation and creating the matching new Auth account. Keep signups disabled. Limit /api/activate and /api/login at the edge.

For GitHub, register a GitHub App with expiring user tokens and device flow enabled. Disable webhooks. Request only Contents read-only and the required Metadata read-only. Allow other accounts to install if needed. In Supabase SQL Editor, substitute your public client ID and app slug.

```sql
update strikepoint_private.settings
set details=details || jsonb_build_object('githubClient','YOUR_CLIENT_ID','githubApp','your-app-slug')
where singleton;
```

No GitHub password, private key or client secret is needed. Access tokens are encrypted in a session-bound HttpOnly cookie. Authorization expires at sign-out or session expiry. Each researcher must independently install and authorize access. See [team and publishing instructions](docs/PUBLISHING.md).

## Publish research

Read [the editorial guide](docs/PUBLISHING.md). Start from the template picker in /admin, an importable file in [templates](templates), or a worked example in [examples](examples). Each built-in example is read-only. To adapt one, create a blank publication and import its .md file. Replace the training material, remove synthetic indicators, correct the dates, and clear the example flag after review. Set SHOW_EXAMPLES=false and redeploy to hide all bundled examples. Reports saved to Supabase are independent of that setting.

## Verify the build

```sh
npm test
npm run check
npm run build
npm start
```

The test suite uses Node's test runner. It includes HTTP smoke tests, publication rendering, restrictions on input and uploads, protected endpoints, and a test-only simulation of the service transport. The simulation never runs inside the application. The GitHub Actions workflow also builds and starts Next.js, checks its routes and exercises the real migration in a disposable PostgreSQL instance with stand-ins for Supabase auth and storage tables. That check does not verify actual hosted Auth or Storage behavior. Never execute tests/policies.sql on a real project.

For an end-to-end service test, configure a separate, disposable Supabase project using the steps above. Copy .env.example to .env.test, set the test project values and add TEST_EMAIL, TEST_PASSWORD and TEST_DISPOSABLE=yes. Use `npm run integration`. The test calls the real request handler against that project. It briefly publishes a synthetic example and verifies attachment visibility, an edit, a conflict, unpublishing, archiving and restoring. It leaves an archived report, revision records and a private file. Do not use a live site. Delete the disposable project when finished.

## GitHub and Vercel

### Existing deployment

The GitHub branch `claude/strikepoint-marketing-site-0aRMK` deploys to [www.strikepointsec.com](https://www.strikepointsec.com) through Vercel. Create a separate branch for a preview and verify the build and database checks before merging. The production connection is scoped to Production. Preview builds use the bundled examples and disable sign-in unless configured with a separate test database.

Route 53 hosts DNS. Keep the apex A record name blank in the Route 53 console. Typing an @ there creates a literal subdomain. Vercel redirects the apex to www. Keep SITE_URL aligned with the final HTTPS origin so editor writes, RSS and canonical links use the same host. The auth redirect includes /admin while SITE_URL has no path. Leave CONTACT_EMAIL unset until the public inbox has been verified.

### New installations

1. Create a private, empty GitHub repository. Use the unpacked application directory as the repository root. The root must contain package.json, app, public, lib and supabase. Keep the separate offline HTML preview outside the repository. After the initial successful install and checks, run the commands below with your actual repository URL.

```sh
git init
git add .
git status
git commit -m "Build Strikepoint Security research platform"
git branch -M main
git remote add origin https://github.com/YOUR-ACCOUNT/strikepoint-security.git
git push -u origin main
```

2. Review git status before committing. Never include .env.local, .env.test, account information, evidence or raw unpublished investigations. Only .env.example is intended for source control.
3. In Vercel, import the repository as a new project. Choose Next.js, Node 24, the repository root, and the default Next output directory. Use `npm run build`. Do not select static export. The project needs server-side routes.
4. Configure the table above in Project Settings → Environment Variables. Use separate production and preview values. Deploy and review the logs and checks. Confirm HTTP 200 on /, /research, /feed.xml and /sitemap.xml. Confirm /api/reports returns 401 before sign-in. Test the actual production build on a staging host with matching SITE_URL.
5. Add the domain in Vercel after testing. Follow its project-specific DNS instructions. Keep the previous deployment available for rollback. Preserve MX and email authentication records. Redirect the apex to www. Confirm HTTPS and SITE_URL, then deploy after any environment changes.
6. Configure a rate limit on POST /api/login at the hosting edge, retain provider authentication rate limits, and monitor authentication failures and usage. Confirm a non-editor account is refused. Check the site in a signed-out window after every release.

Ordinary reports are read on request, so publishing and withdrawing reports require no rebuild. The examples, design, reference host configuration and editorial templates ship with the code.

## Architecture and operating limits

- app/[[...path]]/route.ts is the Next.js App Router entry point for GET and POST. It serves complete server-rendered HTML through Web Response objects. The client modules in public add dialogs, editing, and preview behavior without requiring a client-side rendering framework. The standalone server uses the same handler.
- lib/http.ts handles routing, write Origin checks, request limits, private responses and security headers. lib/db.ts is the only Supabase transport. lib/domain.ts validates input. lib/render.ts converts allowlisted Markdown tokens to escaped HTML, renders reports and builds defanged datasets.
- The working version and live snapshot are separate. Public access is limited to published rows and referenced objects. The public Data API exposes raw published Markdown and metadata. Never put a secret in a published field, including hidden text. Defanging applies to the reader and generated IOC exports, not the source data or manually uploaded attachments.
- The editor supports 160,000 characters of Markdown, up to 500 indicators, 60 mappings and 30 files per report. Individual file limits are 3 MiB before and after image processing. Keep the JSON request under 1.4 MB. The collection is designed for an independent lab with a modest report library. Public requests read published records in pages of 100. Before scaling, move full-text search and pagination into PostgreSQL and split the editor listing from its report bodies.
- Review backups for both the database and Storage, restore procedures, data retention and hosting limits. Detached uploads and archived data remain private. Remove unreferenced files only after checking sp_history, sp_reports and sp_publications. This application does not automatically delete evidence or scan attachments for malware.
- The project uses server-side checks and PostgreSQL RLS. Approved accounts are trusted publishers. Access to the database project itself is privileged. This is a publication workspace for redacted research, not an evidence vault.

## Reference documentation

- [Supabase authentication settings](https://supabase.com/docs/guides/auth/general-configuration), [API keys](https://supabase.com/docs/guides/api/api-keys), [row-level security](https://supabase.com/docs/guides/database/postgres/row-level-security) and [Storage policies](https://supabase.com/docs/guides/storage/security/access-control)
- [Next.js Route Handlers](https://nextjs.org/docs/app/getting-started/route-handlers), [Tailwind CLI](https://tailwindcss.com/docs/installation/tailwind-cli), [Vercel and GitHub](https://vercel.com/docs/git/vercel-for-github) and [Vercel domains](https://vercel.com/docs/domains/working-with-domains/add-a-domain)
- Icons are derived from Lucide. See docs/lucide-license.txt. The vendored Marked lexer is version 17.0.5. See lib/vendor/marked-license.md. The site renders the tokens with its own allowlist. The five original editorial illustrations are included as WebP files. Each report uses the artwork chosen under Details. The homepage leads with the newest featured real publication, falling back to the newest real release. Bundled examples never displace a real lead story.
