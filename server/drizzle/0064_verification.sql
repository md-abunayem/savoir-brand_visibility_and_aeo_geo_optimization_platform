-- The dispatch role may inspect the verification queue only. Provision membership only to the dedicated worker login.
DO $$ BEGIN IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='savoir_verification_worker') THEN
 CREATE ROLE savoir_verification_worker NOLOGIN NOSUPERUSER NOBYPASSRLS;
END IF; END $$;
--> statement-breakpoint
CREATE TABLE public.verification_runs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 tenant_id uuid NOT NULL REFERENCES public.tenants(id), project_id uuid NOT NULL REFERENCES public.projects(id),
 user_id uuid NOT NULL REFERENCES public.users(id), request_key uuid NOT NULL,
 provider text NOT NULL, target text NOT NULL, objective_version text NOT NULL, objective_text text NOT NULL, expected text NOT NULL, issue_id uuid, previous_id uuid,
 status text NOT NULL CHECK(status IN ('queued','running','verified','issue_detected','inconclusive','provider_error','cancelled','timed_out','budget_exceeded')),
 reserved numeric NOT NULL CHECK(reserved>=0), credits numeric CHECK(credits>=0),
 created_at timestamptz NOT NULL DEFAULT now(), started_at timestamptz, completed_at timestamptz,
 lease_until timestamptz, cancel_requested boolean NOT NULL DEFAULT false, progress integer NOT NULL DEFAULT 0,
 result jsonb, evidence_hash text CHECK(evidence_hash ~ '^[a-f0-9]{64}$'), evidence_until timestamptz,
 UNIQUE(tenant_id,project_id,request_key), UNIQUE(tenant_id,project_id,id),
 FOREIGN KEY(tenant_id,project_id,previous_id) REFERENCES public.verification_runs(tenant_id,project_id,id)
);
CREATE INDEX verification_due ON public.verification_runs(created_at) WHERE status IN ('queued','running');
ALTER TABLE public.verification_runs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.verification_runs FORCE ROW LEVEL SECURITY;
GRANT SELECT,INSERT,UPDATE ON public.verification_runs TO savoir_runtime;
CREATE POLICY verification_owner ON public.verification_runs TO savoir_runtime USING (
 tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid
 AND EXISTS(SELECT FROM public.projects p WHERE p.id=project_id AND p.tenant_id=verification_runs.tenant_id)
);
GRANT SELECT,UPDATE ON public.verification_runs TO savoir_verification_worker;
CREATE POLICY verification_dispatch ON public.verification_runs TO savoir_verification_worker USING(true) WITH CHECK(true);
--> statement-breakpoint
-- Append a single Savoir Meter provider attempt and receipt in the same transaction as settlement.
CREATE FUNCTION public.savoir_verification_meter() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF OLD.status='running' AND NEW.completed_at IS NOT NULL THEN
  PERFORM set_config('savoir.meter_scope',NEW.tenant_id::text,true);
  INSERT INTO public.meter_provider_attempts(id,root_id,parent_id,tenant_id,purpose,endpoint,transport,started_at)
  VALUES(NEW.id,coalesce(NEW.issue_id,NEW.id),coalesce(NEW.previous_id,NEW.id),NEW.tenant_id,'verification','kane.run','node',NEW.started_at);
  INSERT INTO public.meter_provider_outbox(attempt_id,scope_id,phase,outcome,evidence)
  VALUES(NEW.id,NEW.tenant_id,'receipt',NEW.status,jsonb_build_object('units',jsonb_build_object('kane_credits',NEW.credits))),
        (NEW.id,NEW.tenant_id,'completion',NEW.status,'{}');
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER verification_meter AFTER UPDATE ON public.verification_runs
 FOR EACH ROW EXECUTE FUNCTION public.savoir_verification_meter();
