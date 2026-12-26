ALTER TABLE "orders" ADD COLUMN "shipping_real_mga" DECIMAL(16,2),
  ADD COLUMN "shipping_category_code" VARCHAR(60);

CREATE TABLE "product_shipping_estimates" (
  "key" VARCHAR(64) NOT NULL,
  "title_snapshot" VARCHAR(300) NOT NULL,
  "category_code" VARCHAR(60) NOT NULL DEFAULT '',
  "weight_kg" DECIMAL(8,3) NOT NULL,
  "volume_m3" DECIMAL(8,4) NOT NULL,
  "source" VARCHAR(12) NOT NULL DEFAULT 'AI',
  "model" VARCHAR(80),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "product_shipping_estimates_pkey" PRIMARY KEY ("key")
);
