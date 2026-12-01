-- AlterTable
ALTER TABLE "plans" ADD COLUMN     "allowTrial" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "trialDuration" INTEGER,
ADD COLUMN     "trialDurationUnit" "TrialDurationUnit";