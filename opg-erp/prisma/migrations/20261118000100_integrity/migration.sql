-- Integrity rules enforced by the database itself (in addition to service-layer checks)

-- 1. Every journal entry must balance: sum(debit) = sum(credit). Checked at COMMIT (deferred) so all lines can be inserted first.
CREATE OR REPLACE FUNCTION check_journal_balanced() RETURNS trigger AS $$
DECLARE d NUMERIC; c NUMERIC; eid TEXT;
BEGIN
  eid := COALESCE(NEW."entryId", OLD."entryId");
  SELECT COALESCE(SUM(debit),0), COALESCE(SUM(credit),0) INTO d, c FROM "JournalLine" WHERE "entryId" = eid;
  IF d <> c THEN
    RAISE EXCEPTION 'Journal entry % is not balanced (debit %, credit %)', eid, d, c;
  END IF;
  RETURN NULL;
END; $$ LANGUAGE plpgsql;

CREATE CONSTRAINT TRIGGER journal_balanced
  AFTER INSERT OR UPDATE OR DELETE ON "JournalLine"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION check_journal_balanced();

-- 2. Journal lines: non-negative, and a line is either a debit or a credit.
ALTER TABLE "JournalLine" ADD CONSTRAINT journal_line_amounts CHECK (debit >= 0 AND credit >= 0 AND NOT (debit > 0 AND credit > 0));

-- 3. Posted journal lines are immutable (corrections must be reversal entries).
CREATE OR REPLACE FUNCTION forbid_journal_line_update() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Posted journal lines cannot be changed; post a reversal instead'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER journal_line_immutable BEFORE UPDATE ON "JournalLine" FOR EACH ROW EXECUTE FUNCTION forbid_journal_line_update();

-- 4. Audit log is append-only.
CREATE OR REPLACE FUNCTION forbid_audit_change() RETURNS trigger AS $$
BEGIN RAISE EXCEPTION 'Audit log is append-only'; END; $$ LANGUAGE plpgsql;
CREATE TRIGGER audit_log_append_only BEFORE UPDATE OR DELETE ON "AuditLog" FOR EACH ROW EXECUTE FUNCTION forbid_audit_change();

-- 5. One active (non-cancelled) bill per meter reading.
CREATE UNIQUE INDEX consumer_bill_one_active_per_reading ON "ConsumerBill" ("readingId") WHERE status <> 'CANCELLED' AND "readingId" IS NOT NULL;

-- 6. Measurement dimensions and quantities cannot be negative.
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT mb_non_negative CHECK (
  COALESCE(length,0) >= 0 AND COALESCE(width,0) >= 0 AND COALESCE(depth,0) >= 0 AND COALESCE(nos,0) >= 0 AND quantity >= 0);

-- 7. Payments and bills must be positive.
ALTER TABLE "Payment" ADD CONSTRAINT payment_positive CHECK (amount > 0);
ALTER TABLE "ConsumerBill" ADD CONSTRAINT bill_non_negative CHECK (total >= 0 AND "paidAmount" >= 0);
