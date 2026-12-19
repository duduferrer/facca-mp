-- CreateEnum
CREATE TYPE "FaccaExtraType" AS ENUM ('CREDIT', 'DEBIT');

-- CreateTable
CREATE TABLE "FaccaPause" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "beginDate" DATE NOT NULL,
    "endDate" DATE,
    "observation" TEXT,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaPause_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaccaExtra" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "type" "FaccaExtraType" NOT NULL,
    "value" DECIMAL(8,2) NOT NULL,
    "description" TEXT,
    "date" DATE NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaExtra_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FaccaPause_memberId_idx" ON "FaccaPause"("memberId");

-- CreateIndex
CREATE INDEX "FaccaExtra_memberId_idx" ON "FaccaExtra"("memberId");

-- AddForeignKey
ALTER TABLE "FaccaPause" ADD CONSTRAINT "FaccaPause_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaccaExtra" ADD CONSTRAINT "FaccaExtra_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

