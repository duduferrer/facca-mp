-- CreateTable
CREATE TABLE "PayIntent" (
    "id" TEXT NOT NULL,
    "payerUserId" TEXT NOT NULL,
    "kind" "BalanceTarget" NOT NULL,
    "targetUserId" TEXT,
    "targetMemberId" TEXT,
    "value" DECIMAL(8,2) NOT NULL,
    "ownValue" DECIMAL(8,2) NOT NULL DEFAULT 0,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PayIntent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "PayIntent_payerUserId_kind_idx" ON "PayIntent"("payerUserId", "kind");

-- AddForeignKey
ALTER TABLE "PayIntent" ADD CONSTRAINT "PayIntent_payerUserId_fkey" FOREIGN KEY ("payerUserId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

