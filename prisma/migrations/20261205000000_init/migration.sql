-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateTable
CREATE TABLE "Session" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "state" TEXT NOT NULL,
    "isOnline" BOOLEAN NOT NULL DEFAULT false,
    "scope" TEXT,
    "expires" TIMESTAMP(3),
    "accessToken" TEXT NOT NULL,
    "userId" BIGINT,
    "firstName" TEXT,
    "lastName" TEXT,
    "email" TEXT,
    "accountOwner" BOOLEAN NOT NULL DEFAULT false,
    "locale" TEXT,
    "collaborator" BOOLEAN DEFAULT false,
    "emailVerified" BOOLEAN DEFAULT false,
    "refreshToken" TEXT,
    "refreshTokenExpires" TIMESTAMP(3),

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ShopSettings" (
    "shop" TEXT NOT NULL,
    "plan" TEXT NOT NULL DEFAULT 'free',
    "installedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "uninstalledAt" TIMESTAMP(3),
    "shopName" TEXT,
    "shopEmail" TEXT,
    "currencyCode" TEXT NOT NULL DEFAULT 'USD',
    "autoPublish" BOOLEAN NOT NULL DEFAULT true,
    "autoPublishMinRating" INTEGER NOT NULL DEFAULT 4,
    "profanityFilter" BOOLEAN NOT NULL DEFAULT true,
    "showImportedLabel" BOOLEAN NOT NULL DEFAULT true,
    "requestsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "requestDelayDays" INTEGER NOT NULL DEFAULT 7,
    "reminderEnabled" BOOLEAN NOT NULL DEFAULT true,
    "reminderDelayDays" INTEGER NOT NULL DEFAULT 7,
    "emailSenderName" TEXT,
    "emailReplyTo" TEXT,
    "emailSubject" TEXT NOT NULL DEFAULT 'How did you like your order from {shop_name}?',
    "emailHeading" TEXT NOT NULL DEFAULT 'We''d love your feedback',
    "emailBody" TEXT NOT NULL DEFAULT 'Hi {customer_name}, thanks for shopping with {shop_name}! Could you take a moment to review what you bought? It really helps us and other shoppers.',
    "emailsSentThisMonth" INTEGER NOT NULL DEFAULT 0,
    "emailMonthKey" TEXT NOT NULL DEFAULT '',
    "rewardEnabled" BOOLEAN NOT NULL DEFAULT false,
    "rewardTrigger" TEXT NOT NULL DEFAULT 'media',
    "rewardType" TEXT NOT NULL DEFAULT 'percentage',
    "rewardValue" DOUBLE PRECISION NOT NULL DEFAULT 10,
    "rewardExpiryDays" INTEGER NOT NULL DEFAULT 30,
    "alertsEnabled" BOOLEAN NOT NULL DEFAULT true,
    "alertEmail" TEXT,
    "alertMaxRating" INTEGER NOT NULL DEFAULT 3,
    "alertOnQuestion" BOOLEAN NOT NULL DEFAULT true,
    "qaEnabled" BOOLEAN NOT NULL DEFAULT true,
    "qaAutoPublish" BOOLEAN NOT NULL DEFAULT false,
    "starColor" TEXT NOT NULL DEFAULT '#FFB400',
    "accentColor" TEXT NOT NULL DEFAULT '#111111',
    "widgetHeading" TEXT NOT NULL DEFAULT 'Customer Reviews',
    "reviewsPerPage" INTEGER NOT NULL DEFAULT 5,
    "extensionKeyHash" TEXT,
    "extensionKeyHint" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ShopSettings_pkey" PRIMARY KEY ("shop")
);

