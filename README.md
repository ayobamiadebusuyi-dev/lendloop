# LendLoop

A neighborhood tool-lending board. Neighbors list tools they own, others
request to borrow them for a date range, and owners approve or decline.
Email notifications run through n8n.

**Live demo:** https://lendloop-omega.vercel.app (sign up with any email)

## Features

- **Sign-in** with Clerk. A user record is created in Convex on first sign-in.
- **Tool board** (`/tools`): list, edit and remove your own tools; browse all
  tools with a category filter.
- **Borrow requests** (`/requests`): request a tool for a date range.
  Overlapping bookings for the same tool are rejected on the server.
- **Owner workflow**: approve or decline incoming requests, and mark a tool as
  returned. Borrowers can cancel and see the status of their requests.
- **Admin page** (`/admin`): admins see all tools, loans and users, can remove
  tools, and can mark users as Trusted Lender. Non-admins see an
  "admins only" message.
- **Automation (n8n)**: owners are emailed when a request arrives, and
  borrowers get a daily reminder when a loan is overdue.

## Tech stack

| Layer | Choice |
| --- | --- |
| Frontend | Next.js 16 (App Router), TypeScript, Tailwind CSS |
| Auth | Clerk |
| Backend and database | Convex (queries, mutations, actions, scheduler, HTTP actions) |
| Automation | n8n Cloud (webhook and scheduled workflows) |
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
  notify.ts        sends the loan-request event to n8n (with retries)
  reminders.ts     overdue-loan query and idempotent reminder marker
  http.ts          secret-protected HTTP endpoints used by n8n
src/
  app/             pages: tools, requests, admin
  proxy.ts         Clerk route protection
  lib/errors.ts    error helpers
n8n/
  request-notification.json   workflow 1 export
  overdue-reminders.json      workflow 2 export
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

Open [http://localhost:3000](http://localhost:3000).

### Making an admin

New users get the `user` role. To create an admin, open the Convex dashboard,
go to **Data**, open `users`, and set your row's `role` to `admin`.

## Automation (n8n)

LendLoop uses two n8n workflows for email. Convex stays the source of truth;
n8n only sends the emails. The exported workflows are in [`n8n/`](./n8n).

### 1. Loan request notification

When a borrower requests a tool, the owner gets an email.

```
loans.request (Convex mutation)
  -> schedules notify.sendLoanRequested (Convex action)
  -> POST to n8n webhook (header: x-lendloop-secret)
  -> n8n: Remove Duplicates (eventId) -> Gmail -> Respond to Webhook
```

- The payload contains `eventId`, `toolName`, `ownerName`, `ownerEmail`,
  `borrowerName`, `startDate` and `endDate`. It deliberately does **not**
  contain the borrower's email, so owners never see it.
- n8n only responds `200` after the email is sent, so Convex retries on
  failure (10 s, 1 min, 5 min).
- Remove Duplicates on `eventId` stops a retry from emailing the owner twice.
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

### Configuration

Set these in Convex (they are not committed):

```bash
npx convex env set N8N_WEBHOOK_URL "https://<your-n8n>/webhook/loan-requested"
npx convex env set N8N_WEBHOOK_SECRET "<random string A>"
npx convex env set N8N_CALLBACK_SECRET "<random string B>"
```

In n8n:

- Webhook credential (Header Auth): `x-lendloop-secret` = string A
- Overdue workflow credential (Header Auth): `x-lendloop-secret` = string B
- A Gmail OAuth credential for sending

Import `n8n/request-notification.json` and `n8n/overdue-reminders.json`,
reconnect the credentials, and publish both workflows. Use the **production**
webhook URL (`/webhook/`, not `/webhook-test/`). A production Convex
deployment needs the same three env vars set separately.

## Security and privacy

- **Server-side authorization.** Every Convex function that changes or reads
  protected data checks the signed-in user (`requireUser`) or admin role
  (`requireAdmin`) on the server. The UI hiding a button is never the only
  protection.
- **Borrower email is private.** Owners see a borrower's name only. The email
  is not sent in the loan-request webhook and is not returned by any
  owner-facing query. The only place it leaves Convex is the secret-protected
  overdue endpoint, so n8n can send the reminder.
- **Shared-secret webhooks.** Convex and n8n authenticate each other with
  separate secrets, one per direction. Secrets live in Convex env vars and n8n
  credentials, never in the repo.
- **Idempotency.** Notifications carry a stable `eventId` and reminders are
  limited to one per loan per day, so retries do not cause duplicate emails.
- **Plain-text emails** avoid HTML injection from user-entered tool and
  user names.

## Scripts

```bash
npm run dev     # start Next.js
npm run build   # production build
npm run lint    # lint
npx convex dev  # run and sync Convex functions
```