BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$'
 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771718
 OR EXISTS(SELECT FROM public.verification_runs WHERE citation_id IS NOT NULL OR citation_demo_id IS NOT NULL)
 OR EXISTS(SELECT FROM public.citation_verification_demos)
 THEN RAISE EXCEPTION 'Preserve citation verification history'; END IF;
END $$;
DROP TRIGGER citation_verification_provenance ON public.verification_runs;
DROP FUNCTION public.savoir_check_citation_verification();
DROP INDEX public.verification_active_citation;
DROP INDEX public.verification_active_citation_demo;
DROP INDEX public.verification_citation_history;
ALTER TABLE public.verification_runs DROP CONSTRAINT verification_domain_scope,DROP COLUMN citation_id,DROP COLUMN citation_demo_id,DROP COLUMN citation_context;
DROP TABLE public.citation_verification_demos;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771718;
COMMIT;
