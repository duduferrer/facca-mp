-- CreateTable
CREATE TABLE "FaccaOpening" (
    "memberId" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "value" DECIMAL(8,2) NOT NULL,
    "createdById" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FaccaOpening_pkey" PRIMARY KEY ("memberId")
);

-- AddForeignKey
ALTER TABLE "FaccaOpening" ADD CONSTRAINT "FaccaOpening_memberId_fkey" FOREIGN KEY ("memberId") REFERENCES "FaccaMember"("id") ON DELETE CASCADE ON UPDATE CASCADE;

