ALTER TABLE public.action_items ADD COLUMN verification_demo boolean NOT NULL DEFAULT false,
 ADD COLUMN resolution_method text NOT NULL DEFAULT 'manual' CHECK(resolution_method IN ('manual','browser_verified')),
 ADD CONSTRAINT action_remediation_scope UNIQUE(tenant_id,project_id,id);
CREATE POLICY action_demo_isolation ON public.action_items AS RESTRICTIVE TO savoir_runtime
 USING(NOT verification_demo OR current_setting('app.remediation_demo',true)='true')
 WITH CHECK(NOT verification_demo OR current_setting('app.remediation_demo',true)='true');
CREATE UNIQUE INDEX action_demo_source ON public.action_items(tenant_id,project_id,source_module,source_id) WHERE verification_demo;
CREATE TABLE public.action_verification_links(
 tenant_id uuid NOT NULL,project_id uuid NOT NULL,action_id uuid NOT NULL,attempt_id uuid PRIMARY KEY REFERENCES public.verification_runs(id),
 source_kind text NOT NULL CHECK(source_kind IN ('technical','citation','citation_demo')),
 finding_id uuid REFERENCES public.technical_audit_issues(id),audit_id uuid REFERENCES public.technical_audits(id),
 citation_id uuid REFERENCES public.citations(id),citation_demo_id uuid REFERENCES public.citation_verification_demos(id),
 actor_id uuid NOT NULL REFERENCES public.users(id),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,project_id,action_id) REFERENCES public.action_items(tenant_id,project_id,id),
 CHECK((source_kind='technical' AND finding_id IS NOT NULL AND audit_id IS NOT NULL AND citation_id IS NULL AND citation_demo_id IS NULL) OR
 (source_kind='citation' AND citation_id IS NOT NULL AND finding_id IS NULL AND audit_id IS NULL AND citation_demo_id IS NULL) OR
 (source_kind='citation_demo' AND citation_demo_id IS NOT NULL AND finding_id IS NULL AND audit_id IS NULL AND citation_id IS NULL))
);
CREATE TABLE public.action_target_revisions(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,project_id uuid NOT NULL,action_id uuid NOT NULL,
 parent_id uuid REFERENCES public.action_target_revisions(id),body jsonb NOT NULL,content_hash text NOT NULL CHECK(content_hash ~ '^[a-f0-9]{64}$'),
 actor_id uuid NOT NULL REFERENCES public.users(id),created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,project_id,action_id) REFERENCES public.action_items(tenant_id,project_id,id),
 UNIQUE(tenant_id,project_id,action_id,id),
 CHECK(content_hash=encode(sha256(convert_to((body->>'scenario')||E'\n'||(body->>'repaired')||E'\n'||coalesce(body->>'claim',''),'UTF8')),'hex'))
);
CREATE TABLE public.action_remediations(
 action_id uuid PRIMARY KEY,tenant_id uuid NOT NULL,project_id uuid NOT NULL,
 initial_attempt_id uuid NOT NULL REFERENCES public.verification_runs(id),current_attempt_id uuid NOT NULL REFERENCES public.verification_runs(id),
 baseline_revision_id uuid REFERENCES public.action_target_revisions(id),current_revision_id uuid REFERENCES public.action_target_revisions(id),
 state text NOT NULL CHECK(state IN ('awaiting_proposal','proposal_generating','awaiting_approval','approved','correction_applied','awaiting_reverification_approval','reverification_queued','reverification_running','verified_resolution','correction_unsuccessful','inconclusive','provider_error','rejected','cancelled','rolled_back','manual_review')),
 iterations integer NOT NULL DEFAULT 0,iteration_limit integer NOT NULL DEFAULT 2 CHECK(iteration_limit BETWEEN 1 AND 3),
 dispatch_key uuid,dispatch_revision_id uuid REFERENCES public.action_target_revisions(id),
 FOREIGN KEY(tenant_id,project_id,action_id) REFERENCES public.action_items(tenant_id,project_id,id)
);
CREATE TABLE public.action_remediation_proposals(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,project_id uuid NOT NULL,action_id uuid NOT NULL,
 request_key uuid NOT NULL,attempt_id uuid NOT NULL REFERENCES public.verification_runs(id),revision_id uuid NOT NULL REFERENCES public.action_target_revisions(id),
 status text NOT NULL CHECK(status IN ('generating','awaiting_approval','approved','rejected','applied','error','cancelled')),
 mode text NOT NULL CHECK(mode IN ('llm','simulated')),decision jsonb,input_hash text NOT NULL CHECK(input_hash ~ '^[a-f0-9]{64}$'),input_refs jsonb NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.users(id),approved_by uuid REFERENCES public.users(id),decided_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(tenant_id,project_id,action_id) REFERENCES public.action_items(tenant_id,project_id,id),
 UNIQUE(tenant_id,project_id,request_key)
);
CREATE UNIQUE INDEX action_one_pending_proposal ON public.action_remediation_proposals(action_id) WHERE status IN ('generating','awaiting_approval','approved');
CREATE TABLE public.action_remediation_events(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),tenant_id uuid NOT NULL,project_id uuid NOT NULL,action_id uuid NOT NULL,
 actor_id uuid NOT NULL REFERENCES public.users(id),event text NOT NULL,proposal_id uuid REFERENCES public.action_remediation_proposals(id),
 revision_id uuid REFERENCES public.action_target_revisions(id),attempt_id uuid REFERENCES public.verification_runs(id),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 FOREIGN KEY(tenant_id,project_id,action_id) REFERENCES public.action_items(tenant_id,project_id,id)
);
ALTER TABLE public.verification_runs ADD COLUMN remediation_action_id uuid REFERENCES public.action_items(id),
 ADD COLUMN fixture_revision_id uuid REFERENCES public.action_target_revisions(id),
 ADD CONSTRAINT verification_revision_pair CHECK((remediation_action_id IS NULL)=(fixture_revision_id IS NULL));
