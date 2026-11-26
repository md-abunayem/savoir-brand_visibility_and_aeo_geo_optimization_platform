BEGIN;
LOCK TABLE public.meter_permissions, public.meter_rate_cards, public.meter_version_sources, public.meter_plan_decisions IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771709
     OR EXISTS (SELECT FROM public.meter_permissions)
     OR EXISTS (SELECT FROM public.meter_rate_cards WHERE version<>1)
     OR EXISTS (SELECT FROM public.meter_version_sources)
     OR EXISTS (SELECT FROM public.meter_plan_decisions) THEN
    RAISE EXCEPTION 'Preserve Meter history and roll back later migrations first';
  END IF;
END $$;
CREATE OR REPLACE FUNCTION public.savoir_meter_catalog_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Catalog snapshots are immutable' USING ERRCODE='23514'; END IF;
  INSERT INTO public.operator_audit_logs(operator_id,action,details) VALUES(session_user,TG_TABLE_NAME||'.'||lower(TG_OP),
    jsonb_build_object('snapshot',CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END,'import',nullif(current_setting('savoir.meter_import',true),'')));
  RETURN NULL;
END $$;
DROP TABLE public.meter_plan_decisions,public.meter_version_sources,public.meter_rate_cards,public.meter_permissions;
DROP FUNCTION public.savoir_meter_decision_audit();
DROP FUNCTION public.savoir_meter_valid_rates(jsonb);
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771709;
COMMIT;
