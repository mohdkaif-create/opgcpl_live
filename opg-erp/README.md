# OP Gupta Construction ERP

Next.js 15 (App Router) · TypeScript · Prisma 7 · PostgreSQL. Modules: Dashboard, Measurement (MB, abstract, fittings, material, pipes map), BOQ & Design masters, Survey, HSC, Dhandera live billing (readings, bills, collections, complaints, tariff), Accounts (bill-book: invoices, POS, payments, expenses, cash/bank, GST, reports, staff payroll), Inventory, Labour, DPR, Utilities (Audit MB, Gantt, RA contractor billing, SSL, Backup), Operations (approvals inbox, reports), Admin (users, roles & access, schemes, audit log, imports).

## Run locally
```bash
cp .env.example .env            # set DATABASE_URL, CRON_SECRET
npm install
npm run db:generate && npm run db:migrate && npm run db:seed   # roles, chart of accounts, one admin — no sample data
npm run dev                     # http://localhost:3000
```
First login: `admin@opgcpl.in` / `Admin@12345` (set `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` to change these before seeding). A new password is forced at first sign-in.

`npm run db:seed` installs **no sample data** — permissions, the nine default roles, the chart of accounts, a blank business profile and one administrator. To demonstrate or train on the system, run `npm run db:seed:demo` on a throwaway database; it adds invented schemes, consumers, parties, measurement and vouchers, and must never be run on a live database.

**Masters** — every drop-down (work categories, expense heads, complaint types, payment modes, units…) is editable at **Admin → Drop-down Masters**, and contractors have their own master at **Admin → Contractors**. Nothing is fixed in code; `db:seed` only loads starting values.

**Who does what** — roles, who enters, who approves, and the order to set up a new installation: `docs/ROLES_AND_RESPONSIBILITIES.md`.

## Scripts
`npm run build|start|lint|typecheck` · `npm test` (unit + ledger/integrity checks; ledger tests need `DATABASE_URL` and roll back their own writes) · `db:migrate` = `prisma migrate deploy`.

## Notes
- The Dhandera tariff ships as a **clearly labelled placeholder** until the client confirms slabs (Dhandera → Tariff). Nothing is assumed for contractor deductions; they are entered per RA bill.
- E-way bill / e-invoice screens prepare data; live GSP submission needs your GSP credentials (add-on).
- Scheduled billing: call `POST /api/cron/billing` with header `x-cron-secret: $CRON_SECRET` (see docs/DEPLOYMENT_GUIDE.md).
- Docs: see `docs/`.
