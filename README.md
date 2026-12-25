# SiteDesk · Real estate CRM

**From first enquiry to site visit.** A sales workspace for tracking buyers, managing property inventory and coordinating conversations between advisors and a WhatsApp assistant.

[Open SiteDesk](https://sitedesk-real-estate.vercel.app/) · [Watch the 50-second tour](https://github.com/Siddhesh2006-nn/sitedesk-real-estate-crm/releases/download/v1.0.0/SiteDesk.mp4) · [Explore 19 automations](n8n/README.md) · [Read the handover](docs/HANDOVER.md)

![SiteDesk sales workspace with fictional leads](docs/overview.png)

## Follow a buyer through SiteDesk

| Stage | What the team does |
| --- | --- |
| Capture | Record an enquiry, identify repeat sources and assign the next task. |
| Qualify | Compare budget and preferences against properties, units and brochures. |
| Respond | Read the conversation, pause AI and let an advisor take over. |
| Book | Choose a project and slot, then review the appointment and calendar status. |
| Review | Track reminders, email summaries, human escalations and automation failures. |

| [Lead pipeline](docs/leads.png) | [Advisor takeover](docs/reply.png) | [Booking](docs/booking.png) |
| --- | --- | --- |
| ![Pipeline](docs/leads.png) | ![Inbox](docs/reply.png) | ![Booking](docs/booking.png) |

## Run a private walkthrough

Install Node.js 24 or newer and use the included lockfile.

```sh
npm ci
npm run demo
```

Open [localhost on port 4275](http://127.0.0.1:4275). Choose **Leads → Maya Shah**, open WhatsApp, pause AI and try **Customer booking**. Changes persist in `.demo/workspace.json`. Stop the server and move that file aside to reset. Local messages are simulated. No accounts or provider keys are needed.

Run `npm run verify` with Google Chrome installed for syntax checks, a static build and the Node test suite. The build targets live mode. Use the demo command for fictional data.

## How it works

```mermaid
flowchart LR
  A[Advisor] --> B[SiteDesk on Vercel]
  B --> C[Supabase Auth]
  B --> D[(Postgres and Storage)]
  B --> E[Server API]
  E --> F[n8n]
  F <--> D
  F <--> G[Twilio WhatsApp]
  F --> H[Email and Calendar]
```

The browser uses JavaScript modules and CSS. Supabase manages sessions, database access and files. Server functions check webhook signatures and restrict the workflow monitor. n8n handles scheduled work independently of browser sessions.

![How the reply queue works](docs/flow2.png)

A scheduled worker claims replies, delegates sending and records the outcome. [See every workflow diagram and try the offline n8n example](n8n/README.md).

## Repository guide

| Path | Contents |
| --- | --- |
| [public](public/) | Pages, shared styles, login, live data adapter and document viewer |
| [api](api/) | Vercel automation and Twilio endpoints |
| [monitor.js](monitor.js) | Server-side n8n feed and response filtering |
| [server.js](server.js) · [actions.js](actions.js) | Local HTTP server and simulated CRM edits |
| [supabase](supabase/) | Ordered SQL changes for an existing real estate schema |
| [n8n](n8n/) | Sanitized workflow maps and importable dry run |
| [scripts](scripts/) | Demo setup, build, checks and deployment utilities |
| [tests](tests/) | Browser, access, database, file and integration tests |
| [docs](docs/) | Product screenshots and delivery notes |

## Access and deployment

The hosted personal demo requires owner approval. Approved users can edit shared records. Use the local walkthrough for client presentations. The public source uses placeholder services and excludes private data, credentials and live workflow parameters. [Read the setup requirements and verification limits](docs/HANDOVER.md) before configuring a separate deployment.

[Download the illustrated handover (PDF)](docs/SiteDesk.pdf)
