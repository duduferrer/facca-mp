-- CreateEnum
CREATE TYPE "FaccaAbsenceStatus" AS ENUM ('PENDING', 'APPROVED');

-- CreateTable
CREATE TABLE "FaccaMember" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "activeFrom" DATE NOT NULL,
    "activeUntil" DATE,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaMember_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaccaAbsence" (
    "id" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "beginDate" DATE NOT NULL,
    "endDate" DATE NOT NULL,
    "observation" TEXT,
    "status" "FaccaAbsenceStatus" NOT NULL DEFAULT 'PENDING',
    "createdById" TEXT NOT NULL,
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaAbsence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FaccaMonthlyFee" (
    "year" INTEGER NOT NULL,
    "month" INTEGER NOT NULL,
    "value" DECIMAL(8,2) NOT NULL,

    CONSTRAINT "FaccaMonthlyFee_pkey" PRIMARY KEY ("year","month")
);

-- CreateIndex
CREATE UNIQUE INDEX "FaccaMember_name_key" ON "FaccaMember"("name");

-- CreateIndex
CREATE UNIQUE INDEX "FaccaMember_userId_key" ON "FaccaMember"("userId");

-- CreateIndex
CREATE INDEX "FaccaAbsence_memberId_idx" ON "FaccaAbsence"("memberId");

-- AddForeignKey
ALTER TABLE "FaccaMember" ADD CONSTRAINT "FaccaMember_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaccaAbsence" ADD CONSTRAINT "FaccaAbsence_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

