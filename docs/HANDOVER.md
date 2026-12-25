# SiteDesk  /  Delivery notes
Personal demo · Version 1.0.0 · https://sitedesk-real-estate.vercel.app/

## What is included
The public edition contains a runnable local CRM, the web and server source, incremental database changes, automated tests and 19 illustrated n8n workflow maps. The accompanying video uses fictional data and simulated messages.

## Owner playbook
1. Ask the applicant to sign in with Google or verify their email after signup. A verified identity can still be pending.
2. Sign in as the original owner. Open Access & settings → Access requests and check the exact address. Choose Approve access for a pending or revoked account. Have the applicant refresh or sign in again.
3. Approved users can view and edit all shared CRM records. Only the original administrator can decide requests. For client tours use the video or local demo.
4. Choose Revoke access to withdraw permissions. Confirm the open session locks and a fresh sign-in stays blocked. Resetting a password does not restore permission.

## Sales desk walkthrough
Start in Overview and Analytics. In New lead, capture the phone and source. Review repeat enquiries in Intake & sources. Open Leads to qualify the buyer, assign a task and record the next call.

Use Projects & units and Storage Vault to locate a brochure. Check WhatsApp and Human Needed for handoffs. Pause AI before taking over. Check opt-in, opt-out and the conversation window before sending.

Choose a date in Customer booking. Confirm the project and slot, then open Site visits to check calendar sync. Review Reminders & sends, Emails and Automations & errors separately. A queued message, a provider acceptance and a delivered message are distinct outcomes.

## Evidence and scope
The public copy passed npm run verify with 18 tests. Checks include desktop and mobile layout, local edits and bookings, isolated uploads, login gating, revocation, signature handling, monitor filtering, database access and the 55-function search-path rollback. The hosted root responded with HTTP 200. These checks do not establish current external delivery or full production recovery.

# Technical handover
## Reproduce the demo
Use Node.js 24 or newer and Google Chrome. Run npm ci, npm run verify and npm run demo. Open http://127.0.0.1:4275. To reset, stop the server and move .demo/workspace.json outside the repository. The demo is local and requires no customer records.

## Configure an independent installation
1. Start in an isolated Supabase project with the compatible real estate schema, staff records and storage policies. The 001–013 SQL files extend existing tables and functions. They cannot bootstrap an empty project. Review grants, back up and rehearse recovery before applying changes.
2. Establish exactly one verified active owner linked to re_staff before migration 009. Configure Google OAuth, email confirmation, SMTP and exact recovery redirects for each environment. Verify Realtime revocation events and database access separately.
3. Replace yourprojectreference and sb_publishable_demo_replace_me in the service adapters, storage checks and security policies. Replace automation.example.com in links and corresponding escaped allowlists. Keep administrative keys outside browser files.
4. Build with npm run build and serve dist with the Vercel api functions. Use separate server secrets for N8N_API_KEY, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_WEBHOOK_URL. Use the exact signed callback URL. The optional forwarding route also requires N8N_INBOUND_URL and N8N_INBOUND_SECRET.
5. Import n8n/demo.json to inspect a manual dry run. For live use, configure your own credentials, triggers, field mappings and error handling. See the automation atlas for the flow of data. Test signed callbacks, opt-outs, duplicate handling and provider receipts with controlled accounts before enabling schedules.

## Operational limits
The live address is a personal demo. Before commercial use, review hosting terms, messaging sender approval, consent and data retention. Confirm Google account eligibility, restrict the n8n key to the minimum scope available, schedule encrypted database and file backups and rehearse a restore. Keep recovery keys separately.

The public release excludes live configuration, raw workflow exports, account data, backups and uploaded documents. No production data migration, provider reconfiguration or fresh live send was performed for this release.
