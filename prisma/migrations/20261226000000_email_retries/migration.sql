-- Review emails: count tries, and know since when an email has been "sending" (to recover it after a crash).
ALTER TABLE "ReviewRequest" ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ReviewRequest" ADD COLUMN "claimedAt" TIMESTAMP(3);
