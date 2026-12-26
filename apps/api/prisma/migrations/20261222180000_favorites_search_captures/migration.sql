-- CreateEnum
CREATE TYPE "SearchCaptureStatus" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "saved_products" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "platform" "SourcePlatform" NOT NULL,
    "external_product_id" VARCHAR(120) NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "price_cny" DECIMAL(12,2),
    "image_url" TEXT,
    "source_url" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "saved_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "search_captures" (
    "id" UUID NOT NULL,
    "keyword" VARCHAR(300) NOT NULL,
    "platform" "SourcePlatform" NOT NULL,
    "external_product_id" VARCHAR(120) NOT NULL,
    "title" VARCHAR(500) NOT NULL,
    "price_cny" DECIMAL(12,2) NOT NULL DEFAULT 0,
    "image_urls" JSONB NOT NULL DEFAULT '[]',
    "source_url" TEXT NOT NULL,
    "status" "SearchCaptureStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "product_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(3),
    CONSTRAINT "search_captures_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "saved_products_user_id_platform_external_product_id_key" ON "saved_products"("user_id", "platform", "external_product_id");
CREATE INDEX "saved_products_user_id_created_at_idx" ON "saved_products"("user_id", "created_at");
CREATE UNIQUE INDEX "search_captures_platform_external_product_id_key" ON "search_captures"("platform", "external_product_id");
CREATE INDEX "search_captures_status_created_at_idx" ON "search_captures"("status", "created_at");

ALTER TABLE "saved_products" ADD CONSTRAINT "saved_products_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