--> statement-breakpoint
CREATE FUNCTION public.savoir_remediation_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 RAISE EXCEPTION 'Immutable remediation history' USING ERRCODE='23514'; END $$;
CREATE TRIGGER immutable_target_revision BEFORE UPDATE OR DELETE ON public.action_target_revisions FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_immutable();
CREATE TRIGGER immutable_remediation_event BEFORE UPDATE OR DELETE ON public.action_remediation_events FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_immutable();
CREATE TRIGGER immutable_action_verification_link BEFORE UPDATE OR DELETE ON public.action_verification_links FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_immutable();
CREATE FUNCTION public.savoir_remediation_provenance() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_TABLE_NAME='action_verification_links' THEN
 IF NOT EXISTS(SELECT FROM verification_runs v JOIN action_items a ON a.id=NEW.action_id
 WHERE v.id=NEW.attempt_id AND v.tenant_id=NEW.tenant_id AND v.project_id=NEW.project_id AND a.tenant_id=NEW.tenant_id AND a.project_id=NEW.project_id
 AND v.issue_id IS NOT DISTINCT FROM NEW.finding_id AND v.technical_audit_id IS NOT DISTINCT FROM NEW.audit_id
 AND v.citation_id IS NOT DISTINCT FROM NEW.citation_id AND v.citation_demo_id IS NOT DISTINCT FROM NEW.citation_demo_id
 AND (a.source_id=coalesce(NEW.finding_id,NEW.citation_id,NEW.citation_demo_id)::text OR (NEW.source_kind='citation' AND a.source_module='M6' AND a.source_id IS NULL AND EXISTS(SELECT FROM citations c WHERE c.id=NEW.citation_id AND c.tenant_id=NEW.tenant_id AND c.project_id=NEW.project_id AND a.dedup_key='M6:broken_citation:'||c.url))))
 THEN RAISE EXCEPTION 'Invalid action verification provenance' USING ERRCODE='23514'; END IF;
 ELSIF TG_TABLE_NAME='action_target_revisions' THEN
 IF NOT EXISTS(SELECT FROM action_items a WHERE a.id=NEW.action_id AND a.tenant_id=NEW.tenant_id AND a.project_id=NEW.project_id AND a.verification_demo)
 OR (NEW.parent_id IS NOT NULL AND NOT EXISTS(SELECT FROM action_target_revisions r WHERE r.id=NEW.parent_id AND r.action_id=NEW.action_id AND r.tenant_id=NEW.tenant_id AND r.project_id=NEW.project_id))
 THEN RAISE EXCEPTION 'Invalid synthetic revision' USING ERRCODE='23514'; END IF;
 ELSIF TG_TABLE_NAME='verification_runs' THEN
 IF TG_OP='UPDATE' THEN
 IF (NEW.fixture_revision_id,NEW.remediation_action_id) IS DISTINCT FROM (OLD.fixture_revision_id,OLD.remediation_action_id)
 OR (OLD.fixture_revision_id IS NOT NULL AND (NEW.target,NEW.objective_version,NEW.objective_text,NEW.expected,NEW.previous_id,NEW.tenant_id,NEW.project_id) IS DISTINCT FROM (OLD.target,OLD.objective_version,OLD.objective_text,OLD.expected,OLD.previous_id,OLD.tenant_id,OLD.project_id))
 THEN RAISE EXCEPTION 'Immutable tested revision' USING ERRCODE='23514'; END IF;
 RETURN NEW;
 END IF;
 IF NEW.fixture_revision_id IS NOT NULL AND NOT EXISTS(
 SELECT FROM action_target_revisions r JOIN action_remediations m ON m.action_id=r.action_id
 JOIN action_items a ON a.id=m.action_id JOIN verification_runs p ON p.id=NEW.previous_id
 WHERE r.id=NEW.fixture_revision_id AND r.action_id=NEW.remediation_action_id AND r.tenant_id=NEW.tenant_id AND r.project_id=NEW.project_id
 AND a.verification_demo AND m.current_revision_id=r.id AND m.dispatch_revision_id=r.id AND m.dispatch_key=NEW.request_key
 AND m.current_attempt_id=p.id AND p.completed_at IS NOT NULL AND p.target=NEW.target AND p.objective_version=NEW.objective_version
 AND p.objective_text=NEW.objective_text AND p.expected=NEW.expected
 AND p.issue_id IS NOT DISTINCT FROM NEW.issue_id AND p.technical_audit_id IS NOT DISTINCT FROM NEW.technical_audit_id
 AND p.citation_id IS NOT DISTINCT FROM NEW.citation_id AND p.citation_demo_id IS NOT DISTINCT FROM NEW.citation_demo_id
 AND m.state='awaiting_reverification_approval' AND EXISTS(SELECT FROM action_remediation_proposals q WHERE q.action_id=a.id AND q.status='applied' AND q.approved_by IS NOT NULL AND q.revision_id=r.parent_id AND q.attempt_id=p.id)
 ) THEN RAISE EXCEPTION 'Invalid approved re-verification' USING ERRCODE='23514'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER action_link_provenance BEFORE INSERT ON public.action_verification_links FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_provenance();
