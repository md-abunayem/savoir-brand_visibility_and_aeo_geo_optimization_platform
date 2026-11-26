CREATE TABLE public.project_analytics_revisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  revision bigint NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX project_analytics_revisions_project_key_idx
  ON public.project_analytics_revisions (tenant_id, project_id);
--> statement-breakpoint
CREATE TABLE public.project_analytics_snapshots (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id uuid NOT NULL REFERENCES public.tenants(id) ON DELETE CASCADE,
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  source_analysis_id uuid REFERENCES public.monitoring_runs(id) ON DELETE SET NULL,
  summary_type varchar(40) NOT NULL,
  query_hash varchar(64) NOT NULL,
  metric_version varchar(50) NOT NULL,
  status varchar(20) NOT NULL DEFAULT 'complete',
  source_revision bigint NOT NULL,
  summary_values jsonb NOT NULL,
  calculated_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
--> statement-breakpoint
CREATE UNIQUE INDEX project_analytics_snapshots_key_idx
  ON public.project_analytics_snapshots
  (tenant_id, project_id, summary_type, query_hash, metric_version);
--> statement-breakpoint
CREATE INDEX project_analytics_snapshots_project_updated_idx
  ON public.project_analytics_snapshots (project_id, updated_at);
--> statement-breakpoint
ALTER TABLE public.project_analytics_snapshots ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.project_analytics_snapshots FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.project_analytics_revisions ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE public.project_analytics_revisions FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY project_analytics_snapshots_member ON public.project_analytics_snapshots
  TO savoir_runtime
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = project_analytics_snapshots.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = project_analytics_snapshots.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
CREATE POLICY project_analytics_revisions_member ON public.project_analytics_revisions
  TO PUBLIC
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = project_analytics_revisions.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  )
  WITH CHECK (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = project_analytics_revisions.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'savoir_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON public.project_analytics_snapshots TO savoir_runtime;
    GRANT SELECT ON public.project_analytics_revisions TO savoir_runtime;
  END IF;
END
$$;
--> statement-breakpoint
CREATE FUNCTION public.savoir_bump_project_analytics_revision()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE
  v_tenant uuid;
  v_project uuid;
  v_owner uuid;
  v_previous_tenant text;
  v_previous_user text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_tenant := OLD.tenant_id;
    v_project := OLD.id;
    IF TG_TABLE_NAME <> 'projects' THEN
      v_project := OLD.project_id;
    END IF;
  ELSE
    v_tenant := NEW.tenant_id;
    v_project := NEW.id;
    IF TG_TABLE_NAME <> 'projects' THEN
      v_project := NEW.project_id;
    END IF;
  END IF;

  SELECT m.user_id INTO v_owner
  FROM public.memberships m
  WHERE m.tenant_id = v_tenant AND m.role = 'owner'
  ORDER BY m.user_id
  LIMIT 1;
  IF v_owner IS NULL THEN
    RAISE EXCEPTION 'PROJECT_OWNER_MISSING';
  END IF;
  v_previous_tenant := current_setting('app.tenant_id', true);
  v_previous_user := current_setting('app.user_id', true);
  PERFORM set_config('app.tenant_id', v_tenant::text, true);
  PERFORM set_config('app.user_id', v_owner::text, true);

  INSERT INTO public.project_analytics_revisions (tenant_id, project_id, revision, updated_at)
  VALUES (v_tenant, v_project, 1, clock_timestamp())
  ON CONFLICT (tenant_id, project_id)
  DO UPDATE SET
    revision = project_analytics_revisions.revision + 1,
    updated_at = clock_timestamp();
  PERFORM set_config('app.tenant_id', coalesce(v_previous_tenant, ''), true);
  PERFORM set_config('app.user_id', coalesce(v_previous_user, ''), true);

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.savoir_bump_project_analytics_revision() FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.savoir_bump_project_analytics_revision() TO savoir_runtime;
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_projects
  AFTER UPDATE OF brand_name, domain, description, aliases, default_markets
  ON public.projects
  FOR EACH ROW
  WHEN (
    OLD.brand_name IS DISTINCT FROM NEW.brand_name
    OR OLD.domain IS DISTINCT FROM NEW.domain
    OR OLD.description IS DISTINCT FROM NEW.description
    OR OLD.aliases IS DISTINCT FROM NEW.aliases
    OR OLD.default_markets IS DISTINCT FROM NEW.default_markets
  )
  EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_prompts
  AFTER INSERT OR UPDATE OR DELETE ON public.monitoring_prompts
  FOR EACH ROW EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_competitors
  AFTER INSERT OR UPDATE OR DELETE ON public.competitors
  FOR EACH ROW EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_runs
  AFTER UPDATE OF status, completed_at, request ON public.monitoring_runs
  FOR EACH ROW
  WHEN (
    (OLD.status IS DISTINCT FROM NEW.status
      OR OLD.completed_at IS DISTINCT FROM NEW.completed_at
      OR OLD.request IS DISTINCT FROM NEW.request)
    AND (OLD.status IN ('succeeded', 'refused', 'failed', 'uncertain')
      OR NEW.status IN ('succeeded', 'refused', 'failed', 'uncertain'))
  )
  EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_runs_delete
  AFTER DELETE ON public.monitoring_runs
  FOR EACH ROW EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE TRIGGER project_analytics_revision_answers
  AFTER INSERT OR UPDATE OR DELETE ON public.answers
  FOR EACH ROW EXECUTE FUNCTION public.savoir_bump_project_analytics_revision();
--> statement-breakpoint
CREATE FUNCTION public.savoir_analytics_snapshot_context(p_run uuid)
RETURNS TABLE (tenant_id uuid, project_id uuid, user_id uuid)
LANGUAGE sql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
  SELECT r.tenant_id, r.project_id, owner_membership.user_id
  FROM public.monitoring_runs r
  JOIN LATERAL (
    SELECT m.user_id
    FROM public.memberships m
    WHERE m.tenant_id = r.tenant_id AND m.role = 'owner'
    ORDER BY m.user_id
    LIMIT 1
  ) owner_membership ON true
  WHERE r.id = p_run
    AND r.status IN ('succeeded', 'refused', 'failed', 'uncertain')
    AND NOT EXISTS (
      SELECT 1 FROM public.monitoring_runs pending
      WHERE pending.project_id = r.project_id
        AND pending.tenant_id = r.tenant_id
        AND pending.batch_key IS NOT DISTINCT FROM r.batch_key
        AND pending.status IN ('queued', 'processing')
    )
    AND NOT EXISTS (
      SELECT 1 FROM public.monitoring_runs unparsed
      WHERE unparsed.project_id = r.project_id
        AND unparsed.tenant_id = r.tenant_id
      AND unparsed.batch_key IS NOT DISTINCT FROM r.batch_key
        AND unparsed.status IN ('succeeded', 'refused')
        AND NOT EXISTS (
          SELECT 1 FROM public.answers a WHERE a.run_id = unparsed.id
        )
    )
$$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.savoir_analytics_snapshot_context(uuid) FROM PUBLIC;
--> statement-breakpoint
GRANT EXECUTE ON FUNCTION public.savoir_analytics_snapshot_context(uuid) TO savoir_runtime;
