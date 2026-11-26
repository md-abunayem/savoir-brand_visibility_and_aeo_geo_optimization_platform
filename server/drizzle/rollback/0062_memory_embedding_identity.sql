BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$' OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771714 THEN RAISE EXCEPTION 'Disposable database at migration 0062 required'; END IF;
 IF EXISTS(SELECT FROM public.brand_memory WHERE embedding_space IS NOT NULL) OR EXISTS(SELECT FROM public.product_memory WHERE embedding_space IS NOT NULL) THEN RAISE EXCEPTION 'Preserve embedding provenance'; END IF;
END $$;
DROP TRIGGER invalidate_embedding_identity ON public.brand_memory;
ALTER TABLE public.brand_memory DROP COLUMN embedding_space, DROP COLUMN embedding_returned_model, DROP COLUMN embedding_revision, DROP COLUMN embedding_write_id;
DROP TRIGGER invalidate_embedding_identity ON public.product_memory;
ALTER TABLE public.product_memory DROP COLUMN embedding_space, DROP COLUMN embedding_returned_model, DROP COLUMN embedding_revision, DROP COLUMN embedding_write_id;
DROP FUNCTION public.savoir_invalidate_memory_embedding_identity();
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771714;
COMMIT;
