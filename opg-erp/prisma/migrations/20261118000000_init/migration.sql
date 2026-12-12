-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "RecordStatus" AS ENUM ('ACTIVE', 'INACTIVE');

-- CreateEnum
CREATE TYPE "SchemeStatus" AS ENUM ('ACTIVE', 'CLOSED');

-- CreateEnum
CREATE TYPE "PartyType" AS ENUM ('CUSTOMER', 'SUPPLIER');

-- CreateEnum
CREATE TYPE "ItemKind" AS ENUM ('PRODUCT', 'SERVICE');

-- CreateEnum
CREATE TYPE "WorkflowStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'RETURNED', 'REJECTED', 'APPROVED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "DocType" AS ENUM ('SALE', 'QUOTE', 'SALE_RETURN', 'DELIVERY_CHALLAN', 'PROFORMA', 'PURCHASE', 'PURCHASE_RETURN', 'PURCHASE_ORDER');

-- CreateTable
CREATE TABLE "Role" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Role_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Permission" (
    "id" TEXT NOT NULL,
    "module" TEXT NOT NULL,
    "action" TEXT NOT NULL,

    CONSTRAINT "Permission_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RolePermission" (
    "roleId" TEXT NOT NULL,
    "permissionId" TEXT NOT NULL,

    CONSTRAINT "RolePermission_pkey" PRIMARY KEY ("roleId","permissionId")
);