-- CreateTable
CREATE TABLE "Review" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productTitle" TEXT NOT NULL DEFAULT '',
    "productHandle" TEXT NOT NULL DEFAULT '',
    "rating" INTEGER NOT NULL,
    "title" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "authorName" TEXT NOT NULL,
    "authorEmail" TEXT,
    "authorCountry" TEXT,
    "customerId" TEXT,
    "orderId" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "featured" BOOLEAN NOT NULL DEFAULT false,
    "source" TEXT NOT NULL DEFAULT 'web',
    "externalId" TEXT,
    "reply" TEXT,
    "repliedAt" TIMESTAMP(3),
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "locale" TEXT,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Review_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewMedia" (
    "id" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "type" TEXT NOT NULL DEFAULT 'image',
    "url" TEXT NOT NULL DEFAULT '',
    "thumbnailUrl" TEXT,
    "fileId" TEXT,
    "sourceUrl" TEXT,
    "position" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewMedia_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Question" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "productId" TEXT NOT NULL,
    "productTitle" TEXT NOT NULL DEFAULT '',
    "productHandle" TEXT NOT NULL DEFAULT '',
    "body" TEXT NOT NULL,
    "askerName" TEXT NOT NULL,
    "askerEmail" TEXT,
    "answer" TEXT,
    "answeredAt" TIMESTAMP(3),
    "status" TEXT NOT NULL DEFAULT 'pending',
    "helpfulCount" INTEGER NOT NULL DEFAULT 0,
    "ip" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Question_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RewardCode" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "reviewId" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "discountId" TEXT,
    "email" TEXT NOT NULL,
    "emailedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RewardCode_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ReviewRequest" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "orderId" TEXT NOT NULL,
    "orderName" TEXT NOT NULL DEFAULT '',
    "customerId" TEXT,
    "customerEmail" TEXT NOT NULL,
    "customerName" TEXT NOT NULL DEFAULT '',
    "productIds" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'scheduled',
    "sendAt" TIMESTAMP(3) NOT NULL,
    "sentAt" TIMESTAMP(3),
    "remindAt" TIMESTAMP(3),
    "remindedAt" TIMESTAMP(3),
    "lastError" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ReviewRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ImportJob" (
    "id" TEXT NOT NULL,
    "shop" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'queued',
    "sourceUrl" TEXT,
    "productId" TEXT,
    "productTitle" TEXT,
    "options" TEXT NOT NULL DEFAULT '{}',
    "total" INTEGER NOT NULL DEFAULT 0,
    "imported" INTEGER NOT NULL DEFAULT 0,
    "skipped" INTEGER NOT NULL DEFAULT 0,
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finishedAt" TIMESTAMP(3),

    CONSTRAINT "ImportJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "EmailDay" (
    "day" TEXT NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "EmailDay_pkey" PRIMARY KEY ("day")
);

-- CreateIndex
CREATE INDEX "Session_shop_idx" ON "Session"("shop");

-- CreateIndex
CREATE UNIQUE INDEX "ShopSettings_extensionKeyHash_key" ON "ShopSettings"("extensionKeyHash");

-- CreateIndex
CREATE INDEX "Review_shop_productId_status_idx" ON "Review"("shop", "productId", "status");

-- CreateIndex
CREATE INDEX "Review_shop_status_createdAt_idx" ON "Review"("shop", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Review_shop_authorEmail_idx" ON "Review"("shop", "authorEmail");

-- CreateIndex
CREATE UNIQUE INDEX "Review_shop_source_externalId_key" ON "Review"("shop", "source", "externalId");

-- CreateIndex
CREATE INDEX "ReviewMedia_reviewId_idx" ON "ReviewMedia"("reviewId");

-- CreateIndex
CREATE INDEX "ReviewMedia_fileId_idx" ON "ReviewMedia"("fileId");

-- CreateIndex
CREATE INDEX "Question_shop_productId_status_idx" ON "Question"("shop", "productId", "status");

-- CreateIndex
CREATE INDEX "Question_shop_status_createdAt_idx" ON "Question"("shop", "status", "createdAt");

-- CreateIndex
CREATE INDEX "Question_shop_askerEmail_idx" ON "Question"("shop", "askerEmail");

-- CreateIndex
CREATE UNIQUE INDEX "RewardCode_reviewId_key" ON "RewardCode"("reviewId");

-- CreateIndex
CREATE INDEX "RewardCode_shop_idx" ON "RewardCode"("shop");

-- CreateIndex
CREATE INDEX "ReviewRequest_status_sendAt_idx" ON "ReviewRequest"("status", "sendAt");

-- CreateIndex
CREATE INDEX "ReviewRequest_status_remindAt_idx" ON "ReviewRequest"("status", "remindAt");

-- CreateIndex
CREATE INDEX "ReviewRequest_shop_customerEmail_idx" ON "ReviewRequest"("shop", "customerEmail");

-- CreateIndex
CREATE UNIQUE INDEX "ReviewRequest_shop_orderId_key" ON "ReviewRequest"("shop", "orderId");

-- CreateIndex
CREATE INDEX "ImportJob_shop_createdAt_idx" ON "ImportJob"("shop", "createdAt");

-- CreateIndex
CREATE INDEX "ImportJob_status_createdAt_idx" ON "ImportJob"("status", "createdAt");

-- AddForeignKey
ALTER TABLE "ReviewMedia" ADD CONSTRAINT "ReviewMedia_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RewardCode" ADD CONSTRAINT "RewardCode_reviewId_fkey" FOREIGN KEY ("reviewId") REFERENCES "Review"("id") ON DELETE CASCADE ON UPDATE CASCADE;