CREATE TRIGGER action_revision_provenance BEFORE INSERT ON public.action_target_revisions FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_provenance();
CREATE TRIGGER action_run_provenance BEFORE INSERT OR UPDATE ON public.verification_runs FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_provenance();


ALTER TABLE public.action_verification_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_verification_links FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.action_verification_links TO savoir_runtime;
CREATE POLICY remediation_owner ON public.action_verification_links TO savoir_runtime USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND EXISTS(SELECT FROM public.action_items a WHERE a.id=action_id AND a.tenant_id=action_verification_links.tenant_id AND a.project_id=action_verification_links.project_id));
CREATE POLICY remediation_admin ON public.action_verification_links TO CURRENT_USER USING(true) WITH CHECK(true);

ALTER TABLE public.action_target_revisions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_target_revisions FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.action_target_revisions TO savoir_runtime;
CREATE POLICY remediation_owner ON public.action_target_revisions TO savoir_runtime USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND EXISTS(SELECT FROM public.action_items a WHERE a.id=action_id AND a.tenant_id=action_target_revisions.tenant_id AND a.project_id=action_target_revisions.project_id));
CREATE POLICY remediation_admin ON public.action_target_revisions TO CURRENT_USER USING(true) WITH CHECK(true);

ALTER TABLE public.action_remediations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_remediations FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.action_remediations TO savoir_runtime;
CREATE POLICY remediation_owner ON public.action_remediations TO savoir_runtime USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND EXISTS(SELECT FROM public.action_items a WHERE a.id=action_id AND a.tenant_id=action_remediations.tenant_id AND a.project_id=action_remediations.project_id));
CREATE POLICY remediation_admin ON public.action_remediations TO CURRENT_USER USING(true) WITH CHECK(true);

