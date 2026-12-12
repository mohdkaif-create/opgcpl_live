# HTTP endpoints (all session-authenticated unless noted; mutations are server actions, not REST)
| Endpoint | Purpose | Permission |
|---|---|---|
| GET /api/health | liveness (no auth) | — |
| POST /api/cron/billing | run scheduled billing, header `x-cron-secret` | secret |
| GET /api/export/[key] | Excel/CSV export of a list/report (keys: survey-records, consumers, complaints, water-bills, report-*, expenses, payments-in/out, docs-*, stock-summary, audit) | `<module>:export` |
| GET /api/template/[kind] | import template (MB, BOQ, DESIGN, SURVEY, CONSUMERS, PARTIES, ITEMS) | `<module>:import` |
| GET /api/files/[id] | private file download | module of the owning record |
| GET /api/backup/[id] | download a DB backup | `utilities:export` |
