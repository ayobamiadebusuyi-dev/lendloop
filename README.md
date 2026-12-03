# LendLoop

A neighborhood tool-lending board. Neighbors list tools they own, others
request to borrow them for a date range, and owners approve or decline.
Email notifications and reminders run through n8n.

**Live demo:** https://lendloop-omega.vercel.app (sign up with any email)

## Features

- **Sign-in** with Clerk. A user record is created in Convex on first sign-in.
- **Tool board** (`/tools`): list, edit and remove your own tools; browse all
  tools with a category filter.
- **Borrow requests** (`/requests`): request a tool for a date range.
  Overlapping bookings for the same tool are rejected on the server, and each
  borrower can have at most 10 open requests.
- **Owner workflow**: approve or decline incoming requests, and mark a tool as
  returned. Borrowers can cancel and see the status of their requests.
- **Admin page** (`/admin`): admins see all tools, loans and users, can remove
  tools, and can mark users as Trusted Lender. Non-admins see an
  "admins only" message.
- **Automation (n8n)**: owners are emailed when a request arrives, borrowers
  are emailed when a request is approved or declined, borrowers get a daily
  reminder when a loan is overdue, and a failing workflow emails an alert.

## Architecture

```
Browser (Next.js on Vercel)
   |  Clerk session token
   v
Convex  (queries, mutations, actions, scheduler, HTTP actions)
   |
   |-- signed webhook (HMAC-SHA256) --> n8n: request notification --> Gmail
   |
   '<-- secret-protected HTTP -------- n8n: overdue reminders (daily 09:00) --> Gmail

n8n: error alerts (Error Trigger) --> Gmail, attached to both workflows
```

Convex is the source of truth for all data and rules. n8n only sends emails
and reads or marks overdue loans through two protected endpoints.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS |
| Auth | Clerk |
| Backend and database | Convex (queries, mutations, actions, scheduler, HTTP actions) |
| Automation | n8n (webhook, scheduled and error workflows) |
| Email | Gmail node in n8n |
| Hosting | Vercel (frontend), Convex Cloud (backend) |

## Data model

- `users`: `clerkId`, `name`, `email`, `role` (`admin` or `user`),
  `trustedLender`
- `tools`: `ownerId`, `name`, `category`, `condition`, `description`
- `loans`: `toolId`, `borrowerId`, `ownerId`, `startDate`, `endDate`
  (`YYYY-MM-DD`), `status` (`requested`, `approved`, `declined`, `returned`,
  `cancelled`), `returnedAt`, `lastReminderOn`

## Project structure

```
convex/
  schema.ts        tables and indexes
  validators.ts    shared category and condition validators
  lib/auth.ts      requireUser and requireAdmin helpers
  users.ts         user records
  tools.ts         tool queries and mutations
  loans.ts         request, respond, return, cancel, listings
  admin.ts         admin-only queries and mutations
  notify.ts        sends signed loan events (requested, approved, declined)
                   to n8n, with retries
  reminders.ts     overdue-loan query and idempotent reminder marker
  http.ts          secret-protected HTTP endpoints used by n8n
src/
  app/             pages: tools, requests, admin
  proxy.ts         Clerk route protection
  lib/errors.ts    error helpers
n8n/
  request-notification.json   workflow 1 export
  overdue-reminders.json      workflow 2 export
  error-alerts.json           workflow 3 export (error handler)
docker-compose.yml            local n8n for reviewers
.env.example                  variables used by docker-compose
```

## Getting started

### Prerequisites

