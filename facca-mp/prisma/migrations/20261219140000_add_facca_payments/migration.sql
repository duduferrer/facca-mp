-- CreateTable
CREATE TABLE "FaccaPayment" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "date" DATE NOT NULL,
    "value" DECIMAL(8,2) NOT NULL,
    "payerName" TEXT,
    "description" TEXT,
    "externalId" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaPayment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaccaPayerName" (
    "key" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,

    CONSTRAINT "FaccaPayerName_pkey" PRIMARY KEY ("key")
);

-- CreateIndex
CREATE UNIQUE INDEX "FaccaPayment_externalId_key" ON "FaccaPayment"("externalId");

-- CreateIndex
CREATE INDEX "FaccaPayment_memberId_idx" ON "FaccaPayment"("memberId");

-- AddForeignKey
ALTER TABLE "FaccaPayment" ADD CONSTRAINT "FaccaPayment_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaccaPayerName" ADD CONSTRAINT "FaccaPayerName_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

