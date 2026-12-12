# Deployment
1. Provision PostgreSQL 16; create DB and user. Set `.env` (`DATABASE_URL`, `SESSION_DAYS`, `UPLOAD_DIR`, `BACKUP_DIR`, `CRON_SECRET` = long random).
2. `npm ci && npm run db:generate && npm run db:migrate && npm run build && npm start` (use pm2/systemd; keep `UPLOAD_DIR`/`BACKUP_DIR` on persistent storage).
3. First start: `npm run db:seed` (bootstrap only — no sample data), then sign in as the administrator and set a new password when prompted. Follow the setup order in `ROLES_AND_RESPONSIBILITIES.md`. Never run `db:seed:demo` on this database.
4. TLS: terminate at nginx/Caddy, forward `X-Forwarded-Proto https`; renew with certbot (`certbot renew` cron). Check expiry at Utilities → SSL.
5. Scheduled billing, e.g. daily 02:00: `0 2 * * * curl -fsS -X POST -H "x-cron-secret: $CRON_SECRET" https://YOUR_HOST/api/cron/billing`.
6. Backups: `pg_dump` must exist on the server (Utilities → Backup). Also cron a nightly `pg_dump -Fc` and copy off-site. Restore: `pg_restore --clean --dbname=…`.
7. Health check: `GET /api/health`.
