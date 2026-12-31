-- Nullable by design; existing tenants choose instead of being silently reclassified.
CREATE TYPE "WorkspaceBusinessType" AS ENUM ('RESTAURANT','RETAIL','KIRYANA','WAREHOUSE','WHOLESALE','APPAREL','ELECTRONICS');
ALTER TABLE "Shop" ADD COLUMN "businessType" "WorkspaceBusinessType";