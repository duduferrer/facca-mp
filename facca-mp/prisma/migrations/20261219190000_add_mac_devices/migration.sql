-- CreateEnum
CREATE TYPE "MacStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "MacDevice" (
    "id" TEXT NOT NULL,
    "userId" TEXT,
    "memberId" TEXT,
    "ownerName" TEXT NOT NULL,
    "label" TEXT NOT NULL DEFAULT '',
    "mac" TEXT NOT NULL,
    "status" "MacStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MacDevice_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MacDevice_mac_key" ON "MacDevice"("mac");

-- CreateIndex
CREATE INDEX "MacDevice_userId_idx" ON "MacDevice"("userId");

-- CreateIndex
CREATE INDEX "MacDevice_memberId_idx" ON "MacDevice"("memberId");

-- CreateIndex
CREATE INDEX "MacDevice_status_idx" ON "MacDevice"("status");

-- AddForeignKey
ALTER TABLE "MacDevice" ADD CONSTRAINT "MacDevice_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MacDevice" ADD CONSTRAINT "MacDevice_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE SET NULL ON UPDATE CASCADE;

