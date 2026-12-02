# CAD Construction — Full-Stack Website

This package upgrades the **approved CAD Construction visual design** into a working full-stack website. The original photography-led homepage, white split-photo hamburger menu and dark footer are retained. Content, projects and official details are based on the client's *CAD Construction — Website Requirements Document*, dated 26 November 2026. **Illustrative projects and unverified company information are still clearly identified and must be replaced before launch.**

## One-minute local setup

**Requirements:** Node.js 22.16+; no `npm install` or external JavaScript packages are needed.

1. Extract the ZIP and open a terminal inside `CAD-Construction-Production`.
2. Run `cp .env.example .env` on macOS/Linux or `copy .env.example .env` on Windows.
3. Run `npm run admin:create`. Enter a real administrator email and a unique password (minimum 12 characters). For non-interactive deployment, `CAD_ADMIN_EMAIL` and `CAD_ADMIN_PASSWORD` environment variables are supported by the script; never commit or share them.
4. Run `npm start` (or `./start.sh` on macOS/Linux, `START-WINDOWS.bat` on Windows).
5. Open **http://localhost:8080**. The content manager is at **http://localhost:8080/admin**.

The app starts in **staging mode** (`SITE_LIVE=false`). It deliberately tells search engines not to index this preview. The SQLite database and private CVs are created in `./runtime/`, not under `public/`. The `.gitignore` excludes runtime data and secrets.

## Working features

| Feature | Implementation |
|---|---|
| Original responsive website | Existing CAD UI, split-photo navigation and dark footer preserved |
| Pages | Home, About, Services, Projects, project detail, Impact template, Careers, Contact, legal, branded 404 |
| Project catalogue | Search, sector filters, URL-based pagination, detail facts, grouped gallery/lightbox, related projects |
| Enquiries | Server-side validation, secure SQLite storage, up to 3 private attachments (PDF/JPG/PNG, max 10 MB each) |
| Job applications | Server-side validation, private CV upload (PDF/DOC/DOCX, max 5 MB), admin review |
| Newsletter | Consent-based database subscriptions, deduplication, CSV export, optional Mailchimp sync |
| Content management | Authenticated admin/editor roles, draft saving and publishing, galleries, image uploads, contact info, service text, project flags and SEO metadata |
| Admin dashboard | Real enquiry/application/subscriber records, status updates, secure attachment downloads, exports, account management, password changes |
| Email | Optional Resend integration for staff notifications and automated receipt emails; records still save if mail is not configured |
| SEO | Clean public URLs, server-side per-route metadata, canonical tags, Open Graph, JSON-LD, robots.txt and XML sitemap |
| Analytics | First-party events and optional Google Analytics, only after the visitor accepts optional cookies |
| Security | Scrypt-hashed passwords, HTTP-only cookies, CSRF protection, authorization, input and file checks, CSP and rate limits |
| Deployment | Dockerfile, Docker Compose, local scripts, health endpoint and backup tool |

## CMS workflow

At `/admin`, sign in using an account created with the CLI. Click through the sections to review enquiries, career applications and subscribers. Update draft page copy, statistics, URLs, gallery JSON, open roles, approved legal text and project entries. Upload photos into the image fields. Click **Save Changes** to persist your draft, then **Publish Changes** to replace the public content. A publish updates the database immediately, but **it does not automatically enable public indexing**. You can export/import the complete content JSON as a backup.

The **administrator** role can add team accounts and manage everything; **editor** can edit content and review submissions but cannot create users. Admin sessions last 12 hours. Public users cannot view private data or download submitted files.

**Project launch rule:** Sample portfolio records are **not real CAD projects**. Replace each with verified facts and approved photography; tick its *Verified CAD Construction project* checkbox only after checking. The launch checker also requests actual company figures, social details, address, phone and approved legal pages.

## Email notifications (Resend)

In `.env`, set:

```env
RESEND_API_KEY=your_resend_api_key
MAIL_FROM=website@your-verified-domain.example
MAIL_TO=your-team-inbox@example.com
```

`MAIL_FROM` must be verified with the provider. **Do not use example addresses in production.** Once configured, new enquiries and applications are stored first and then emailed to the team, and a receipt email is attempted for the visitor. Attachments are **not emailed**; they are only available after a secure admin login. The dashboard shows `sent` or `pending` and offers a **Retry email** control. No production email can be sent from the package until you connect a real account.

## Newsletter sync (optional Mailchimp)

The website **already collects newsletter signups in its own SQLite database**; administrators can export the list as CSV. To sync newly added emails into a Mailchimp audience, set:

```env
MAILCHIMP_API_KEY=your_key
MAILCHIMP_LIST_ID=your_audience_id
MAILCHIMP_DC=us21
```

Sync requests start subscribers with `pending` double-opt-in status. Your Mailchimp audience handles welcome emails and unsubscribe links. Without this configuration, no external mailing list or marketing emails are generated; the local database still works.

## Optional analytics

Set `GA_MEASUREMENT_ID=G-XXXXXXXXXX`. Google Analytics is loaded only after a visitor selects **Accept** in the cookie notice. Anonymous first-party event counts are stored only for accepted visits; no visitor IP is saved in the events table.

## Deploy with Docker

1. Create and configure `.env` with the correct `SITE_URL=https://your-domain`, `HOST=0.0.0.0`, `COOKIE_SECURE=true`, and `TRUST_PROXY=true` **only if the reverse proxy securely manages forwarding headers**.
2. Run `docker compose up -d --build`. The container is accessible on `127.0.0.1:8080` of the host. Terminate HTTPS at Caddy, Nginx or another properly configured reverse proxy.
3. Run `docker compose exec website node scripts/create-admin.js` and create your account.
4. Keep `SITE_LIVE=false` until approved photos, legal copy and company facts are in the CMS and the client signs off. The server **refuses public live mode** when its launch checks fail.
5. After external checks and staging approval, set `LEGAL_APPROVED=true`, `SITE_LIVE=true`, `SITE_URL=https://...`, `COOKIE_SECURE=true` and recreate the container. Indexing is then enabled.

This package is built for one server instance with a persistent SQLite volume. For high-volume deployments, move database, uploads and rate limits to managed shared services and add a queue. Run external penetration testing and an upload malware-scanning service before opening public CV collection.

## Backups

Run `npm run backup` to create a consistent SQLite snapshot with copies of private uploads and public CMS media under a dated `backups/` directory. Keep encrypted backups off the host, schedule the command daily and test recovery on a **non-production** server. Restore by stopping the app and copying the backup database and folders into `DATA_DIR` with the appropriate private file permissions.

## Test suite

`npm test` runs the self-contained Node integration suite: page routes and indexing, newsletter, contact and CV submissions, file validation, sessions, CSRF, roles, CMS drafts/publishing, secure downloads, CSV exports and content uploads. These tests use a temporary database and never touch the real runtime. The website was also visually developed from the previous CAD design; **browser UI automation was restricted in the production-building environment**, so visual regression, cross-browser and accessibility scans should still be run in the target staging environment.

## What still requires a real client account or approval

The source code includes **no domain, hosting subscription, email provider credentials, Mailchimp account, original CAD project photos or approved legal wording**. These cannot be created or verified by code alone. Until supplied, the site runs as an operational **staging deployment with working storage and admin tools**, not as a client-approved public launch. Read `SECURITY-AND-LAUNCH.md` before switching live mode on.
