ALTER TABLE public.competitors
  ADD COLUMN status varchar(20) NOT NULL DEFAULT 'active',
  ADD COLUMN source varchar(20) NOT NULL DEFAULT 'manual',
  ADD COLUMN group_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN archived_at timestamptz;
--> statement-breakpoint
UPDATE public.competitors
SET source = CASE
  WHEN discovered_via = 'onboarding' THEN 'onboarding'
  WHEN discovered_via IN ('discovery', 'auto-discovery', 'discovered') THEN 'discovered'
  ELSE 'manual'
END;
--> statement-breakpoint
ALTER TABLE public.competitors
  ADD CONSTRAINT competitors_status_check CHECK (status IN ('active', 'paused', 'archived')),
  ADD CONSTRAINT competitors_source_check CHECK (source IN ('manual', 'onboarding', 'discovered'));
--> statement-breakpoint

ALTER TABLE public.competitor_candidates
  ADD COLUMN class varchar(50) NOT NULL DEFAULT 'competitor',
  ADD COLUMN co_mention_rate numeric(5, 4) NOT NULL DEFAULT 0,
  ADD COLUMN engine_share jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN confidence numeric(5, 4) NOT NULL DEFAULT 0,
  ADD COLUMN evidence_answer_ids jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN reject_cooldown_until timestamptz;
--> statement-breakpoint
UPDATE public.competitor_candidates
SET class = entity_type,
    co_mention_rate = CASE
      WHEN mention_count > 0 THEN co_occurrence_count::numeric / mention_count
      ELSE 0
    END,
    evidence_answer_ids = sample_answer_ids,
    reject_cooldown_until = CASE
      WHEN rejected_at IS NOT NULL THEN rejected_at + interval '90 days'
      ELSE NULL
    END;
--> statement-breakpoint
ALTER TABLE public.competitor_candidates
  DROP CONSTRAINT IF EXISTS competitor_candidates_status_check;
--> statement-breakpoint
ALTER TABLE public.competitor_candidates
  ADD CONSTRAINT competitor_candidates_status_check
  CHECK (status IN ('suggested', 'needs_review', 'accepted', 'rejected', 'snoozed'));
--> statement-breakpoint

ALTER TABLE public.answers
  ADD COLUMN features jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN fan_out_queries jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN run_status_reason text;
--> statement-breakpoint
UPDATE public.answers a
SET fan_out_queries = a.search_queries,
    run_status_reason = CASE
      WHEN a.refusal_flag THEN 'provider_refused'
      WHEN mr.error_code IS NOT NULL THEN mr.error_code
      ELSE NULL
    END
FROM public.monitoring_runs mr
WHERE mr.id = a.run_id;
--> statement-breakpoint

ALTER TABLE public.citations
  ADD COLUMN source_type_label varchar(20) NOT NULL DEFAULT 'estimated';
--> statement-breakpoint
UPDATE public.citations
SET source_type = CASE source_type
  WHEN 'brand' THEN 'brand_owned'
  WHEN 'news_media' THEN 'editorial'
  WHEN 'review_comparison' THEN 'ugc'
  WHEN 'forum_ugc' THEN 'ugc'
  WHEN 'social' THEN 'ugc'
  WHEN 'encyclopedia' THEN 'editorial'
  WHEN 'government_education' THEN 'editorial'
  WHEN 'marketplace' THEN 'other'
  WHEN 'documentation_blog' THEN 'docs'
  ELSE source_type
END
WHERE source_type IN (
  'brand',
  'news_media',
  'review_comparison',
  'forum_ugc',
  'social',
  'encyclopedia',
  'government_education',
  'marketplace',
  'documentation_blog'
);
--> statement-breakpoint
ALTER TABLE public.citations
  ADD CONSTRAINT citations_source_type_check
  CHECK (source_type IN ('editorial', 'ugc', 'competitor', 'brand_owned', 'docs', 'other'));
--> statement-breakpoint

ALTER TABLE public.saved_views
  ADD COLUMN shared boolean NOT NULL DEFAULT false;
--> statement-breakpoint

ALTER TABLE public.alert_rules
  ADD CONSTRAINT alert_rules_type_check
  CHECK (rule_type IN (
    'visibility_drop',
    'competitor_overtake',
    'lost_citation',
    'crawl_blockage',
    'new_entrant',
    'overtake'
  ));
--> statement-breakpoint

CREATE TABLE public.competitor_metric_rebuilds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  competitor_id uuid REFERENCES public.competitors(id) ON DELETE SET NULL,
  requested_by uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status varchar(20) NOT NULL DEFAULT 'queued',
  answers_total integer NOT NULL DEFAULT 0,
  answers_processed integer NOT NULL DEFAULT 0,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  completed_at timestamptz,
  CONSTRAINT competitor_metric_rebuilds_status_check
    CHECK (status IN ('queued', 'running', 'completed', 'failed')),
  CONSTRAINT competitor_metric_rebuilds_progress_check
    CHECK (answers_processed >= 0 AND answers_total >= 0 AND answers_processed <= answers_total)
);
--> statement-breakpoint
CREATE INDEX competitor_metric_rebuilds_project_created_idx
  ON public.competitor_metric_rebuilds (project_id, created_at DESC);
--> statement-breakpoint
ALTER TABLE public.competitor_metric_rebuilds ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.competitor_metric_rebuilds FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY competitor_metric_rebuilds_policy ON public.competitor_metric_rebuilds
  TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'savoir_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.competitor_metric_rebuilds TO savoir_runtime;
  END IF;
END $$;
