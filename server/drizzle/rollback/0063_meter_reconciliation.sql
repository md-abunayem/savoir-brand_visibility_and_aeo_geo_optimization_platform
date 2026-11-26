BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$' OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771715
 OR EXISTS(SELECT FROM public.meter_recon_checkpoints) OR EXISTS(SELECT FROM public.meter_recon_scopes)
 OR EXISTS(SELECT FROM public.meter_invoice_lines) THEN RAISE EXCEPTION 'Preserve reconciliation evidence'; END IF;
END $$;
DROP FUNCTION public.savoir_meter_checkpoint(uuid,uuid,text,text,text);
DROP TABLE public.meter_recon_checkpoints,public.meter_recon_scopes;
DROP TRIGGER validate_invoice_line ON public.meter_invoice_lines;
DROP FUNCTION public.savoir_validate_invoice_line();
ALTER TABLE public.meter_invoice_lines DROP COLUMN evidence_class,DROP COLUMN source_hash,DROP COLUMN sku,DROP COLUMN billing_unit,DROP COLUMN invoiced_model,DROP COLUMN corrects_id,DROP COLUMN disputed,DROP COLUMN allocations;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771715;
COMMIT;
