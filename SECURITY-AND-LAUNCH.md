# Security, Data Privacy and Launch Checklist

## Design and client-owned content

- [ ] Preserve the approved homepage, split-photo navigation and footer through final client review.
- [ ] Replace every sample project, image and gallery with verified CAD Construction commissions.
- [ ] Confirm all company statistics and contact details from CAD.
- [ ] Replace illustrative branding asset with official logo SVG (appropriate trademark rights and licence).
- [ ] Approve final Privacy Policy and Terms & Conditions (the requirements document did not supply them).
- [ ] Confirm Avenir Next web font licensing; the build uses a free fallback in its absence.

## Production infrastructure

- [ ] Deploy behind HTTPS with valid certificate, forwarding headers overwritten by the reverse proxy and `COOKIE_SECURE=true`.
- [ ] Keep direct Node port on loopback or private network only; keep `/runtime` outside public paths.
- [ ] Use a long unique admin password; create only least-privilege editor accounts.
- [ ] Configure Resend for staff and visitor receipts; send and inspect a real test email.
- [ ] Configure Mailchimp or another approved mailing provider; test consent and unsubscribe flow.
- [ ] Add reliable spam protection for your actual traffic (the built-in per-IP limits/honeypot are baseline only).
- [ ] **Integrate malware scanning for every CV and attachment** (e.g. ClamAV/managed scanner) before allowing staff to download outside a secured workstation.
- [ ] Apply OS/container updates and run security review and penetration testing.
- [ ] Confirm legal data handling, deletion/retention policy, breach handling and client-approved access to applicant data.
- [ ] Create automated off-site encrypted daily backups with tested restore.
- [ ] Confirm email delivery monitoring and retries for pending notifications.

## Quality checks before `SITE_LIVE=true`

- [ ] Run `npm test` and a full browser QA pass (desktop 360/768/1024/1440+, touch and keyboard).
- [ ] Run WCAG 2.2 AA and Lighthouse/Core Web Vitals in hosting infrastructure.
- [ ] Test projects, pagination, galleries, forms, media uploads, legal links and navigation after deployment.
- [ ] Confirm canonical site URL, sitemap, Open Graph and indexing metadata.
- [ ] Confirm GA only loads after cookie acceptance; decline remains functional.
- [ ] Record written client sign-off from the project requirements approval process.

## Known architectural limits and safe defaults

- The backend uses Node 22's built-in **experimental** SQLite API to avoid third-party package downloads. Confirm your runtime version; consider a proven database driver after an npm dependency/security review.
- The application stores submissions and attachments on the server; it does not encrypt the SQLite database or uploads at rest itself. Use encrypted storage and least-privilege filesystem access.
- The upload validator checks extensions and file signatures, **not antivirus/malware content**. Office documents can contain harmful content; add virus scanning before public hiring campaigns.
- Rate limiting is in memory and designed for a single Node process; use proxy/provider protections for large deployments.
- Image uploads require allowed raster types but are not automatically converted into AVIF or resized into every responsive crop; add an image processing service for performance at scale.
- Search is a lightweight client-side index; use dedicated search if the portfolio grows substantially.
- Legal text, addresses, photos, statistics and work history remain the responsibility of the client approver.
