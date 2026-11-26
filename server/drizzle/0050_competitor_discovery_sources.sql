ALTER TABLE public.competitor_candidates
  ADD COLUMN IF NOT EXISTS discovery_source varchar(30) NOT NULL DEFAULT 'answers';

ALTER TABLE public.competitor_candidates
  ADD CONSTRAINT competitor_candidates_discovery_source_check
  CHECK (discovery_source IN ('answers', 'cited_domains'));
