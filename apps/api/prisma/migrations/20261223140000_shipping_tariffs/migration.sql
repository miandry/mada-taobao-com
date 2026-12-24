ALTER TABLE "orders" ADD COLUMN "transport_mode" VARCHAR(8);

CREATE TABLE "shipping_category_tariffs" (
  "id" UUID NOT NULL,
  "code" VARCHAR(60) NOT NULL,
  "name" VARCHAR(120) NOT NULL,
  "sea_rate_cny_per_m3" DECIMAL(12,2) NOT NULL DEFAULT 2800,
  "air_rate_mga_per_kg" DECIMAL(14,2) NOT NULL DEFAULT 80000,
  "default_weight_kg" DECIMAL(10,3) NOT NULL DEFAULT 0.5,
  "default_volume_m3" DECIMAL(10,5) NOT NULL DEFAULT 0.005,
  "sea_days_min" INTEGER NOT NULL DEFAULT 60,
  "sea_days_max" INTEGER NOT NULL DEFAULT 75,
  "air_days_min" INTEGER NOT NULL DEFAULT 10,
  "air_days_max" INTEGER NOT NULL DEFAULT 15,
  "is_default" BOOLEAN NOT NULL DEFAULT false,
  "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shipping_category_tariffs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "shipping_category_tariffs_code_key" ON "shipping_category_tariffs"("code");

INSERT INTO "shipping_category_tariffs" ("id","code","name","is_default")
VALUES ('0193a000-0000-7000-8000-000000000001','general','Général',true);