ALTER TABLE public.action_remediation_proposals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_remediation_proposals FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.action_remediation_proposals TO savoir_runtime;
CREATE POLICY remediation_owner ON public.action_remediation_proposals TO savoir_runtime USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND EXISTS(SELECT FROM public.action_items a WHERE a.id=action_id AND a.tenant_id=action_remediation_proposals.tenant_id AND a.project_id=action_remediation_proposals.project_id));
CREATE POLICY remediation_admin ON public.action_remediation_proposals TO CURRENT_USER USING(true) WITH CHECK(true);

ALTER TABLE public.action_remediation_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.action_remediation_events FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT ON public.action_remediation_events TO savoir_runtime;
CREATE POLICY remediation_owner ON public.action_remediation_events TO savoir_runtime USING(tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid AND EXISTS(SELECT FROM public.action_items a WHERE a.id=action_id AND a.tenant_id=action_remediation_events.tenant_id AND a.project_id=action_remediation_events.project_id));
CREATE POLICY remediation_admin ON public.action_remediation_events TO CURRENT_USER USING(true) WITH CHECK(true);
GRANT SELECT ON public.action_target_revisions TO savoir_verification_worker;
CREATE POLICY revision_dispatch ON public.action_target_revisions TO savoir_verification_worker USING(true);

--> statement-breakpoint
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
  AND NEW.citation_context->>'claim'=CASE WHEN NEW.fixture_revision_id IS NOT NULL THEN (SELECT body->>'claim' FROM public.action_target_revisions WHERE id=NEW.fixture_revision_id) ELSE CASE NEW.citation_context->>'claimVersion' WHEN 'corrected' THEN d.corrected_claim WHEN 'original' THEN d.original_claim ELSE NULL END END
  AND NEW.target='savoir:fixture/citation-'||d.scenario||CASE WHEN NEW.fixture_revision_id IS NULL AND NEW.citation_context->>'claimVersion'='corrected' THEN '-corrected' ELSE '' END||'-v1'
  AND NEW.objective_version='citation-source-v1'
 ) THEN RAISE EXCEPTION 'Invalid synthetic citation provenance' USING ERRCODE='23514'; END IF;
 IF num_nonnulls(NEW.citation_id,NEW.citation_demo_id)>0 AND NEW.previous_id IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.verification_runs p WHERE p.id=NEW.previous_id AND p.tenant_id=NEW.tenant_id AND p.project_id=NEW.project_id
   AND p.citation_id IS NOT DISTINCT FROM NEW.citation_id AND p.citation_demo_id IS NOT DISTINCT FROM NEW.citation_demo_id
   AND p.objective_version=NEW.objective_version AND p.completed_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Invalid citation predecessor' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;

--> statement-breakpoint
ALTER TABLE public.action_verification_links ADD CONSTRAINT action_attempt_pair UNIQUE(action_id,attempt_id);
ALTER TABLE public.action_remediations
 ADD FOREIGN KEY(action_id,initial_attempt_id) REFERENCES public.action_verification_links(action_id,attempt_id),
 ADD FOREIGN KEY(action_id,current_attempt_id) REFERENCES public.action_verification_links(action_id,attempt_id),
 ADD FOREIGN KEY(tenant_id,project_id,action_id,baseline_revision_id) REFERENCES public.action_target_revisions(tenant_id,project_id,action_id,id),
 ADD FOREIGN KEY(tenant_id,project_id,action_id,current_revision_id) REFERENCES public.action_target_revisions(tenant_id,project_id,action_id,id);
