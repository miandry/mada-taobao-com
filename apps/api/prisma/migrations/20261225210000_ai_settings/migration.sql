CREATE TABLE "ai_settings" (
  "id" VARCHAR(20) NOT NULL DEFAULT 'default',
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "provider" VARCHAR(12) NOT NULL DEFAULT 'CLAUDE',
  "providers" JSONB NOT NULL DEFAULT '{}',
  "updated_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_settings_pkey" PRIMARY KEY ("id")
);
