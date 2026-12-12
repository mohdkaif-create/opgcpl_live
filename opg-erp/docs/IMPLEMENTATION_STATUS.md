# Implementation status
Done: all modules above with server-side validation, RBAC, audit and exports; migrations; seed; unit + integrity tests; production build and lint clean (only `<img>` warnings).
Verified by browser flows: survey, live billing → receipt, complaints, invoice → payment, expense, transfer, attendance, salary, POS, MB import/rollback, user/role admin, forced password change, RA bill create/post/cancel, Gantt, backup.
Data: `db:seed` loads no sample data; the demo dataset is separate (`db:seed:demo`) and is for training only.

Needs client/infra input: confirmed water tariff slabs; contractor deduction rates (entered per bill); GSP credentials for live E-way/E-invoice; production TLS, cron and off-site backups.
