CREATE TABLE public.citation_verification_demos(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 project_id uuid NOT NULL REFERENCES public.projects(id),scenario text NOT NULL CHECK(scenario IN ('supporting','broken','unrelated','numerical','partial','redirect','restricted')),
 claim_id uuid NOT NULL DEFAULT gen_random_uuid(),original_claim text NOT NULL,corrected_claim text NOT NULL,claim_context text NOT NULL,
 source_identity text NOT NULL,created_at timestamptz NOT NULL DEFAULT now(),UNIQUE(tenant_id,project_id,scenario)
);
ALTER TABLE public.citation_verification_demos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citation_verification_demos FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.citation_verification_demos TO savoir_runtime;
CREATE POLICY citation_demo_owner ON public.citation_verification_demos TO savoir_runtime
 USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND current_setting('app.citation_demo',true)='true');
CREATE POLICY citation_demo_admin ON public.citation_verification_demos TO CURRENT_USER USING(true) WITH CHECK(true);
--> statement-breakpoint
ALTER TABLE public.verification_runs
 ADD COLUMN citation_id uuid REFERENCES public.citations(id),
 ADD COLUMN citation_demo_id uuid REFERENCES public.citation_verification_demos(id),
 ADD COLUMN citation_context jsonb CHECK(citation_context IS NULL OR jsonb_typeof(citation_context)='object'),
 ADD CONSTRAINT verification_domain_scope CHECK(
 num_nonnulls(citation_id,citation_demo_id)<=1 AND
 (num_nonnulls(citation_id,citation_demo_id)=0 OR (technical_audit_id IS NULL AND issue_id IS NULL AND citation_context IS NOT NULL))
 );
CREATE UNIQUE INDEX verification_active_citation ON public.verification_runs(tenant_id,project_id,citation_id) WHERE citation_id IS NOT NULL AND status IN ('queued','running');
CREATE UNIQUE INDEX verification_active_citation_demo ON public.verification_runs(tenant_id,project_id,citation_demo_id) WHERE citation_demo_id IS NOT NULL AND status IN ('queued','running');
CREATE INDEX verification_citation_history ON public.verification_runs(tenant_id,project_id,citation_id,citation_demo_id,created_at DESC);
CREATE FUNCTION public.savoir_check_citation_verification() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' THEN
  IF num_nonnulls(OLD.citation_id,OLD.citation_demo_id)>0 AND
   (NEW.tenant_id,NEW.project_id,NEW.target,NEW.objective_version,NEW.objective_text,NEW.expected,NEW.previous_id) IS DISTINCT FROM (OLD.tenant_id,OLD.project_id,OLD.target,OLD.objective_version,OLD.objective_text,OLD.expected,OLD.previous_id)
  THEN RAISE EXCEPTION 'Immutable citation scope' USING ERRCODE='23514'; END IF;
  IF (NEW.citation_id,NEW.citation_demo_id,NEW.citation_context) IS DISTINCT FROM (OLD.citation_id,OLD.citation_demo_id,OLD.citation_context)
  THEN RAISE EXCEPTION 'Immutable citation provenance' USING ERRCODE='23514'; END IF;
  RETURN NEW;
 END IF;
 IF NEW.citation_id IS NOT NULL AND ((NEW.citation_context->>'claim') IS NOT NULL OR (NEW.citation_context->>'claimId') IS NOT NULL)
 THEN RAISE EXCEPTION 'No explicit claim-source association' USING ERRCODE='23514'; END IF;
 IF NEW.citation_id IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.citations c JOIN public.answers a ON a.id=c.answer_id JOIN public.monitoring_runs r ON r.id=a.run_id AND r.tenant_id=c.tenant_id AND r.project_id=c.project_id
  WHERE c.id=NEW.citation_id AND c.tenant_id=NEW.tenant_id AND c.project_id=NEW.project_id AND a.tenant_id=NEW.tenant_id AND a.project_id=NEW.project_id
 ) THEN RAISE EXCEPTION 'Invalid citation provenance' USING ERRCODE='23514'; END IF;
 IF NEW.citation_demo_id IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.citation_verification_demos d WHERE d.id=NEW.citation_demo_id AND d.tenant_id=NEW.tenant_id AND d.project_id=NEW.project_id
  AND d.claim_id::text=NEW.citation_context->>'claimId'
  AND d.claim_context=NEW.citation_context->>'claimContext' AND d.source_identity=NEW.citation_context->>'sourceIdentity'
  AND NEW.citation_context->>'claim'=CASE NEW.citation_context->>'claimVersion' WHEN 'corrected' THEN d.corrected_claim WHEN 'original' THEN d.original_claim ELSE NULL END
  AND NEW.target='savoir:fixture/citation-'||d.scenario||CASE WHEN NEW.citation_context->>'claimVersion'='corrected' THEN '-corrected' ELSE '' END||'-v1'
  AND NEW.objective_version='citation-source-v1'
 ) THEN RAISE EXCEPTION 'Invalid synthetic citation provenance' USING ERRCODE='23514'; END IF;
 IF num_nonnulls(NEW.citation_id,NEW.citation_demo_id)>0 AND NEW.previous_id IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.verification_runs p WHERE p.id=NEW.previous_id AND p.tenant_id=NEW.tenant_id AND p.project_id=NEW.project_id
   AND p.citation_id IS NOT DISTINCT FROM NEW.citation_id AND p.citation_demo_id IS NOT DISTINCT FROM NEW.citation_demo_id
   AND p.objective_version=NEW.objective_version AND p.completed_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Invalid citation predecessor' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER citation_verification_provenance BEFORE INSERT OR UPDATE ON public.verification_runs
 FOR EACH ROW EXECUTE FUNCTION public.savoir_check_citation_verification();
