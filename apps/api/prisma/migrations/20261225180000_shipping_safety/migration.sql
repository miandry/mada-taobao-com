ALTER TABLE "orders" ADD COLUMN "shipping_confidence" VARCHAR(12),
  ADD COLUMN "shipping_needs_review" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "shipping_raw_mga" DECIMAL(16,2),
  ADD COLUMN "shipping_complement_mga" DECIMAL(16,2),
  ADD COLUMN "shipping_note" VARCHAR(500);

CREATE TABLE "shipping_settings" (
  "id" VARCHAR(20) NOT NULL,
  "margin_measured_pct" DECIMAL(5,2) NOT NULL DEFAULT 10,
  "margin_estimated_pct" DECIMAL(5,2) NOT NULL DEFAULT 25,
  "volumetric_kg_per_m3" DECIMAL(8,2) NOT NULL DEFAULT 167,
  "min_shipping_mga_per_item" DECIMAL(14,2) NOT NULL DEFAULT 3000,
  "min_shipping_mga_per_order" DECIMAL(14,2) NOT NULL DEFAULT 10000,
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "shipping_settings_pkey" PRIMARY KEY ("id")
);
INSERT INTO "shipping_settings" ("id") VALUES ('default');
