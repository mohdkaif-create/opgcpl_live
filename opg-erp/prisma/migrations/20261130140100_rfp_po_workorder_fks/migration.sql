-- Kept apart from the table creation above only because PostgreSQL will not let a new enum
-- value be used in the same transaction that added it.
ALTER TABLE "MeasurementEntry" DROP CONSTRAINT IF EXISTS "MeasurementEntry_poId_fkey";
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_poId_fkey"
  FOREIGN KEY ("poId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RfpInvite" DROP CONSTRAINT IF EXISTS "RfpInvite_documentId_fkey";
ALTER TABLE "RfpInvite" ADD CONSTRAINT "RfpInvite_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "RfpInvite" DROP CONSTRAINT IF EXISTS "RfpInvite_partyId_fkey";
ALTER TABLE "RfpInvite" ADD CONSTRAINT "RfpInvite_partyId_fkey"
  FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "RfpResponse" DROP CONSTRAINT IF EXISTS "RfpResponse_inviteId_fkey";
ALTER TABLE "RfpResponse" ADD CONSTRAINT "RfpResponse_inviteId_fkey"
  FOREIGN KEY ("inviteId") REFERENCES "RfpInvite"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "RfpResponseLine" DROP CONSTRAINT IF EXISTS "RfpResponseLine_responseId_fkey";
ALTER TABLE "RfpResponseLine" ADD CONSTRAINT "RfpResponseLine_responseId_fkey"
  FOREIGN KEY ("responseId") REFERENCES "RfpResponse"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "WorkOrder" DROP CONSTRAINT IF EXISTS "WorkOrder_documentId_fkey";
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_documentId_fkey"
  FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "WorkOrder" DROP CONSTRAINT IF EXISTS "WorkOrder_partyId_fkey";
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_partyId_fkey"
  FOREIGN KEY ("partyId") REFERENCES "Party"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "WorkOrder" DROP CONSTRAINT IF EXISTS "WorkOrder_schemeId_fkey";
ALTER TABLE "WorkOrder" ADD CONSTRAINT "WorkOrder_schemeId_fkey"
  FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE SET NULL ON UPDATE CASCADE;
