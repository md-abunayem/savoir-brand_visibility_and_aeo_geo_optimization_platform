-- Private, global catalog. Tenant subscriptions and both wallets remain independent.
CREATE TABLE public.meter_plan_families (
  slug text PRIMARY KEY,
  segment text NOT NULL,
  CONSTRAINT meter_family_identity CHECK (
    (segment = 'individual_brand' AND slug ~ '^brand-[a-z0-9]+(-[a-z0-9]+)*$') OR
    (segment = 'agency_company' AND slug ~ '^agency-[a-z0-9]+(-[a-z0-9]+)*$')
  )
);
--> statement-breakpoint
-- A version and all its entitlement quantities are one indivisible snapshot.
CREATE TABLE public.meter_plan_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_slug text NOT NULL REFERENCES public.meter_plan_families(slug) ON DELETE RESTRICT,
  version integer NOT NULL CHECK (version > 0),
  previous_version integer,
  tier text NOT NULL,
  price_usd numeric(14,2) NOT NULL CHECK (price_usd >= 0 AND price_usd <> 'NaN'),
  cadence text NOT NULL CHECK (cadence IN ('free_acquisition','one_time','monthly')),
  status text NOT NULL DEFAULT 'draft' CHECK (status = 'draft'),
  public_visibility boolean NOT NULL DEFAULT false CHECK (NOT public_visibility),
  stripe_price_id text CHECK (stripe_price_id IS NULL),
  customer_charge_enabled boolean NOT NULL DEFAULT false CHECK (NOT customer_charge_enabled),
  cycles integer NOT NULL CHECK (cycles >= 0),
  monitoring_credits integer NOT NULL CHECK (monitoring_credits >= 0),
  responses_if_equal_engines integer NOT NULL CHECK (responses_if_equal_engines >= 0),
  crawl_pages integer NOT NULL CHECK (crawl_pages >= 0),
  studio_documents integer NOT NULL CHECK (studio_documents >= 0),
  grader_scans integer NOT NULL CHECK (grader_scans >= 0),
  explicit_reviews integer NOT NULL CHECK (explicit_reviews >= 0),
  brands integer NOT NULL CHECK (brands > 0),
  seats integer NOT NULL CHECK (seats > 0),
  source_sha256 text NOT NULL CHECK (source_sha256 ~ '^[0-9a-f]{64}$'),
  source_row jsonb NOT NULL CHECK (jsonb_typeof(source_row) = 'object'),
  cost_assumptions jsonb NOT NULL CHECK (
    jsonb_typeof(cost_assumptions) = 'object' AND
    cost_assumptions @> '{"classification":"illustrative"}'::jsonb
  ),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT meter_family_version UNIQUE (family_slug, version),
  CONSTRAINT meter_version_sequence CHECK (
    (version = 1 AND previous_version IS NULL) OR
    (version > 1 AND previous_version IS NOT NULL AND previous_version = version - 1)
  ),
  CONSTRAINT meter_version_predecessor FOREIGN KEY (family_slug, previous_version)
    REFERENCES public.meter_plan_versions(family_slug, version) ON DELETE RESTRICT
);
--> statement-breakpoint
REVOKE ALL ON public.meter_plan_families, public.meter_plan_versions FROM PUBLIC, savoir_runtime;
GRANT SELECT, INSERT, DELETE ON public.meter_plan_families, public.meter_plan_versions TO savoir_operator;
ALTER TABLE public.meter_plan_families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meter_plan_families FORCE ROW LEVEL SECURITY;
ALTER TABLE public.meter_plan_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.meter_plan_versions FORCE ROW LEVEL SECURITY;
CREATE POLICY meter_family_operator ON public.meter_plan_families TO savoir_operator USING (true) WITH CHECK (true);
CREATE POLICY meter_version_operator ON public.meter_plan_versions TO savoir_operator USING (true) WITH CHECK (true);
CREATE POLICY meter_family_owner ON public.meter_plan_families TO CURRENT_USER USING (true) WITH CHECK (true);
CREATE POLICY meter_version_owner ON public.meter_plan_versions TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE FUNCTION public.savoir_meter_catalog_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE snapshot jsonb;
BEGIN
  IF TG_OP = 'UPDATE' THEN
    RAISE EXCEPTION 'Catalog snapshots are immutable. Insert a successor version.' USING ERRCODE='23514';
  END IF;
  snapshot := CASE WHEN TG_OP = 'DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  INSERT INTO public.operator_audit_logs(operator_id, action, details)
    VALUES (session_user, TG_TABLE_NAME || '.' || lower(TG_OP),
      jsonb_build_object('snapshot', snapshot, 'import', nullif(current_setting('savoir.meter_import', true), '')));
  RETURN NULL;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.savoir_meter_catalog_change() FROM PUBLIC;
CREATE TRIGGER meter_family_change AFTER INSERT OR UPDATE OR DELETE ON public.meter_plan_families
  FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_catalog_change();
CREATE TRIGGER meter_version_change AFTER INSERT OR UPDATE OR DELETE ON public.meter_plan_versions
  FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_catalog_change();
