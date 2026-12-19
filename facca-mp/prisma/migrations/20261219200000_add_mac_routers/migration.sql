-- CreateTable
CREATE TABLE "MacRouter" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "tokenHint" TEXT NOT NULL,
    "lastFetchAt" TIMESTAMP(3),
    "lastHash" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MacRouter_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "MacRouter_name_key" ON "MacRouter"("name");

-- CreateIndex
CREATE UNIQUE INDEX "MacRouter_tokenHash_key" ON "MacRouter"("tokenHash");

