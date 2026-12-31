CREATE TABLE "RestaurantProfile" (
  "shopId" TEXT PRIMARY KEY REFERENCES "Shop"("id") ON DELETE CASCADE,
  "publicCode" TEXT NOT NULL UNIQUE,
  "directOpen" BOOLEAN NOT NULL DEFAULT FALSE
);
CREATE TABLE "RestaurantDish" (
  "id" TEXT PRIMARY KEY,
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "productId" TEXT NOT NULL UNIQUE REFERENCES "Product"("id") ON DELETE RESTRICT,
  "name" TEXT NOT NULL,
  "pricePaisa" INTEGER NOT NULL CHECK ("pricePaisa" BETWEEN 1 AND 10000000),
  "recipe" JSONB NOT NULL, "modifiers" JSONB NOT NULL,
  "active" BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX "RestaurantDish_shopId_active_name_idx" ON "RestaurantDish"("shopId","active","name");
CREATE TABLE "RestaurantTicket" (
  "id" TEXT PRIMARY KEY,
  "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "requestKey" TEXT NOT NULL, "fingerprint" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('DINE_IN','TAKEAWAY','DIRECT')),
  "tableLabel" TEXT,
  "state" TEXT NOT NULL CHECK ("state" IN ('REQUESTED','QUEUED','COOKING','READY','CLOSED','DECLINED')),
  "lines" JSONB NOT NULL, "totalPaisa" INTEGER NOT NULL CHECK ("totalPaisa" > 0),
  "customerId" TEXT REFERENCES "Customer"("id") ON DELETE SET NULL,
  "invoiceId" TEXT UNIQUE REFERENCES "Invoice"("id") ON DELETE RESTRICT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  UNIQUE("shopId","requestKey")
);
CREATE INDEX "RestaurantTicket_shopId_state_createdAt_idx" ON "RestaurantTicket"("shopId","state","createdAt");
CREATE TABLE "RestaurantReservation" (
  "id" TEXT PRIMARY KEY, "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE,
  "requestKey" TEXT NOT NULL, "guest" TEXT NOT NULL, "tableKey" TEXT NOT NULL,
  "party" INTEGER NOT NULL CHECK ("party" BETWEEN 1 AND 100),
  "startsAt" TIMESTAMP(3) NOT NULL, "endsAt" TIMESTAMP(3) NOT NULL CHECK ("endsAt">"startsAt"),
  "state" TEXT NOT NULL DEFAULT 'BOOKED' CHECK ("state" IN ('BOOKED','SEATED','DONE','CANCELLED')),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE ("shopId","requestKey")
);
CREATE INDEX "RestaurantReservation_shopId_tableKey_startsAt_idx" ON "RestaurantReservation"("shopId","tableKey","startsAt");