ALTER TABLE public.action_remediation_proposals
 ADD FOREIGN KEY(action_id,attempt_id) REFERENCES public.action_verification_links(action_id,attempt_id),
 ADD FOREIGN KEY(tenant_id,project_id,action_id,revision_id) REFERENCES public.action_target_revisions(tenant_id,project_id,action_id,id);
CREATE FUNCTION public.savoir_remediation_proposal_immutable() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 IF (NEW.id,NEW.tenant_id,NEW.project_id,NEW.action_id,NEW.request_key,NEW.attempt_id,NEW.revision_id,NEW.mode,NEW.actor_id,NEW.created_at,NEW.input_hash,NEW.input_refs) IS DISTINCT FROM
 (OLD.id,OLD.tenant_id,OLD.project_id,OLD.action_id,OLD.request_key,OLD.attempt_id,OLD.revision_id,OLD.mode,OLD.actor_id,OLD.created_at,OLD.input_hash,OLD.input_refs)
 OR (OLD.decision IS NOT NULL AND NEW.decision IS DISTINCT FROM OLD.decision)
 OR (OLD.approved_by IS NOT NULL AND (NEW.approved_by,NEW.decided_at) IS DISTINCT FROM (OLD.approved_by,OLD.decided_at))
 THEN RAISE EXCEPTION 'Immutable proposal provenance' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_proposal BEFORE UPDATE ON public.action_remediation_proposals FOR EACH ROW EXECUTE FUNCTION public.savoir_remediation_proposal_immutable();
CREATE FUNCTION public.savoir_browser_resolution() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$ BEGIN
 IF NEW.resolution_method='browser_verified' AND (OLD.resolution_method IS DISTINCT FROM NEW.resolution_method OR OLD.status IS DISTINCT FROM NEW.status) AND NOT EXISTS(
 SELECT FROM public.action_remediations m JOIN public.verification_runs v ON v.id=m.current_attempt_id
 JOIN public.action_target_revisions r ON r.id=m.current_revision_id
 WHERE m.action_id=NEW.id AND NEW.verification_demo AND NEW.status='done' AND m.state='verified_resolution'
 AND v.remediation_action_id=NEW.id AND v.fixture_revision_id=r.id AND v.status='verified' AND v.evidence_hash IS NOT NULL AND v.evidence_until>now()
 AND v.result->'testedRevision'->>'id'=r.id::text AND v.result->'testedRevision'->>'hash'=r.content_hash
 ) THEN RAISE EXCEPTION 'Browser resolution requires current revision evidence' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER browser_resolution BEFORE UPDATE ON public.action_items FOR EACH ROW EXECUTE FUNCTION public.savoir_browser_resolution();

--> statement-breakpoint
-- Narrow owner-scoped usage projection. Raw Meter tables remain operator-only.
CREATE FUNCTION public.savoir_remediation_usage(proposal uuid) RETURNS jsonb LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT coalesce(jsonb_agg(jsonb_build_object('attemptId',a.id,'endpoint',a.endpoint,'model',a.requested_model,'outcome',coalesce(o.outcome,'dispatch_unconfirmed'),'units',o.evidence->'units')),'[]'::jsonb)
 FROM public.meter_provider_attempts a LEFT JOIN public.meter_provider_outbox o ON o.attempt_id=a.id AND o.phase='receipt'
 JOIN public.action_remediation_proposals q ON q.id=proposal AND a.root_id=q.id AND a.tenant_id=q.tenant_id
 WHERE q.tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid
 AND EXISTS(SELECT FROM public.memberships m WHERE m.tenant_id=q.tenant_id AND m.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND m.role='owner')
 AND a.purpose='action_remediation';
$$;
REVOKE ALL ON FUNCTION public.savoir_remediation_usage(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_remediation_usage(uuid) TO savoir_runtime;
