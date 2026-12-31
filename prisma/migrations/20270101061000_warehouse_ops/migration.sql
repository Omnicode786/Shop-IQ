-- Additive: existing on-hand stock is immediately available on the shop floor.
CREATE TABLE "WarehouseLocation" (
  "id" TEXT PRIMARY KEY, "shopId" TEXT NOT NULL REFERENCES "Shop"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "name" TEXT NOT NULL, "nameKey" TEXT NOT NULL, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "WarehouseLocation_shopId_nameKey_key" ON "WarehouseLocation"("shopId","nameKey");
CREATE UNIQUE INDEX "WarehouseLocation_shopId_id_key" ON "WarehouseLocation"("shopId","id");
CREATE TABLE "WarehouseBalance" (
  "shopId" TEXT NOT NULL, "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "locationId" TEXT NOT NULL, "quantity" INTEGER NOT NULL DEFAULT 0 CHECK ("quantity" >= 0),
  PRIMARY KEY ("shopId","productId","locationId"),
  FOREIGN KEY ("shopId","locationId") REFERENCES "WarehouseLocation"("shopId","id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE TABLE "WarehouseMove" (
  "id" TEXT PRIMARY KEY, "shopId" TEXT NOT NULL, "requestId" TEXT NOT NULL, "signature" TEXT NOT NULL,
  "kind" TEXT NOT NULL CHECK ("kind" IN ('RECEIVE','DISPATCH','TRANSFER','COUNT')),
  "productId" TEXT NOT NULL REFERENCES "Product"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "userId" TEXT NOT NULL REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  "quantity" INTEGER NOT NULL CHECK ("quantity" >= 0), "fromName" TEXT, "toName" TEXT,
  "beforeTotal" INTEGER NOT NULL, "afterTotal" INTEGER NOT NULL, "note" TEXT, "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX "WarehouseMove_shopId_requestId_key" ON "WarehouseMove"("shopId","requestId");
CREATE INDEX "WarehouseMove_shopId_createdAt_idx" ON "WarehouseMove"("shopId","createdAt");
-- Other existing sales/purchase/count paths may consume floor stock, but not stock
-- physically allocated to a named bin. Warehouse writes hold the same Product row lock.
CREATE FUNCTION shopiq_guard_allocated_stock() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF EXISTS (SELECT 1 FROM "WarehouseBalance" WHERE "shopId"=NEW."shopId" AND "productId"=NEW.id AND quantity > 0)
     AND NEW."stockQty" < (SELECT COALESCE(SUM(quantity),0) FROM "WarehouseBalance" WHERE "shopId"=NEW."shopId" AND "productId"=NEW.id)
  THEN RAISE EXCEPTION 'Move the allocated stock to Shop floor first' USING ERRCODE='23514', CONSTRAINT='warehouse_allocated_stock';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER shopiq_allocated_stock_guard BEFORE UPDATE OF "stockQty" ON "Product"
FOR EACH ROW WHEN (NEW."stockQty" < OLD."stockQty") EXECUTE FUNCTION shopiq_guard_allocated_stock();
