BEGIN;
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$'
 OR (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771719
 OR EXISTS(SELECT FROM public.action_remediations) OR EXISTS(SELECT FROM public.action_verification_links)
 OR EXISTS(SELECT FROM public.action_target_revisions) OR EXISTS(SELECT FROM public.action_remediation_proposals)
 OR EXISTS(SELECT FROM public.action_remediation_events) OR EXISTS(SELECT FROM public.action_items WHERE verification_demo OR resolution_method='browser_verified')
 OR EXISTS(SELECT FROM public.verification_runs WHERE fixture_revision_id IS NOT NULL)
 THEN RAISE EXCEPTION 'Preserve action remediation history'; END IF;
END $$;
DROP FUNCTION public.savoir_remediation_usage(uuid);
DROP TRIGGER browser_resolution ON public.action_items;
DROP FUNCTION public.savoir_browser_resolution();
DROP TRIGGER immutable_proposal ON public.action_remediation_proposals;
DROP FUNCTION public.savoir_remediation_proposal_immutable();
DROP TRIGGER action_run_provenance ON public.verification_runs;
DROP TRIGGER action_revision_provenance ON public.action_target_revisions;
DROP TRIGGER action_link_provenance ON public.action_verification_links;
DROP FUNCTION public.savoir_remediation_provenance();
CREATE OR REPLACE FUNCTION public.savoir_check_citation_verification() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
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

ALTER TABLE public.verification_runs DROP CONSTRAINT verification_revision_pair,DROP COLUMN remediation_action_id,DROP COLUMN fixture_revision_id;
DROP TABLE public.action_remediation_events,public.action_remediation_proposals,public.action_remediations,public.action_target_revisions,public.action_verification_links;
DROP FUNCTION public.savoir_remediation_immutable();
DROP POLICY action_demo_isolation ON public.action_items;
DROP INDEX public.action_demo_source;
ALTER TABLE public.action_items DROP CONSTRAINT action_remediation_scope,DROP COLUMN verification_demo,DROP COLUMN resolution_method;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771719;
COMMIT;