-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "phone" TEXT,
    "passwordHash" TEXT NOT NULL,
    "roleId" TEXT NOT NULL,
    "allSchemes" BOOLEAN NOT NULL DEFAULT false,
    "viewPersonal" BOOLEAN NOT NULL DEFAULT false,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "lastLoginAt" TIMESTAMP(3),
    "failedAttempts" INTEGER NOT NULL DEFAULT 0,
    "lockedUntil" TIMESTAMP(3),
    "mustChangePwd" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserScheme" (
    "userId" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,

    CONSTRAINT "UserScheme_pkey" PRIMARY KEY ("userId","schemeId")
);

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "ip" TEXT,
    "userAgent" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "actorId" TEXT,
    "actorEmail" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "summary" TEXT,
    "before" JSONB,
    "after" JSONB,
    "reason" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Scheme" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "department" TEXT,
    "division" TEXT,
    "workOrderNo" TEXT,
    "agreementValue" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "startDate" DATE,
    "endDate" DATE,
    "location" TEXT,
    "managerName" TEXT,
    "liveBilling" BOOLEAN NOT NULL DEFAULT false,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "status" "SchemeStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Zone" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,

    CONSTRAINT "Zone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Godown" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "address" TEXT,
    "inCharge" TEXT,
    "schemeId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Godown_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Party" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" "PartyType" NOT NULL,
    "category" TEXT,
    "phone" TEXT,
    "email" TEXT,
    "gstin" TEXT,
    "pan" TEXT,
    "state" TEXT,
    "billingAddress" TEXT,
    "shippingAddress" TEXT,
    "creditDays" INTEGER NOT NULL DEFAULT 30,
    "creditLimit" DECIMAL(16,2),
    "openingBalance" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "bankAccountNo" TEXT,
    "ifsc" TEXT,
    "upi" TEXT,
    "contactPerson" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Party_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Item" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "kind" "ItemKind" NOT NULL DEFAULT 'PRODUCT',
    "category" TEXT,
    "unit" TEXT NOT NULL DEFAULT 'PCS',
    "hsn" TEXT,
    "gstRate" DECIMAL(5,2) NOT NULL DEFAULT 18,
    "salePrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "purchasePrice" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "mrp" DECIMAL(14,2),
    "lowStockAlert" DECIMAL(14,3) NOT NULL DEFAULT 0,
    "defaultGodownId" TEXT,
    "description" TEXT,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Item_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "StockMovement" (
    "id" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "godownId" TEXT NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "rate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "schemeId" TEXT,
    "note" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "StockMovement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BoqItem" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "srNo" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "unit" TEXT NOT NULL,
    "quantity" DECIMAL(14,3) NOT NULL,
    "rate" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "version" INTEGER NOT NULL DEFAULT 1,
    "deletedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "BoqItem_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DesignPipe" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "pipeId" TEXT NOT NULL,
    "startNode" TEXT NOT NULL,
    "stopNode" TEXT NOT NULL,
    "length" DECIMAL(12,2) NOT NULL,
    "material" TEXT,
    "zone" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DesignPipe_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeasurementEntry" (
    "id" TEXT NOT NULL,
    "mbNo" SERIAL NOT NULL,
    "schemeId" TEXT NOT NULL,
    "boqItemId" TEXT NOT NULL,
    "contractor" TEXT,
    "pipeId" TEXT NOT NULL,
    "startNode" TEXT,
    "stopNode" TEXT,
    "zone" TEXT,
    "mbDate" DATE NOT NULL,
    "length" DECIMAL(12,3),
    "width" DECIMAL(12,3),
    "depth" DECIMAL(12,3),
    "nos" DECIMAL(12,3),
    "quantity" DECIMAL(14,3) NOT NULL,
    "manualQty" DECIMAL(14,3),
    "manualReason" TEXT,
    "unit" TEXT NOT NULL,
    "remarks" TEXT,
    "photoId" TEXT,
    "gps" TEXT,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'DRAFT',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "rejectReason" TEXT,
    "importBatchId" TEXT,
    "createdById" TEXT,
    "approvedById" TEXT,
    "approvedAt" TIMESTAMP(3),
    "deletedAt" TIMESTAMP(3),
    "deleteReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MeasurementEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Fitting" (
    "id" TEXT NOT NULL,
    "code" SERIAL NOT NULL,
    "schemeId" TEXT NOT NULL,
    "pipeId" TEXT NOT NULL,
    "node" TEXT NOT NULL,
    "fittingType" TEXT NOT NULL,
    "quantity" DECIMAL(10,2) NOT NULL DEFAULT 1,
    "godownId" TEXT,
    "lat" DOUBLE PRECISION,
    "lng" DOUBLE PRECISION,
    "photoId" TEXT,
    "remarks" TEXT,
    "status" "WorkflowStatus" NOT NULL DEFAULT 'SUBMITTED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Fitting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaBill" (
    "id" TEXT NOT NULL,
    "billNo" TEXT NOT NULL,
    "contractorId" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "periodTo" DATE NOT NULL,
    "gross" DECIMAL(16,2) NOT NULL,
    "securityDeposit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "retention" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "tds" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "materialRecovery" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "net" DECIMAL(16,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "journalEntryId" TEXT,
    "deductionRates" JSONB,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RaBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RaBillLine" (
    "id" TEXT NOT NULL,
    "raBillId" TEXT NOT NULL,
    "measurementEntryId" TEXT NOT NULL,
    "qty" DECIMAL(14,3) NOT NULL,
    "rate" DECIMAL(14,2) NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "RaBillLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HscApplication" (
    "id" TEXT NOT NULL,
    "appNo" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "applicantName" TEXT NOT NULL,
    "fatherName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "gender" TEXT,
    "address" TEXT NOT NULL,
    "zone" TEXT,
    "landmark" TEXT,
    "gps" TEXT,
    "maleCount" INTEGER NOT NULL DEFAULT 0,
    "femaleCount" INTEGER NOT NULL DEFAULT 0,
    "religion" TEXT,
    "caste" TEXT,
    "occupation" TEXT,
    "rationCard" TEXT,
    "houseCategory" TEXT,
    "disability" TEXT,
    "connectionType" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "connectionSize" TEXT,
    "idProofType" TEXT NOT NULL,
    "idProofNo" TEXT NOT NULL,
    "documentIds" JSONB,
    "signature" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "rejectReason" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HscApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "HscInstallation" (
    "id" TEXT NOT NULL,
    "srn" SERIAL NOT NULL,
    "hscCode" TEXT NOT NULL,
    "applicationId" TEXT,
    "schemeId" TEXT NOT NULL,
    "installedOn" TEXT NOT NULL,
    "contractor" TEXT NOT NULL,
    "meterNo" TEXT NOT NULL,
    "initialReading" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "consumerName" TEXT NOT NULL,
    "fatherName" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "address" TEXT NOT NULL,
    "zone" TEXT,
    "gps" TEXT,
    "pipeId" TEXT,
    "nodes" TEXT,
    "gender" TEXT,
    "idProofType" TEXT,
    "idProofNo" TEXT,
    "maleCount" INTEGER NOT NULL DEFAULT 0,
    "femaleCount" INTEGER NOT NULL DEFAULT 0,
    "religion" TEXT,
    "caste" TEXT,
    "occupation" TEXT,
    "rationCard" TEXT,
    "houseCategory" TEXT,
    "disability" TEXT,
    "fittings" JSONB,
    "photoIds" JSONB,
    "consumerSign" TEXT,
    "installerSign" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "consumerId" TEXT,
    "createdById" TEXT,
    "createdByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "HscInstallation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Consumer" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "fatherName" TEXT,
    "phone" TEXT,
    "meterNo" TEXT,
    "address" TEXT,
    "zone" TEXT,
    "route" TEXT,
    "category" TEXT NOT NULL DEFAULT 'Domestic',
    "connectionSize" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "statusSince" TIMESTAMP(3),
    "statusSource" TEXT,
    "lastReading" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "lastReadingDate" TIMESTAMP(3),
    "openingArrears" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Consumer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyCampaign" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "startAt" TIMESTAMP(3) NOT NULL,
    "endAt" TIMESTAMP(3) NOT NULL,
    "target" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SCHEDULED',
    "surveyors" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurveyCampaign_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SurveyRecord" (
    "id" TEXT NOT NULL,
    "srn" SERIAL NOT NULL,
    "campaignId" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "surveyorEmail" TEXT,
    "consumerId" TEXT,
    "meterNo" TEXT,
    "consumerName" TEXT,
    "phone" TEXT,
    "status" TEXT NOT NULL DEFAULT 'Active',
    "condition" TEXT,
    "reading" DECIMAL(12,2),
    "newOld" TEXT,
    "area" TEXT,
    "address" TEXT,
    "extra" JSONB,
    "photoId" TEXT,
    "gps" TEXT,
    "isDuplicate" BOOLEAN NOT NULL DEFAULT false,
    "duplicateOfId" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SurveyRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Complaint" (
    "id" TEXT NOT NULL,
    "complaintNo" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "consumerId" TEXT,
    "consumerCode" TEXT,
    "name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "meterNo" TEXT,
    "demandNo" TEXT,
    "address" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "source" TEXT NOT NULL DEFAULT 'Walk-in',
    "description" TEXT NOT NULL,
    "attachmentId" TEXT,
    "assignedTo" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "history" JSONB,
    "createdById" TEXT,
    "resolvedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Complaint_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Tariff" (
    "id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "effectiveFrom" DATE NOT NULL,
    "slabs" JSONB NOT NULL,
    "fixedCharge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "minCharge" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "meterRent" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "latePct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "dueDays" INTEGER NOT NULL DEFAULT 15,
    "readingStart" TEXT NOT NULL DEFAULT '17:00',
    "readingEnd" TEXT NOT NULL DEFAULT '18:00',
    "generateAt" TEXT NOT NULL DEFAULT '18:30',
    "instantBilling" BOOLEAN NOT NULL DEFAULT true,
    "photoRequired" BOOLEAN NOT NULL DEFAULT true,
    "confirmed" BOOLEAN NOT NULL DEFAULT false,
    "placeholderRate" DECIMAL(10,2) NOT NULL DEFAULT 12,
    "placeholderFixed" DECIMAL(10,2) NOT NULL DEFAULT 50,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Tariff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MeterReading" (
    "id" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "readingAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "value" DECIMAL(12,2),
    "previousValue" DECIMAL(12,2) NOT NULL,
    "consumption" DECIMAL(12,2),
    "exceptionCode" TEXT,
    "photoId" TEXT,
    "gps" TEXT,
    "takenByEmail" TEXT,
    "status" TEXT NOT NULL DEFAULT 'VALID',
    "idempotencyKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MeterReading_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ConsumerBill" (
    "id" TEXT NOT NULL,
    "billNo" TEXT NOT NULL,
    "demandNo" TEXT NOT NULL,
    "consumerId" TEXT NOT NULL,
    "readingId" TEXT,
    "schemeId" TEXT NOT NULL,
    "billDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "prevReading" DECIMAL(12,2) NOT NULL,
    "currReading" DECIMAL(12,2) NOT NULL,
    "units" DECIMAL(12,2) NOT NULL,
    "charges" DECIMAL(14,2) NOT NULL,
    "arrears" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(14,2) NOT NULL,
    "paidAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "dueDate" DATE NOT NULL,
    "tariffSnapshot" JSONB NOT NULL,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'GENERATED',
    "handedOverAt" TIMESTAMP(3),
    "cancelReason" TEXT,
    "runId" TEXT,
    "journalEntryId" TEXT,
    "createdByEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ConsumerBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BillingRun" (
    "id" TEXT NOT NULL,
    "runNo" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "readings" INTEGER NOT NULL DEFAULT 0,
    "bills" INTEGER NOT NULL DEFAULT 0,
    "exceptions" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'SUCCESS',
    "byEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BillingRun_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LedgerAccount" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "group" TEXT NOT NULL,
    "subGroup" TEXT,
    "isSystem" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "LedgerAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BankAccount" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "accountNo" TEXT,
    "ifsc" TEXT,
    "ledgerAccountId" TEXT NOT NULL,
    "printOnInvoice" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BankAccount_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalEntry" (
    "id" TEXT NOT NULL,
    "voucherNo" TEXT NOT NULL,
    "voucherType" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "narration" TEXT,
    "sourceType" TEXT,
    "sourceId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'POSTED',
    "reversalOfId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JournalEntry_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JournalLine" (
    "id" TEXT NOT NULL,
    "entryId" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "partyId" TEXT,
    "consumerId" TEXT,
    "schemeId" TEXT,
    "debit" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "credit" DECIMAL(16,2) NOT NULL DEFAULT 0,

    CONSTRAINT "JournalLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Document" (
    "id" TEXT NOT NULL,
    "type" "DocType" NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "dueDate" DATE,
    "partyId" TEXT NOT NULL,
    "schemeId" TEXT,
    "placeOfSupply" TEXT,
    "interState" BOOLEAN NOT NULL DEFAULT false,
    "reference" TEXT,
    "ewayBillNo" TEXT,
    "vehicleNo" TEXT,
    "subtotal" DECIMAL(16,2) NOT NULL,
    "taxTotal" DECIMAL(16,2) NOT NULL,
    "cgst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "sgst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "igst" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "charges" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "chargesLabel" TEXT,
    "discountTotal" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "tds" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "tcs" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "roundOff" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "total" DECIMAL(16,2) NOT NULL,
    "paidAmount" DECIMAL(16,2) NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL,
    "notes" TEXT,
    "terms" TEXT,
    "attachmentId" TEXT,
    "godownId" TEXT,
    "convertedFromId" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Document_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DocumentLine" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "itemId" TEXT NOT NULL,
    "description" TEXT,
    "hsn" TEXT,
    "qty" DECIMAL(14,3) NOT NULL,
    "unit" TEXT,
    "rate" DECIMAL(14,2) NOT NULL,
    "discountPct" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxRate" DECIMAL(5,2) NOT NULL DEFAULT 0,
    "taxable" DECIMAL(16,2) NOT NULL,
    "taxAmount" DECIMAL(16,2) NOT NULL,
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "DocumentLine_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Payment" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "partyId" TEXT,
    "consumerId" TEXT,
    "staffId" TEXT,
    "amount" DECIMAL(16,2) NOT NULL,
    "mode" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "reference" TEXT,
    "paymentHead" TEXT,
    "notes" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Payment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PaymentAllocation" (
    "id" TEXT NOT NULL,
    "paymentId" TEXT NOT NULL,
    "documentId" TEXT,
    "consumerBillId" TEXT,
    "amount" DECIMAL(16,2) NOT NULL,

    CONSTRAINT "PaymentAllocation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Expense" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "category" TEXT NOT NULL,
    "partyName" TEXT,
    "schemeId" TEXT,
    "amount" DECIMAL(14,2) NOT NULL,
    "gstAmount" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "mode" TEXT NOT NULL,
    "bankAccountId" TEXT NOT NULL,
    "notes" TEXT,
    "attachmentId" TEXT,
    "journalEntryId" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Expense_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Cheque" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "partyName" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "type" TEXT NOT NULL,
    "bank" TEXT,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cheque_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RecurringBill" (
    "id" TEXT NOT NULL,
    "partyId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "amount" DECIMAL(14,2) NOT NULL,
    "frequency" TEXT NOT NULL,
    "nextDate" DATE NOT NULL,
    "sendVia" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RecurringBill_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Staff" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phone" TEXT,
    "role" TEXT,
    "kind" TEXT NOT NULL DEFAULT 'STAFF',
    "gang" TEXT,
    "salaryType" TEXT NOT NULL DEFAULT 'MONTHLY',
    "salary" DECIMAL(12,2) NOT NULL,
    "joinDate" DATE,
    "schemeId" TEXT,
    "advance" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "status" "RecordStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Staff_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Attendance" (
    "id" TEXT NOT NULL,
    "staffId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "status" TEXT NOT NULL,
    "overtimeHours" DECIMAL(5,2) NOT NULL DEFAULT 0,

    CONSTRAINT "Attendance_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "NumberSeries" (
    "key" TEXT NOT NULL,
    "prefix" TEXT NOT NULL,
    "next" INTEGER NOT NULL DEFAULT 1,
    "pad" INTEGER NOT NULL DEFAULT 4,

    CONSTRAINT "NumberSeries_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL,
    "value" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Setting_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "FileObject" (
    "id" TEXT NOT NULL,
    "storagePath" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "entityType" TEXT,
    "entityId" TEXT,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FileObject_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Notice" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "audience" TEXT NOT NULL DEFAULT 'All users',
    "schemeId" TEXT,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "priority" TEXT NOT NULL DEFAULT 'Normal',
    "banner" BOOLEAN NOT NULL DEFAULT true,
    "status" TEXT NOT NULL DEFAULT 'PUBLISHED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notice_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "JobApplication" (
    "id" TEXT NOT NULL,
    "appNo" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "post" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT,
    "experience" TEXT,
    "qualification" TEXT,
    "location" TEXT,
    "resumeId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'NEW',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "JobApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportBatch" (
    "id" TEXT NOT NULL,
    "batchNo" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "schemeId" TEXT,
    "fileName" TEXT NOT NULL,
    "totalRows" INTEGER NOT NULL,
    "importedRows" INTEGER NOT NULL,
    "skippedRows" INTEGER NOT NULL,
    "errors" JSONB,
    "status" TEXT NOT NULL DEFAULT 'COMPLETED',
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ImportBatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "DprReport" (
    "id" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "schemeId" TEXT NOT NULL,
    "site" TEXT NOT NULL,
    "workDone" TEXT NOT NULL,
    "labourCount" INTEGER NOT NULL DEFAULT 0,
    "equipment" TEXT,
    "materials" TEXT,
    "issues" TEXT,
    "remarks" TEXT,
    "photoId" TEXT,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "preparedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DprReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GanttTask" (
    "id" TEXT NOT NULL,
    "schemeId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "owner" TEXT,
    "sortOrder" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "GanttTask_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Backup" (
    "id" TEXT NOT NULL,
    "fileName" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL DEFAULT 0,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "byEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Backup_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Role_name_key" ON "Role"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Permission_module_action_key" ON "Permission"("module", "action");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "Session"("userId");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Scheme_code_key" ON "Scheme"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Scheme_name_key" ON "Scheme"("name");

-- CreateIndex
CREATE UNIQUE INDEX "Zone_schemeId_name_key" ON "Zone"("schemeId", "name");

-- CreateIndex
CREATE UNIQUE INDEX "Godown_name_key" ON "Godown"("name");

-- CreateIndex
CREATE INDEX "Party_name_idx" ON "Party"("name");

-- CreateIndex
CREATE INDEX "Party_type_idx" ON "Party"("type");

-- CreateIndex
CREATE UNIQUE INDEX "Item_code_key" ON "Item"("code");

-- CreateIndex
CREATE INDEX "StockMovement_itemId_godownId_idx" ON "StockMovement"("itemId", "godownId");

-- CreateIndex
CREATE INDEX "StockMovement_sourceType_sourceId_idx" ON "StockMovement"("sourceType", "sourceId");

-- CreateIndex
CREATE UNIQUE INDEX "BoqItem_schemeId_srNo_key" ON "BoqItem"("schemeId", "srNo");

-- CreateIndex
CREATE UNIQUE INDEX "DesignPipe_schemeId_pipeId_key" ON "DesignPipe"("schemeId", "pipeId");

-- CreateIndex
CREATE UNIQUE INDEX "MeasurementEntry_mbNo_key" ON "MeasurementEntry"("mbNo");

-- CreateIndex
CREATE INDEX "MeasurementEntry_schemeId_status_mbDate_idx" ON "MeasurementEntry"("schemeId", "status", "mbDate");

-- CreateIndex
CREATE INDEX "MeasurementEntry_schemeId_pipeId_startNode_stopNode_boqItem_idx" ON "MeasurementEntry"("schemeId", "pipeId", "startNode", "stopNode", "boqItemId", "mbDate");

-- CreateIndex
CREATE UNIQUE INDEX "Fitting_code_key" ON "Fitting"("code");

-- CreateIndex
CREATE INDEX "Fitting_schemeId_idx" ON "Fitting"("schemeId");

-- CreateIndex
CREATE UNIQUE INDEX "RaBill_billNo_key" ON "RaBill"("billNo");

-- CreateIndex
CREATE UNIQUE INDEX "RaBillLine_measurementEntryId_key" ON "RaBillLine"("measurementEntryId");

-- CreateIndex
CREATE UNIQUE INDEX "HscApplication_appNo_key" ON "HscApplication"("appNo");

-- CreateIndex
CREATE INDEX "HscApplication_schemeId_status_idx" ON "HscApplication"("schemeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "HscInstallation_srn_key" ON "HscInstallation"("srn");

-- CreateIndex
CREATE UNIQUE INDEX "HscInstallation_hscCode_key" ON "HscInstallation"("hscCode");

-- CreateIndex
CREATE UNIQUE INDEX "HscInstallation_applicationId_key" ON "HscInstallation"("applicationId");

-- CreateIndex
CREATE UNIQUE INDEX "HscInstallation_meterNo_key" ON "HscInstallation"("meterNo");

-- CreateIndex
CREATE INDEX "HscInstallation_schemeId_status_idx" ON "HscInstallation"("schemeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Consumer_code_key" ON "Consumer"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Consumer_meterNo_key" ON "Consumer"("meterNo");

-- CreateIndex
CREATE INDEX "Consumer_schemeId_idx" ON "Consumer"("schemeId");

-- CreateIndex
CREATE UNIQUE INDEX "SurveyCampaign_code_key" ON "SurveyCampaign"("code");

-- CreateIndex
CREATE UNIQUE INDEX "SurveyRecord_srn_key" ON "SurveyRecord"("srn");

-- CreateIndex
CREATE INDEX "SurveyRecord_campaignId_meterNo_idx" ON "SurveyRecord"("campaignId", "meterNo");

-- CreateIndex
CREATE UNIQUE INDEX "Complaint_complaintNo_key" ON "Complaint"("complaintNo");

-- CreateIndex
CREATE INDEX "Complaint_schemeId_status_idx" ON "Complaint"("schemeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "Tariff_version_key" ON "Tariff"("version");

-- CreateIndex
CREATE UNIQUE INDEX "MeterReading_idempotencyKey_key" ON "MeterReading"("idempotencyKey");

-- CreateIndex
CREATE INDEX "MeterReading_consumerId_readingAt_idx" ON "MeterReading"("consumerId", "readingAt");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerBill_billNo_key" ON "ConsumerBill"("billNo");

-- CreateIndex
CREATE UNIQUE INDEX "ConsumerBill_demandNo_key" ON "ConsumerBill"("demandNo");

-- CreateIndex
CREATE INDEX "ConsumerBill_consumerId_idx" ON "ConsumerBill"("consumerId");

-- CreateIndex
CREATE INDEX "ConsumerBill_schemeId_status_idx" ON "ConsumerBill"("schemeId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "BillingRun_runNo_key" ON "BillingRun"("runNo");

-- CreateIndex
CREATE UNIQUE INDEX "LedgerAccount_code_key" ON "LedgerAccount"("code");

-- CreateIndex
CREATE UNIQUE INDEX "BankAccount_name_key" ON "BankAccount"("name");

-- CreateIndex
CREATE UNIQUE INDEX "BankAccount_ledgerAccountId_key" ON "BankAccount"("ledgerAccountId");

-- CreateIndex
CREATE UNIQUE INDEX "JournalEntry_voucherNo_key" ON "JournalEntry"("voucherNo");

-- CreateIndex
CREATE INDEX "JournalEntry_sourceType_sourceId_idx" ON "JournalEntry"("sourceType", "sourceId");

-- CreateIndex
CREATE INDEX "JournalEntry_date_idx" ON "JournalEntry"("date");

-- CreateIndex
CREATE INDEX "JournalLine_accountId_idx" ON "JournalLine"("accountId");

-- CreateIndex
CREATE INDEX "JournalLine_partyId_idx" ON "JournalLine"("partyId");

-- CreateIndex
CREATE INDEX "JournalLine_consumerId_idx" ON "JournalLine"("consumerId");

-- CreateIndex
CREATE INDEX "Document_partyId_idx" ON "Document"("partyId");

-- CreateIndex
CREATE INDEX "Document_type_date_idx" ON "Document"("type", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Document_type_number_key" ON "Document"("type", "number");

-- CreateIndex
CREATE UNIQUE INDEX "Payment_number_key" ON "Payment"("number");

-- CreateIndex
CREATE INDEX "Payment_partyId_idx" ON "Payment"("partyId");

-- CreateIndex
CREATE INDEX "Payment_consumerId_idx" ON "Payment"("consumerId");

-- CreateIndex
CREATE UNIQUE INDEX "Expense_number_key" ON "Expense"("number");

-- CreateIndex
CREATE UNIQUE INDEX "Staff_code_key" ON "Staff"("code");

-- CreateIndex
CREATE UNIQUE INDEX "Attendance_staffId_date_key" ON "Attendance"("staffId", "date");

-- CreateIndex
CREATE UNIQUE INDEX "JobApplication_appNo_key" ON "JobApplication"("appNo");

-- CreateIndex
CREATE UNIQUE INDEX "ImportBatch_batchNo_key" ON "ImportBatch"("batchNo");

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RolePermission" ADD CONSTRAINT "RolePermission_permissionId_fkey" FOREIGN KEY ("permissionId") REFERENCES "Permission"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "User" ADD CONSTRAINT "User_roleId_fkey" FOREIGN KEY ("roleId") REFERENCES "Role"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserScheme" ADD CONSTRAINT "UserScheme_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "UserScheme" ADD CONSTRAINT "UserScheme_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Zone" ADD CONSTRAINT "Zone_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BoqItem" ADD CONSTRAINT "BoqItem_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DesignPipe" ADD CONSTRAINT "DesignPipe_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "Scheme"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MeasurementEntry" ADD CONSTRAINT "MeasurementEntry_boqItemId_fkey" FOREIGN KEY ("boqItemId") REFERENCES "BoqItem"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillLine" ADD CONSTRAINT "RaBillLine_raBillId_fkey" FOREIGN KEY ("raBillId") REFERENCES "RaBill"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RaBillLine" ADD CONSTRAINT "RaBillLine_measurementEntryId_fkey" FOREIGN KEY ("measurementEntryId") REFERENCES "MeasurementEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "SurveyRecord" ADD CONSTRAINT "SurveyRecord_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "SurveyCampaign"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_entryId_fkey" FOREIGN KEY ("entryId") REFERENCES "JournalEntry"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "JournalLine" ADD CONSTRAINT "JournalLine_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "LedgerAccount"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "DocumentLine" ADD CONSTRAINT "DocumentLine_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "Document"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PaymentAllocation" ADD CONSTRAINT "PaymentAllocation_paymentId_fkey" FOREIGN KEY ("paymentId") REFERENCES "Payment"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Attendance" ADD CONSTRAINT "Attendance_staffId_fkey" FOREIGN KEY ("staffId") REFERENCES "Staff"("id") ON DELETE CASCADE ON UPDATE CASCADE;
