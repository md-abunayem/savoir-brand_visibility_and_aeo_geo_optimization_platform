CREATE TABLE public.website_content (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  platform text NOT NULL CHECK (platform IN ('instagram', 'linkedin', 'facebook', 'youtube', 'other')),
  title varchar(180) NOT NULL CHECK (length(trim(title)) > 0),
  description varchar(1000) NOT NULL DEFAULT '',
  source_url text NOT NULL,
  image_url text,
  published boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
--> statement-breakpoint
ALTER TABLE public.website_content ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.website_content FORCE ROW LEVEL SECURITY;
GRANT SELECT ON public.website_content TO savoir_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.website_content TO savoir_operator;
CREATE POLICY website_content_public_read ON public.website_content FOR SELECT TO savoir_runtime USING (published = true);
CREATE POLICY website_content_operator_all ON public.website_content FOR ALL TO savoir_operator USING (true) WITH CHECK (true);
