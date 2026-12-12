# System architecture
- **UI/Server**: Next.js App Router. Pages are server components; mutations are server actions (`"use server"`) validated with zod. Lists use GET filters + `DataTable` (works without JS); exports stream from `/api/export/[key]`.
- **Auth**: bcrypt passwords, DB-backed session cookie, lockout after repeated failures, forced password change (`mustChangePwd`). `middleware.ts` gates unauthenticated access (exempt: `/login`, `/api/health`, `/api/cron/*`). Every server action/page re-checks permission server-side (`requirePerm`/`pagePerm`) — frontend hiding is cosmetic.
- **RBAC**: module × action (view, create, edit, delete, approve, export, import), role-based, scheme scoping (`allowedSchemes`/`schemeWhere`), personal-data masking (`viewPersonal`).
- **Data**: PostgreSQL via Prisma 7 (rust-free client, `@prisma/adapter-pg`). Money is `Decimal`. Append-only audit log. Number series per financial year.
- **Accounting**: double-entry. `postJournal` rejects unbalanced entries; a deferred DB trigger also enforces balance. Corrections are reversals (`reverseJournal`), never edits.
- **Files**: private storage (`UPLOAD_DIR`), served only through authenticated `/api/files/[id]`.
- **Imports**: upload → validated preview (invalid/duplicate rows flagged) → confirm; batches can be rolled back (MB blocked once rows are approved).
- **Jobs**: `/api/cron/billing` (secret header) runs scheduled billing idempotently.
