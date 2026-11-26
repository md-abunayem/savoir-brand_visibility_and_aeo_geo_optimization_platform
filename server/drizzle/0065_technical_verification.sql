ALTER TABLE public.technical_audits ADD COLUMN verification_demo boolean NOT NULL DEFAULT false;
ALTER TABLE public.technical_audit_issues ADD COLUMN verification_fixture text CHECK(verification_fixture IS NULL OR verification_fixture IN ('render','heading','navigation','faq'));
ALTER TABLE public.verification_runs ADD COLUMN technical_audit_id uuid REFERENCES public.technical_audits(id);
CREATE UNIQUE INDEX verification_one_active_finding ON public.verification_runs(tenant_id,project_id,issue_id) WHERE technical_audit_id IS NOT NULL AND status IN ('queued','running');
CREATE INDEX verification_finding_history ON public.verification_runs(tenant_id,project_id,issue_id,created_at DESC);
-- Only newly linked technical attempts require finding provenance. Existing foundation records remain readable.
CREATE FUNCTION public.savoir_check_technical_verification() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
BEGIN
 IF TG_OP='UPDATE' AND (NEW.tenant_id,NEW.project_id,NEW.issue_id,NEW.technical_audit_id) IS NOT DISTINCT FROM
 (OLD.tenant_id,OLD.project_id,OLD.issue_id,OLD.technical_audit_id) THEN RETURN NEW; END IF;
 IF NEW.technical_audit_id IS NOT NULL AND NOT EXISTS(
  SELECT FROM public.technical_audit_issues i JOIN public.technical_audits a ON a.id=i.audit_id
  WHERE i.id=NEW.issue_id AND i.audit_id=NEW.technical_audit_id AND i.project_id=NEW.project_id
   AND i.tenant_id=NEW.tenant_id AND a.project_id=NEW.project_id AND a.tenant_id=NEW.tenant_id
 ) THEN RAISE EXCEPTION 'Invalid finding provenance' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER verification_provenance BEFORE INSERT OR UPDATE ON public.verification_runs FOR EACH ROW EXECUTE FUNCTION public.savoir_check_technical_verification();

--> statement-breakpoint
CREATE POLICY technical_demo_isolation ON public.technical_audits AS RESTRICTIVE TO savoir_runtime
 USING (NOT verification_demo OR current_setting('app.verification_demo',true)='true')
 WITH CHECK (NOT verification_demo OR current_setting('app.verification_demo',true)='true');
CREATE POLICY technical_demo_finding_isolation ON public.technical_audit_issues AS RESTRICTIVE TO savoir_runtime
 USING (verification_fixture IS NULL OR current_setting('app.verification_demo',true)='true')
 WITH CHECK (verification_fixture IS NULL OR current_setting('app.verification_demo',true)='true');