- Node.js 20 or newer
- A [Clerk](https://clerk.com) application
- A [Convex](https://convex.dev) project
- An [n8n](https://n8n.io) instance (optional; only needed for emails)

### Install and run

```bash
git clone https://github.com/ayobamiadebusuyi-dev/lendloop.git
cd lendloop
npm install
```

Create `.env.local` with your own keys (this file is git-ignored):

```bash
NEXT_PUBLIC_CONVEX_URL=...
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=...
CLERK_SECRET_KEY=...
```

In Convex, set the Clerk issuer so Convex can verify sign-ins:

```bash
npx convex env set CLERK_FRONTEND_API_URL "https://<your-clerk-domain>"
```

Then start the Convex backend and the Next.js app in two terminals:

```bash
npx convex dev
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). The app works without
n8n; only the emails need it.

### Making an admin

New users get the `user` role. To create an admin, open the Convex dashboard,
go to **Data**, open `users`, and set your row's `role` to `admin`.

## Environment variables

| Where | Name | Purpose |
| --- | --- | --- |
| `.env.local` / Vercel | `NEXT_PUBLIC_CONVEX_URL` | Convex deployment URL |
| `.env.local` / Vercel | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | Clerk publishable key |
| `.env.local` / Vercel | `CLERK_SECRET_KEY` | Clerk secret key |
| Vercel | `CONVEX_DEPLOY_KEY` | Deploys Convex functions on each build |
| Convex | `CLERK_FRONTEND_API_URL` | Clerk issuer, used to verify sign-ins |
| Convex | `N8N_WEBHOOK_URL` | n8n production webhook URL |
| Convex | `N8N_WEBHOOK_SECRET` | Signs webhooks sent to n8n (secret A) |
| Convex | `N8N_CALLBACK_SECRET` | Protects the endpoints n8n calls (secret B) |
| n8n | `N8N_WEBHOOK_SECRET` | Same value as the Convex one (n8n Variable or env var) |
| n8n | `ALERT_EMAIL` | Where error alerts are sent (n8n Variable or env var) |

## Automation (n8n)

Three n8n workflows are exported in [`n8n/`](./n8n).

### 1. Loan request notification

When a borrower requests a tool, the owner gets an email. When the owner
approves or declines, the borrower gets an email.

```
loans.request / loans.respond (Convex mutations)
  -> schedule notify.sendLoanEvent (Convex action)
  -> signed POST to the n8n webhook
  -> n8n: Verify signature -> Remove Duplicates (eventId)
          -> Gmail -> Respond to Webhook
```

- **Signed requests.** Convex signs `timestamp.body` with HMAC-SHA256 and sends
  `x-lendloop-timestamp` and `x-lendloop-signature`. The first node in n8n
  (a Code node) rejects missing headers, requests older than 5 minutes
  (replay protection) and signatures that do not match (timing-safe compare).
- **Data minimisation.** The payload contains only what the email needs: the
  event type, tool name, dates, the recipient and the other party's name. It
  never contains the other party's email address.
- **Retries.** n8n only responds `200` after the email is sent, so Convex
  retries on failure (10 s, 1 min, 5 min) and then logs the failure.
- **Dedupe.** Remove Duplicates on `eventId` stops a retry from emailing the
  same person twice.
- Emails are plain text, so user-entered names cannot inject HTML.

### 2. Daily overdue reminders

Every day at 09:00 (Africa/Lagos), n8n emails borrowers whose approved loans
are past their end date.

```
Schedule -> GET /n8n/overdue-loans -> Split Out
         -> Gmail (to borrower) -> POST /n8n/mark-reminded
```

- `GET /n8n/overdue-loans` returns approved loans with `endDate` before
  today (UTC date) that have not been reminded today.
- `POST /n8n/mark-reminded` stores `lastReminderOn` on the loan. It is
  idempotent, so each loan gets at most one reminder per day, even if the
  workflow runs twice.
- Both endpoints are Convex HTTP actions in `convex/http.ts` and require the
  `x-lendloop-secret` header. The secret is compared in constant time, and
  the endpoints reject all requests if the secret is not configured.
- The borrower's email is only returned by this protected endpoint and is
  only used by n8n to send the reminder.

### 3. Error alerts

An Error Trigger workflow emails `ALERT_EMAIL` with the workflow name, the
failed node, the error message and a link to the execution. It is set as the
**Error workflow** (workflow Settings) on both workflows above. Sending an
unsigned request to the webhook is an easy way to see it fire.

### Configuration

Set these in Convex (they are not committed):

```bash
npx convex env set N8N_WEBHOOK_URL "https://<your-n8n>/webhook/loan-requested"
npx convex env set N8N_WEBHOOK_SECRET "<random string A>"
npx convex env set N8N_CALLBACK_SECRET "<random string B>"
```

In n8n:

- Variable `N8N_WEBHOOK_SECRET` = string A (must equal the Convex value)
- Variable `ALERT_EMAIL` = the address that should receive alerts
- Credential (Header Auth) for the overdue workflow's two HTTP nodes:
  `x-lendloop-secret` = string B
- A Gmail OAuth credential for sending

Import the three JSON files, reconnect the credentials, and in the two HTTP
Request nodes of the overdue workflow change the URL to your own Convex
deployment's HTTP actions URL (`https://<deployment>.convex.site`). Set
`LendLoop - error alerts` as the Error workflow on both workflows, then
publish all three. Use the **production** webhook URL (`/webhook/`, not
`/webhook-test/`). A production Convex deployment needs the same Convex env
vars set separately.

### Running n8n locally with Docker

This starts n8n locally for reviewers who do not want to use n8n Cloud. I
verified that the compose file starts n8n and serves the setup page. The
workflows themselves were built and tested on n8n Cloud, and I have not
imported them into this local instance.

```bash
cp .env.example .env        # Windows: copy .env.example .env
# edit .env: set N8N_WEBHOOK_SECRET (same as Convex) and ALERT_EMAIL
docker compose up -d
```

Open [http://localhost:5678](http://localhost:5678), create the owner account
and import the three workflows (Workflows, then Import from file).

Notes for self-hosted n8n:

- Variables (`$vars`) are a paid feature in n8n, but environment variables
  work. The signature check already falls back to the `N8N_WEBHOOK_SECRET`
  environment variable. In the error workflow's Gmail node, change the "To"
  field from `{{ $vars.ALERT_EMAIL }}` to `{{ $env.ALERT_EMAIL }}`.
- Convex runs in the cloud and cannot reach `localhost`. Expose n8n with a
  tunnel (for example `ngrok http 5678`), put the tunnel URL in
  `WEBHOOK_URL` in `docker-compose.yml`, and set `N8N_WEBHOOK_URL` in Convex
  to `<tunnel>/webhook/loan-requested`.

## Security and privacy

- **Server-side authorization.** Every Convex function that changes or reads
  protected data checks the signed-in user (`requireUser`) or admin role
  (`requireAdmin`) on the server. The UI hiding a button is never the only
  protection.
- **Borrower email is private.** Owners see a borrower's name only. If a
  sign-in has no name, the display name becomes "Neighbor" instead of falling
  back to the email address. Email addresses are not returned by any
  owner-facing query and never appear in another party's notification. The
  only other place an address leaves Convex is the secret-protected overdue
  endpoint, so n8n can send the reminder.
- **Signed webhooks (Convex to n8n).** HMAC-SHA256 over the timestamp and
  body, a 5-minute replay window and a timing-safe comparison. Unsigned,
  stale or tampered requests fail in the first node.
- **Protected callbacks (n8n to Convex).** A separate secret in the
  `x-lendloop-secret` header, compared in constant time. The endpoints refuse
  all requests when the secret is not configured. Each direction has its own
  secret, and secrets live in Convex env vars and n8n credentials or
  variables, never in the repo.
- **Idempotency.** Notifications carry a stable `eventId` and reminders are
  limited to one per loan per day, so retries do not cause duplicate emails.
- **Abuse limits.** A borrower can have at most 10 open requests, which caps
  how many notification emails one account can trigger.
- **Plain-text emails** avoid HTML injection from user-entered tool and
  user names.
- **Failure visibility.** Failed executions email an alert instead of failing
  silently.

## What I would change for production

- **Clerk production instance** with a custom domain and production keys
  (the app currently uses a development instance).
- **Sign the raw request body.** The n8n check re-serialises the parsed JSON
  to verify the signature, which works because both sides produce the same
  output, but verifying the exact raw bytes is more robust.
- **Transactional email provider** (Resend, Postmark or SES with SPF and
  DKIM) instead of a personal Gmail account, which has sending limits and
  ties delivery to one mailbox.
- **Run n8n on a paid plan or a managed self-hosted deployment** with
  version-controlled workflows and managed Variables, instead of a trial.
- **Dead-letter handling.** After the last retry a failure is only logged.
  Store failed notifications so they can be replayed.
- **Rate limiting** per user on all mutations, beyond the open-request cap.
- **Pagination** on the tool board and admin lists so they do not grow
  without limit.
- **Secret rotation** with an overlap window (accept the old and new secret
  briefly) and secrets held in a managed secret store.
- **Tests.** Unit tests for the overlap check and authorization rules
  (for example with `convex-test`) and a browser test for the borrow flow.
- **Privacy operations.** Account deletion and a retention policy for old
  loans, and notification preferences with an unsubscribe option.
- **Dates and time zones.** Overdue is currently calculated on the UTC date;
  store a time zone per location instead.
- **Separate staging and production** n8n workspaces and Convex deployments
  with a monitored deploy pipeline.

## Scripts

```bash
npm run dev     # start Next.js
npm run build   # production build
npm run lint    # lint
npx convex dev  # run and sync Convex functions
```