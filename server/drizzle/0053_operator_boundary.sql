-- A separate login inherits this capability role; the ordinary runtime is never a member.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'savoir_operator') THEN
    CREATE ROLE savoir_operator NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'savoir_operator' AND (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb OR rolcanlogin)) THEN
    RAISE EXCEPTION 'savoir_operator exists with unsafe privileges';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_auth_members WHERE member='savoir_operator'::regrole) THEN
    RAISE EXCEPTION 'savoir_operator must not inherit other roles';
  END IF;
END $$;
--> statement-breakpoint
GRANT USAGE ON SCHEMA public TO savoir_operator;
GRANT SELECT (id,name,region,status,created_at) ON public.tenants TO savoir_operator;
GRANT SELECT (id,tenant_id,brand_name,domain,status,created_at) ON public.projects TO savoir_operator;
GRANT SELECT (tenant_id,user_id) ON public.memberships TO savoir_operator;
GRANT SELECT (tenant_id,plan_tier,status) ON public.tenant_subscriptions TO savoir_operator;
GRANT SELECT (tenant_id,available,reserved,used) ON public.monitoring_credits TO savoir_operator;
GRANT SELECT (tenant_id,available,used) ON public.crawl_credits TO savoir_operator;
GRANT SELECT ON public.credit_ledger_entries, public.operator_audit_logs TO savoir_operator;
GRANT SELECT (status,completed_at) ON public.monitoring_runs, public.technical_audits TO savoir_operator;
GRANT SELECT (status,attempts,lease_id,created_at) ON public.email_outbox TO savoir_operator;
--> statement-breakpoint
CREATE POLICY operator_tenants_read ON public.tenants FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_projects_read ON public.projects FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_memberships_read ON public.memberships FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_subscriptions_read ON public.tenant_subscriptions FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_monitoring_credits_read ON public.monitoring_credits FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_crawl_credits_read ON public.crawl_credits FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_credit_ledger_read ON public.credit_ledger_entries FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_audit_read ON public.operator_audit_logs FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_monitoring_runs_read ON public.monitoring_runs FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_technical_audits_read ON public.technical_audits FOR SELECT TO savoir_operator USING (true);
CREATE POLICY operator_email_outbox_read ON public.email_outbox FOR SELECT TO savoir_operator USING (true);
-- The migration/function owner needs explicit access when tenants use FORCE RLS.
CREATE POLICY operator_tenant_function_owner ON public.tenants TO CURRENT_USER USING (true) WITH CHECK (true);
--> statement-breakpoint
CREATE FUNCTION public.savoir_operator_set_status(p_operator uuid, p_tenant uuid, p_status text, p_reason text, p_ip text)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE old_status text; tenant_name text;
BEGIN
  IF p_operator IS NULL OR p_status NOT IN ('active','paused','archived') OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 OR length(coalesce(p_ip,'')) > 45 THEN
    RAISE EXCEPTION 'Invalid operator action' USING ERRCODE='22023';
  END IF;
  SELECT t.status,t.name INTO old_status,tenant_name FROM public.tenants t WHERE t.id=p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant not found' USING ERRCODE='P0002'; END IF;
  UPDATE public.tenants SET status=p_status WHERE id=p_tenant;
  INSERT INTO public.operator_audit_logs(operator_id,action,target_tenant_id,details,ip_address)
    VALUES(p_operator::text,'tenant.' || p_status,p_tenant,jsonb_build_object('prevStatus',old_status,'newStatus',p_status,'reason',trim(p_reason),'tenantName',tenant_name),nullif(p_ip,''));
  RETURN p_status;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.savoir_operator_adjust_credits(p_operator uuid, p_tenant uuid, p_category text, p_amount integer, p_reason text, p_ip text)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE result_balance integer;
BEGIN
  IF p_operator IS NULL OR p_category NOT IN ('monitoring','crawl') OR p_amount=0 OR p_amount IS NULL OR length(trim(coalesce(p_reason,''))) NOT BETWEEN 3 AND 500 OR length(coalesce(p_ip,'')) > 45 THEN
    RAISE EXCEPTION 'Invalid operator action' USING ERRCODE='22023';
  END IF;
  PERFORM 1 FROM public.tenants WHERE id=p_tenant FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Tenant not found' USING ERRCODE='P0002'; END IF;
  IF p_category='monitoring' THEN
    INSERT INTO public.monitoring_credits(tenant_id,available,reserved,used) VALUES(p_tenant,0,0,0) ON CONFLICT(tenant_id) DO NOTHING;
    UPDATE public.monitoring_credits SET available=available+p_amount WHERE tenant_id=p_tenant AND available::bigint+p_amount BETWEEN 0 AND 2147483647 RETURNING available INTO result_balance;
  ELSE
    INSERT INTO public.crawl_credits(tenant_id,available,used) VALUES(p_tenant,500,0) ON CONFLICT(tenant_id) DO NOTHING;
    UPDATE public.crawl_credits SET available=available+p_amount,updated_at=now() WHERE tenant_id=p_tenant AND available::bigint+p_amount BETWEEN 0 AND 2147483647 RETURNING available INTO result_balance;
  END IF;
  IF result_balance IS NULL THEN RAISE EXCEPTION 'Invalid credit balance' USING ERRCODE='23514'; END IF;
  INSERT INTO public.credit_ledger_entries(tenant_id,entry_type,category,amount,balance_after,description,metadata)
    VALUES(p_tenant,'operator_adjustment',p_category,p_amount,result_balance,'Operator credit adjustment: ' || trim(p_reason),jsonb_build_object('operatorId',p_operator::text,'reason',trim(p_reason)));
  INSERT INTO public.operator_audit_logs(operator_id,action,target_tenant_id,details,ip_address)
    VALUES(p_operator::text,'credits.adjust',p_tenant,jsonb_build_object('category',p_category,'amount',p_amount,'balanceAfter',result_balance,'reason',trim(p_reason)),nullif(p_ip,''));
  RETURN result_balance;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.savoir_operator_set_status(uuid,uuid,text,text,text), public.savoir_operator_adjust_credits(uuid,uuid,text,integer,text,text) FROM PUBLIC, savoir_runtime;
GRANT EXECUTE ON FUNCTION public.savoir_operator_set_status(uuid,uuid,text,text,text), public.savoir_operator_adjust_credits(uuid,uuid,text,integer,text,text) TO savoir_operator;
