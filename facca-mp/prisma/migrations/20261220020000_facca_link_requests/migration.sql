-- CreateEnum
CREATE TYPE "FaccaLinkStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "pushApproveLink" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "FaccaLinkRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "memberId" TEXT NOT NULL,
    "status" "FaccaLinkStatus" NOT NULL DEFAULT 'PENDING',
    "reviewedById" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaLinkRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "FaccaLinkRequest_userId_idx" ON "FaccaLinkRequest"("userId");

-- CreateIndex
CREATE INDEX "FaccaLinkRequest_status_idx" ON "FaccaLinkRequest"("status");

-- AddForeignKey
ALTER TABLE "FaccaLinkRequest" ADD CONSTRAINT "FaccaLinkRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FaccaLinkRequest" ADD CONSTRAINT "FaccaLinkRequest_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

