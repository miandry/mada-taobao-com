CREATE TABLE "payment_settings" (
  "method" VARCHAR(20) NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "phone" VARCHAR(40) NOT NULL DEFAULT '',
  "account_name" VARCHAR(120) NOT NULL DEFAULT '',
  "instructions" VARCHAR(500) NOT NULL DEFAULT '',
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_settings_pkey" PRIMARY KEY ("method")
);
INSERT INTO "payment_settings" ("method") VALUES ('MVOLA'),('ORANGE_MONEY'),('CARD');
