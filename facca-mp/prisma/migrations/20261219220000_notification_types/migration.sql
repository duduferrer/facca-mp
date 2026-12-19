-- Preferências de aviso por tipo. Mantém o que cada um já tinha escolhido.
ALTER TABLE "users" ADD COLUMN "emailFacca" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "emailMp" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "pushFacca" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "pushMp" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN "pushApproveAbsence" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "pushApproveRefund" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "pushApproveMac" BOOLEAN NOT NULL DEFAULT false;

UPDATE "users" SET "emailFacca" = "notifyEmail", "emailMp" = "notifyEmail";
UPDATE "users" SET "pushApproveAbsence" = "notifyManagerPush",
  "pushApproveRefund" = "notifyManagerPush",
  "pushApproveMac" = "notifyManagerPush";

ALTER TABLE "users" DROP COLUMN "notifyEmail",
DROP COLUMN "notifyManagerPush";
