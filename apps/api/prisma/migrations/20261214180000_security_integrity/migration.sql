-- MadaTaobao: database integrity and immutable financial/audit records

-- 1. User must have at least one contact method.
ALTER TABLE "users"
ADD CONSTRAINT "users_email_or_phone_check"
CHECK ("email" IS NOT NULL OR "phone" IS NOT NULL);

-- 2. Only one active default address per user.
CREATE UNIQUE INDEX "user_addresses_one_active_default_per_user"
ON "user_addresses" ("user_id")
WHERE "is_default" = true AND "deleted_at" IS NULL;

-- 3. Only one primary image per product.
CREATE UNIQUE INDEX "product_images_one_primary_per_product"
ON "product_images" ("product_id")
WHERE "is_primary" = true;

-- 4. Positive quantities.
ALTER TABLE "cart_items"
ADD CONSTRAINT "cart_items_quantity_positive"
CHECK ("quantity" > 0);

ALTER TABLE "order_items"
ADD CONSTRAINT "order_items_quantity_positive"
CHECK ("quantity" > 0);

ALTER TABLE "warehouse_package_items"
ADD CONSTRAINT "warehouse_package_items_quantity_received_positive"
CHECK ("quantity_received" > 0);

ALTER TABLE "shipment_items"
ADD CONSTRAINT "shipment_items_quantity_positive"
CHECK ("quantity" > 0);

-- 5. Positive ledger amounts.
ALTER TABLE "financial_ledger_entries"
ADD CONSTRAINT "financial_ledger_entries_amount_positive"
CHECK ("amount" > 0);

-- 6. Reject UPDATE and DELETE on immutable records.
CREATE OR REPLACE FUNCTION "mada_reject_immutable_mutation"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'Immutable record: UPDATE and DELETE are forbidden on table %',
    TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "financial_ledger_entries_immutable"
BEFORE UPDATE OR DELETE ON "financial_ledger_entries"
FOR EACH ROW EXECUTE FUNCTION "mada_reject_immutable_mutation"();

CREATE TRIGGER "audit_logs_immutable"
BEFORE UPDATE OR DELETE ON "audit_logs"
FOR EACH ROW EXECUTE FUNCTION "mada_reject_immutable_mutation"();

CREATE TRIGGER "order_status_history_immutable"
BEFORE UPDATE OR DELETE ON "order_status_history"
FOR EACH ROW EXECUTE FUNCTION "mada_reject_immutable_mutation"();

CREATE TRIGGER "warehouse_events_immutable"
BEFORE UPDATE OR DELETE ON "warehouse_events"
FOR EACH ROW EXECUTE FUNCTION "mada_reject_immutable_mutation"();

-- Also prevent TRUNCATE on immutable tables.
CREATE OR REPLACE FUNCTION "mada_reject_immutable_truncate"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION
    'Immutable records: TRUNCATE is forbidden on table %',
    TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "financial_ledger_entries_no_truncate"
BEFORE TRUNCATE ON "financial_ledger_entries"
FOR EACH STATEMENT EXECUTE FUNCTION "mada_reject_immutable_truncate"();

CREATE TRIGGER "audit_logs_no_truncate"
BEFORE TRUNCATE ON "audit_logs"
FOR EACH STATEMENT EXECUTE FUNCTION "mada_reject_immutable_truncate"();

CREATE TRIGGER "order_status_history_no_truncate"
BEFORE TRUNCATE ON "order_status_history"
FOR EACH STATEMENT EXECUTE FUNCTION "mada_reject_immutable_truncate"();

CREATE TRIGGER "warehouse_events_no_truncate"
BEFORE TRUNCATE ON "warehouse_events"
FOR EACH STATEMENT EXECUTE FUNCTION "mada_reject_immutable_truncate"();

-- 7. Deferred double-entry accounting validation.
-- The check runs at transaction commit, after all journal entries are inserted.
CREATE OR REPLACE FUNCTION "mada_check_ledger_balance"()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  debit_total NUMERIC;
  credit_total NUMERIC;
BEGIN
  SELECT
    COALESCE(SUM("amount") FILTER (WHERE "entry_type" = 'DEBIT'), 0),
    COALESCE(SUM("amount") FILTER (WHERE "entry_type" = 'CREDIT'), 0)
  INTO debit_total, credit_total
  FROM "financial_ledger_entries"
  WHERE "journal_group_id" = NEW."journal_group_id"
    AND "currency_code" = NEW."currency_code";

  IF debit_total <> credit_total THEN
    RAISE EXCEPTION
      'Unbalanced journal group %. Currency %. Debits: %, credits: %',
      NEW."journal_group_id",
      NEW."currency_code",
      debit_total,
      credit_total
      USING ERRCODE = '23514';
  END IF;

  RETURN NULL;
END;
$$;

CREATE CONSTRAINT TRIGGER "financial_ledger_entries_balance_check"
AFTER INSERT ON "financial_ledger_entries"
DEFERRABLE INITIALLY DEFERRED
FOR EACH ROW
EXECUTE FUNCTION "mada_check_ledger_balance"();

-- 8. Preserve actor references in immutable historical records.
-- Physical deletion of referenced users must be restricted.

ALTER TABLE "audit_logs"
DROP CONSTRAINT "audit_logs_actor_id_fkey";

ALTER TABLE "audit_logs"
ADD CONSTRAINT "audit_logs_actor_id_fkey"
FOREIGN KEY ("actor_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "order_status_history"
DROP CONSTRAINT "order_status_history_changed_by_id_fkey";

ALTER TABLE "order_status_history"
ADD CONSTRAINT "order_status_history_changed_by_id_fkey"
FOREIGN KEY ("changed_by_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "warehouse_events"
DROP CONSTRAINT "warehouse_events_actor_id_fkey";

ALTER TABLE "warehouse_events"
ADD CONSTRAINT "warehouse_events_actor_id_fkey"
FOREIGN KEY ("actor_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "financial_ledger_entries"
DROP CONSTRAINT "financial_ledger_entries_created_by_id_fkey";

ALTER TABLE "financial_ledger_entries"
ADD CONSTRAINT "financial_ledger_entries_created_by_id_fkey"
FOREIGN KEY ("created_by_id") REFERENCES "users"("id")
ON DELETE RESTRICT ON UPDATE CASCADE;
