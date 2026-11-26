-- Old rows and writes from earlier binaries have unknown provenance.
CREATE FUNCTION public.savoir_invalidate_memory_embedding_identity() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog AS $$
BEGIN
 IF NEW.embedding_write_id IS NOT DISTINCT FROM OLD.embedding_write_id THEN
   NEW.embedding_space := NULL;
   NEW.embedding_returned_model := NULL;
   NEW.embedding_revision := NULL;
   NEW.embedding_write_id := NULL;
 END IF;
 RETURN NEW;
END $$;
--> statement-breakpoint
ALTER TABLE public.brand_memory
 ADD COLUMN embedding_space text,
 ADD COLUMN embedding_returned_model text,
 ADD COLUMN embedding_revision text,
 ADD COLUMN embedding_write_id uuid,
 ADD CONSTRAINT brand_memory_identity CHECK (
  (embedding_space IS NULL AND embedding_returned_model IS NULL AND embedding_revision IS NULL AND embedding_write_id IS NULL)
  OR (embedding_space IS NOT NULL AND embedding_space = 'google-gemini:text-embedding-004:768:cosine:retrieval-v1' AND embedding_write_id IS NOT NULL
      AND embedding_revision IS NOT NULL AND embedding_revision ~ '^[0-9a-f]{64}$'
      AND (embedding_returned_model IS NULL OR embedding_returned_model='text-embedding-004'))
 );
--> statement-breakpoint
CREATE TRIGGER invalidate_embedding_identity BEFORE UPDATE ON public.brand_memory
FOR EACH ROW EXECUTE FUNCTION public.savoir_invalidate_memory_embedding_identity();
--> statement-breakpoint
ALTER TABLE public.product_memory
 ADD COLUMN embedding_space text,
 ADD COLUMN embedding_returned_model text,
 ADD COLUMN embedding_revision text,
 ADD COLUMN embedding_write_id uuid,
 ADD CONSTRAINT product_memory_identity CHECK (
  (embedding_space IS NULL AND embedding_returned_model IS NULL AND embedding_revision IS NULL AND embedding_write_id IS NULL)
  OR (embedding_space IS NOT NULL AND embedding_space = 'google-gemini:text-embedding-004:768:cosine:retrieval-v1' AND embedding_write_id IS NOT NULL
      AND embedding_revision IS NOT NULL AND embedding_revision ~ '^[0-9a-f]{64}$'
      AND (embedding_returned_model IS NULL OR embedding_returned_model='text-embedding-004'))
 );
--> statement-breakpoint
CREATE TRIGGER invalidate_embedding_identity BEFORE UPDATE ON public.product_memory
FOR EACH ROW EXECUTE FUNCTION public.savoir_invalidate_memory_embedding_identity();
