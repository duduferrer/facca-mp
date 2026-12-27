-- Caixa da FACCA: data própria, item da lista de compras, quem pagou e
-- check de reembolso.

-- AlterTable
ALTER TABLE "FACCAOperation" ADD COLUMN "date" DATE,
ADD COLUMN "isPurchase" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "paidByMemberId" TEXT,
ADD COLUMN "reimbursedAt" TIMESTAMP(3),
ADD COLUMN "reimbursedById" TEXT,
ALTER COLUMN "value" SET DATA TYPE DECIMAL(8,2);

-- Lançamentos antigos: o dia (em Brasília) em que foram gravados, e os
-- itens da lista de compras marcados como compra.
UPDATE "FACCAOperation"
SET "date" = (("timeStamp" AT TIME ZONE 'UTC') AT TIME ZONE 'America/Sao_Paulo')::date;
UPDATE "FACCAOperation" SET "isPurchase" = true WHERE "observation" LIKE 'Compra: %';

ALTER TABLE "FACCAOperation" ALTER COLUMN "date" SET NOT NULL;

-- CreateIndex
CREATE INDEX "FACCAOperation_date_idx" ON "FACCAOperation"("date");

-- AddForeignKey
ALTER TABLE "FACCAOperation" ADD CONSTRAINT "FACCAOperation_paidByMemberId_fkey" FOREIGN KEY ("paidByMemberId") REFERENCES "FaccaMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;
