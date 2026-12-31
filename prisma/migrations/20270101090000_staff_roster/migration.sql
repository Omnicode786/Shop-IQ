-- Additive, deliberately independent of legacy free-text User.shift.
CREATE UNIQUE INDEX "User_shopId_id_key" ON "User"("shopId", "id");
CREATE TABLE "StaffRoster" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "shopId" TEXT NOT NULL,
  "staffId" TEXT NOT NULL,
  "requestKey" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('SHIFT','UNAVAILABLE')),
  "startsAt" TIMESTAMP(3) NOT NULL,
  "endsAt" TIMESTAMP(3) NOT NULL,
  "label" TEXT,
  "createdBy" TEXT NOT NULL,
  "cancelledAt" TIMESTAMP(3),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "StaffRoster_positive_duration" CHECK ("endsAt" > "startsAt" AND "endsAt" <= "startsAt" + INTERVAL '24 hours'),
  CONSTRAINT "StaffRoster_shopId_fkey" FOREIGN KEY("shopId") REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT "StaffRoster_shopId_staffId_fkey" FOREIGN KEY("shopId","staffId") REFERENCES "User"("shopId","id") ON DELETE CASCADE ON UPDATE NO ACTION
);
CREATE UNIQUE INDEX "StaffRoster_shopId_requestKey_key" ON "StaffRoster"("shopId","requestKey");
CREATE INDEX "StaffRoster_shopId_staffId_startsAt_idx" ON "StaffRoster"("shopId","staffId","startsAt");
CREATE INDEX "StaffRoster_shopId_startsAt_idx" ON "StaffRoster"("shopId","startsAt");
