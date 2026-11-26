-- Run as the migration owner. External dependency checks and audit writes are transactional.
BEGIN;
LOCK TABLE public.meter_plan_families, public.meter_plan_versions IN ACCESS EXCLUSIVE MODE;
DO $$
BEGIN
  IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771708 THEN
    RAISE EXCEPTION 'Roll back later migrations first';
  END IF;
  IF EXISTS (SELECT FROM public.meter_plan_versions v WHERE version <> 1 OR
      source_sha256 <> 'aae5219e59e37efc2af4f382e1c0dfa2fbba4171363a112de9bb408a0dd95af8'
      OR NOT EXISTS (SELECT FROM public.operator_audit_logs a
        WHERE a.action = 'meter_plan_versions.insert'
          AND a.details->>'import' = 'v4-development-seed'
          AND a.details->'snapshot' = to_jsonb(v)))
    OR EXISTS (SELECT FROM public.meter_plan_families f WHERE NOT EXISTS
        (SELECT FROM public.meter_plan_versions v WHERE v.family_slug = f.slug)) THEN
    RAISE EXCEPTION 'Catalog contains independent drafts or history. Preserve it.';
  END IF;
END $$;
DELETE FROM public.meter_plan_versions;
DELETE FROM public.meter_plan_families;
DROP TABLE public.meter_plan_versions;
DROP TABLE public.meter_plan_families;
DROP FUNCTION public.savoir_meter_catalog_change();
DELETE FROM drizzle.__drizzle_migrations WHERE created_at = 1794807771708;
COMMIT;
