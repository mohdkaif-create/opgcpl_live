# Business workflows
- **MB**: draft → submitted → approved/returned/rejected; approved rows are locked; edits create a revision. Bulk import with preview and rollback.
- **RA contractor bill**: Utilities → Contractor Billing. Picks approved, unbilled MB of a contractor up to a date at BOQ rates; deductions (security, retention, TDS %, material recovery ₹) entered per bill; draft → approve & post (Dr Contract Work; Cr Security/Retention/TDS/Material recovery/Creditors) → cancel reverses the journal and frees the MB lines.
- **Live water billing**: reading (idempotent per consumer+period) → consumption → bill (tariff slabs, placeholder if unconfirmed) → collection receipt (thermal print) → ledger. One active bill per reading. Scheduled run via cron.
- **Complaints**: open → assigned → in progress → resolved/closed, with escalation and timeline.
- **Accounts**: invoices/purchases/quotes etc. with GST, stock movement per godown, payments allocate to documents, expenses with input GST, cash/bank transfers, payroll posts to Salaries & Wages. Cancellation = reversal.
- **Survey/HSC**: field submission with duplicate detection → verification → approval; HSC passes document check and site verification.
