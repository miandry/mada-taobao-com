ALTER TYPE "OrderStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_SUBMITTED';

ALTER TABLE "orders"
  ADD COLUMN "payment_reference" VARCHAR(80),
  ADD COLUMN "payment_method_label" VARCHAR(40),
  ADD COLUMN "payment_proof_path" TEXT,
  ADD COLUMN "payment_submitted_at" TIMESTAMPTZ(3),
  ADD COLUMN "payment_reject_reason" TEXT;
