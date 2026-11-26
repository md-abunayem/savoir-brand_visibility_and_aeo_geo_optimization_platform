BEGIN;
LOCK TABLE public.meter_provider_attempts,public.meter_provider_outbox,public.meter_observed_costs,public.meter_observed_tariffs,public.meter_invoice_lines IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771710
 OR EXISTS(SELECT FROM public.meter_provider_attempts) OR EXISTS(SELECT FROM public.meter_observed_tariffs)
 OR EXISTS(SELECT FROM public.meter_invoice_lines) THEN RAISE EXCEPTION 'Preserve shadow evidence and roll back later migrations first'; END IF;
END $$;
DROP FUNCTION public.savoir_meter_project(integer);
DROP TABLE public.meter_invoice_lines,public.meter_observed_costs,public.meter_observed_tariffs,public.meter_provider_outbox,public.meter_provider_attempts;
DROP FUNCTION public.savoir_meter_evidence_immutable();
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771710;
COMMIT;
