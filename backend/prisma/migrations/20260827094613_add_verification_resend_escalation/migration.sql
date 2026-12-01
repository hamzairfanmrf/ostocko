-- AlterTable
ALTER TABLE "users" ADD COLUMN     "verificationResendCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "verificationResendLastAt" TIMESTAMP(3);