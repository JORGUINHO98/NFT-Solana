CREATE TABLE "nft_rewards" (
"id" UUID PRIMARY KEY, "companyId" UUID NOT NULL, "saleId" UUID NOT NULL UNIQUE,
"recipient" VARCHAR(44) NOT NULL, "collection" VARCHAR(44) NOT NULL,
"uri" VARCHAR(200) NOT NULL, "name" VARCHAR(100) NOT NULL, "saleHash" CHAR(64) NOT NULL,
"assetAddress" VARCHAR(44) UNIQUE, "status" VARCHAR(16) NOT NULL DEFAULT 'PENDING',
"attempts" INTEGER NOT NULL DEFAULT 0, "availableAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
"lastError" VARCHAR(80), "confirmedAt" TIMESTAMP(3), "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
CONSTRAINT "nft_rewards_saleId_companyId_fkey" FOREIGN KEY ("saleId","companyId") REFERENCES "trade_documents"("id","companyId") ON DELETE RESTRICT ON UPDATE CASCADE,
CONSTRAINT "nft_rewards_status_check" CHECK ("status" IN ('PENDING','CONFIRMED'))
);
CREATE INDEX "nft_rewards_companyId_status_availableAt_idx" ON "nft_rewards"("companyId","status","availableAt");
CREATE UNIQUE INDEX "nft_rewards_saleId_companyId_key" ON "nft_rewards"("saleId","companyId");
