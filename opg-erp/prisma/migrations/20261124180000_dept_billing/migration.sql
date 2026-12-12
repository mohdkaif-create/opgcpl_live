-- Department billing: the bills OPG raises on departments and everything they withhold.
CREATE TABLE "DeptBill" (
    "id" TEXT NOT NULL,
    "serialNo" SERIAL NOT NULL,
    "invoiceNo" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "billCategory" TEXT,
    "partyId" TEXT NOT NULL,
    "schemeId" TEXT,
    "siteName" TEXT,
    "workOrderNo" TEXT,
    "partyInvoiceNo" TEXT,
    "billDate" DATE NOT NULL,
    "workDone" DECIMAL(16,2) NOT NULL,
    "gstRate" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "interState" BOOLEAN NOT NULL DEFAULT false,
    "cgst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "freightOther" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "discount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "tcs" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "billAmount" DECIMAL(16,2) NOT NULL,
    "totalDeduction" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "receivedAmount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "paymentDate" DATE,
    "remarks" TEXT,
    "status" TEXT NOT NULL DEFAULT 'RAISED',
    "journalEntryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "DeptBill_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeptBill_serialNo_key" ON "DeptBill"("serialNo");
CREATE UNIQUE INDEX "DeptBill_invoiceNo_key" ON "DeptBill"("invoiceNo");
CREATE INDEX "DeptBill_state_status_idx" ON "DeptBill"("state", "status");
CREATE INDEX "DeptBill_partyId_idx" ON "DeptBill"("partyId");

CREATE TABLE "DeptBillDeduction" (
    "id" TEXT NOT NULL,
    "billId" TEXT NOT NULL,
    "head" TEXT NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,
    CONSTRAINT "DeptBillDeduction_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "DeptBillDeduction_billId_idx" ON "DeptBillDeduction"("billId");
ALTER TABLE "DeptBillDeduction" ADD CONSTRAINT "DeptBillDeduction_billId_fkey"
  FOREIGN KEY ("billId") REFERENCES "DeptBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "DeductionRule" (
    "id" TEXT NOT NULL,
    "state" TEXT,
    "head" TEXT NOT NULL,
    "percent" DECIMAL(6,3) NOT NULL,
    "base" TEXT NOT NULL DEFAULT 'GROSS',
    "active" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "DeductionRule_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "DeductionRule_state_head_key" ON "DeductionRule"("state", "head");

INSERT INTO "LedgerAccount" ("id","code","name","group","subGroup","isSystem") VALUES
  (gen_random_uuid()::text,'1330','Security Deposit with Department','ASSET','Current assets',true),
  (gen_random_uuid()::text,'1340','Amounts Withheld by Department','ASSET','Current assets',true),
  (gen_random_uuid()::text,'6100','Statutory Levies (labour cess, royalty, penalty)','EXPENSE','Indirect expenses',true)
ON CONFLICT ("code") DO NOTHING;
