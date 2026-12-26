-- CreateTable
CREATE TABLE "SiteVisit" (
    "id" TEXT NOT NULL,
    "visitor" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "scroll" INTEGER NOT NULL DEFAULT 0,
    "pages" INTEGER NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "tried" BOOLEAN NOT NULL DEFAULT false,
    "install" BOOLEAN NOT NULL DEFAULT false,
    "landing" TEXT NOT NULL DEFAULT '/',
    "source" TEXT NOT NULL DEFAULT 'Direct',
    "campaign" TEXT,
    "country" TEXT,
    "region" TEXT,
    "city" TEXT,
    "lat" DOUBLE PRECISION,
    "lon" DOUBLE PRECISION,
    "device" TEXT NOT NULL DEFAULT 'Computer',
    "os" TEXT NOT NULL DEFAULT 'Other',
    "browser" TEXT NOT NULL DEFAULT 'Other',
    "language" TEXT,
    "width" INTEGER,

    CONSTRAINT "SiteVisit_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteEvent" (
    "id" BIGSERIAL NOT NULL,
    "visitId" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "place" TEXT NOT NULL DEFAULT '',
    "detail" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "SiteEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SiteSalt" (
    "day" TEXT NOT NULL,
    "salt" TEXT NOT NULL,

    CONSTRAINT "SiteSalt_pkey" PRIMARY KEY ("day")
);

-- CreateTable
CREATE TABLE "AppEvent" (
    "id" BIGSERIAL NOT NULL,
    "shop" TEXT NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "detail" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "AppEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminSession" (
    "id" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "place" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminAttempt" (
    "id" BIGSERIAL NOT NULL,
    "at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ok" BOOLEAN NOT NULL,
    "from" TEXT NOT NULL,
    "known" TEXT NOT NULL DEFAULT '',
    "device" TEXT NOT NULL DEFAULT '',

    CONSTRAINT "AdminAttempt_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "SiteVisit_startedAt_idx" ON "SiteVisit"("startedAt");

-- CreateIndex
CREATE INDEX "SiteVisit_visitor_lastAt_idx" ON "SiteVisit"("visitor", "lastAt");

-- CreateIndex
CREATE INDEX "SiteEvent_visitId_at_idx" ON "SiteEvent"("visitId", "at");

-- CreateIndex
CREATE INDEX "SiteEvent_type_at_idx" ON "SiteEvent"("type", "at");

-- CreateIndex
CREATE INDEX "AppEvent_shop_at_idx" ON "AppEvent"("shop", "at");

-- CreateIndex
CREATE INDEX "AppEvent_type_at_idx" ON "AppEvent"("type", "at");

-- CreateIndex
CREATE INDEX "AdminAttempt_at_idx" ON "AdminAttempt"("at");

-- CreateIndex
CREATE INDEX "AdminAttempt_from_at_idx" ON "AdminAttempt"("from", "at");

-- AddForeignKey
ALTER TABLE "SiteEvent" ADD CONSTRAINT "SiteEvent_visitId_fkey" FOREIGN KEY ("visitId") REFERENCES "SiteVisit"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Stores that were here before we started to keep track.
INSERT INTO "AppEvent" ("shop", "at", "type") SELECT "shop", "installedAt", 'installed' FROM "ShopSettings";
INSERT INTO "AppEvent" ("shop", "at", "type") SELECT "shop", "uninstalledAt", 'uninstalled' FROM "ShopSettings" WHERE "uninstalledAt" IS NOT NULL;
