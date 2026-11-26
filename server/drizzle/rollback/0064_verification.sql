-- Disposable migration-test databases only. Never discard an attempt or its accounting history.
BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$'
 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771716
 OR EXISTS(SELECT FROM public.verification_runs)
 THEN RAISE EXCEPTION 'Preserve verification history'; END IF;
END $$;
DROP TABLE public.verification_runs;
DROP FUNCTION public.savoir_verification_meter();
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771716;
-- The NOLOGIN worker role is cluster-wide and may serve another database.
COMMIT;
