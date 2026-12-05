-- AlterTable
ALTER TABLE "ShopSettings" ADD COLUMN     "aiSummaries" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "checkoutPrompt" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "feedToken" TEXT,
ADD COLUMN     "formQuestions" TEXT NOT NULL DEFAULT '[]',
ADD COLUMN     "klaviyoKey" TEXT,
ADD COLUMN     "requestChannel" TEXT NOT NULL DEFAULT 'brainbox',
ADD COLUMN     "webhookSecret" TEXT,
ADD COLUMN     "webhookUrl" TEXT;

-- AlterTable
ALTER TABLE "Review" ADD COLUMN     "attributes" TEXT;

-- CreateTable
CREATE TABLE "ProductGroup" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "productIds" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ProductGroup_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ProductInsight" (
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "highlights" TEXT NOT NULL DEFAULT '[]',
    "reviewCount" INTEGER NOT NULL,
    "generatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ProductInsight_pkey" PRIMARY KEY ("shop","productId")
);

-- CreateIndex
CREATE INDEX "ProductGroup_shop_idx" ON "ProductGroup"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "ShopSettings_feedToken_key" ON "ShopSettings"("feedToken");

-- CreateIndex
CREATE INDEX "Review_shop_orderId_idx" ON "Review"("shop", "orderId");

-- CreateIndex
CREATE INDEX "Review_shop_customerId_idx" ON "Review"("shop", "customerId");

-- CreateIndex
CREATE INDEX "RewardCode_shop_email_idx" ON "RewardCode"("shop", "email");

-- CreateIndex
CREATE INDEX "ReviewRequest_shop_customerId_idx" ON "ReviewRequest"("shop", "customerId");

