BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$'
 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771717
 OR EXISTS(SELECT FROM public.verification_runs WHERE technical_audit_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.technical_audits WHERE verification_demo)
 THEN RAISE EXCEPTION 'Preserve technical verification history'; END IF;
END $$;
DROP POLICY technical_demo_isolation ON public.technical_audits;
DROP POLICY technical_demo_finding_isolation ON public.technical_audit_issues;
DROP TRIGGER verification_provenance ON public.verification_runs;
DROP FUNCTION public.savoir_check_technical_verification();
DROP INDEX public.verification_finding_history;
DROP INDEX public.verification_one_active_finding;
ALTER TABLE public.verification_runs DROP COLUMN technical_audit_id;
ALTER TABLE public.technical_audit_issues DROP COLUMN verification_fixture;
ALTER TABLE public.technical_audits DROP COLUMN verification_demo;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771717;
COMMIT;
