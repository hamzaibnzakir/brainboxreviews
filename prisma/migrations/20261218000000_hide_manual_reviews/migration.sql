-- Merchants can no longer write reviews by hand (Shopify App Store requirement 1.1.4).
-- Hide any that were added before, so only genuine customer and imported reviews show.
UPDATE "Review" SET "status" = 'rejected', "featured" = false WHERE "source" = 'manual' AND "status" <> 'rejected';
