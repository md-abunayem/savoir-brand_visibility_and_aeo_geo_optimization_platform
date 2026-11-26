BEGIN;
DO $$ BEGIN
 IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771712 THEN RAISE EXCEPTION 'Roll back later migrations first'; END IF;
 IF EXISTS(SELECT FROM public.meter_test_receipts) OR EXISTS(SELECT FROM public.meter_test_prices) OR EXISTS(SELECT FROM public.meter_permissions WHERE capability='sandbox_merchant')
 THEN RAISE EXCEPTION 'Preserve sandbox evidence and role assignments'; END IF;
END $$;
DROP FUNCTION public.meter_test_reconciliation(text);
DROP FUNCTION public.savoir_map_test_price(uuid,text,text,uuid),public.savoir_record_test_event(jsonb);
DROP FUNCTION public.savoir_attach_test_lines(uuid,text,text,jsonb);
DROP TABLE public.meter_test_checkout_lines,public.meter_test_prices,public.meter_test_receipts;
DROP FUNCTION public.savoir_protect_test_ledger();
ALTER TABLE public.meter_permissions DROP CONSTRAINT meter_permissions_capability_check,
 ADD CHECK(capability IN ('catalog_editor','finance_approver','platform_admin'));
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771712;
COMMIT;
