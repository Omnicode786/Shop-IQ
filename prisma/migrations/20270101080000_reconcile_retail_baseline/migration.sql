-- Existing application fields omitted from the historical migration files.
-- Idempotent for older deployments that installed them manually.
ALTER TYPE "PurchaseStatus" ADD VALUE IF NOT EXISTS 'PAYMENT_OUT';
ALTER TYPE "PurchaseStatus" ADD VALUE IF NOT EXISTS 'REFUND_IN';
ALTER TABLE "Product" ADD COLUMN IF NOT EXISTS "latestPurchaseCost" DECIMAL(12,2);
ALTER TABLE "Product" ALTER COLUMN "costPrice" SET DEFAULT 0;