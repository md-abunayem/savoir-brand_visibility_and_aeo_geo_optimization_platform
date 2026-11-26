-- Test-only overlay, installed by a fixture on its freshly migrated random database.
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$' THEN RAISE EXCEPTION 'Disposable fixture required'; END IF;
END $$;
CREATE SCHEMA sim;
REVOKE ALL ON SCHEMA sim FROM PUBLIC;
GRANT USAGE ON SCHEMA sim TO savoir_runtime;
CREATE TABLE sim.enroll(tenant uuid PRIMARY KEY, epoch int NOT NULL CHECK(epoch IN (1,2)), active boolean NOT NULL DEFAULT true);
CREATE TABLE sim.batch(project uuid, key text, config jsonb NOT NULL, ids uuid[] NOT NULL, PRIMARY KEY(project,key));
CREATE TABLE sim.refund(run uuid REFERENCES public.monitoring_runs, command uuid PRIMARY KEY, units int NOT NULL CHECK(units>0));

-- Copy the installed authorities rather than maintaining a second implementation of legacy settlement.
-- Fail closed if any expected body fragment changes in a future migration.
CREATE FUNCTION sim.substitute(body text, original text, replacement text) RETURNS text LANGUAGE plpgsql AS $$
BEGIN
 IF (length(body)-length(replace(body,original,''))) <> length(original) THEN
  RAISE EXCEPTION 'Expected exactly one fixture patch point: %',original;
 END IF;
 RETURN replace(body,original,replacement);
END $$;
DO $$ DECLARE body text; BEGIN
 body:=pg_get_functiondef('public.savoir_monitoring_enqueue(uuid,uuid,jsonb,text)'::regprocedure);
 body:=sim.substitute(body,' v_account public.monitoring_credits%ROWTYPE;', ' epoch int; weight int; v_account public.monitoring_credits%ROWTYPE;');
 body:=sim.substitute(body,' IF v_account.available < v_total THEN',$patch$
 SELECT e.epoch INTO epoch FROM sim.enroll e WHERE e.tenant=p_tenant AND e.active FOR SHARE;
 IF epoch IS NULL THEN RAISE EXCEPTION 'inactive enrollment'; END IF;
 weight:=CASE WHEN epoch=1 THEN 1 WHEN v_engine='openai' THEN 12 WHEN v_engine='gemini' THEN 20
   WHEN v_engine='google_ai_overviews' THEN 2 WHEN v_engine='google_ai_mode' AND p_config->>'model'='fixture-standard' THEN 2 END;
 IF weight IS NULL THEN RAISE EXCEPTION 'unpriced route'; END IF;
 v_total:=v_total*weight;
 IF v_account.available < v_total THEN$patch$);
 body:=sim.substitute(body,'''policyVersion'', ''monitoring-v1'',','''policyVersion'', epoch, ''heldUnits'',weight,');
 EXECUTE body;
 body:=pg_get_functiondef('public.savoir_monitoring_finish(uuid,uuid,text,jsonb,text,integer)'::regprocedure);
 body:=sim.substitute(body,' v_engine :=',' v_hold:=CASE WHEN v_run.request->>''policyVersion''=''monitoring-v1'' THEN 1 ELSE (v_run.request->>''heldUnits'')::int END;
 IF v_hold IS NULL OR v_hold<=0 THEN RAISE EXCEPTION ''missing pinned hold''; END IF;
 v_engine :=');
 body:=sim.substitute(body,'DECLARE','DECLARE v_hold integer;');
 body:=sim.substitute(body,'reserved=reserved-1','reserved=reserved-v_hold');
 body:=sim.substitute(body,'used=used+CASE WHEN p_status IN (''succeeded'',''refused'') THEN 1 ELSE 0 END','used=used+CASE WHEN p_status IN (''succeeded'',''refused'') THEN v_hold ELSE 0 END');
 body:=sim.substitute(body,'available=available+CASE WHEN p_status IN (''failed'',''uncertain'') THEN 1 ELSE 0 END','available=available+CASE WHEN p_status IN (''failed'',''uncertain'') THEN v_hold ELSE 0 END');
 body:=sim.substitute(body,'''creditsCommitted'', CASE WHEN p_status IN (''succeeded'',''refused'') THEN 1','''creditsCommitted'', CASE WHEN p_status IN (''succeeded'',''refused'') THEN v_hold');
 body:=sim.substitute(body,'''creditsReleased'', CASE WHEN p_status IN (''failed'',''uncertain'') THEN 1','''creditsReleased'', CASE WHEN p_status IN (''failed'',''uncertain'') THEN v_hold');
 EXECUTE body;
END $$;
CREATE FUNCTION sim.admit(project_id uuid,batch_key text, configs jsonb,quoted_epoch int,expires_at timestamptz DEFAULT 'infinity') RETURNS uuid[]
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE v_tenant uuid; prior sim.batch%ROWTYPE; c jsonb; answer jsonb; ids uuid[]:='{}'; i int:=0;
BEGIN
 v_tenant:=public.savoir_monitoring_project(project_id);
 PERFORM 1 FROM public.monitoring_credits WHERE tenant_id=v_tenant FOR UPDATE;
 SELECT * INTO prior FROM sim.batch WHERE project=project_id AND key=batch_key;
 IF FOUND THEN
  IF prior.config<>configs THEN RAISE EXCEPTION 'batch conflict'; END IF;
  RETURN prior.ids;
 END IF;
 IF expires_at IS NULL OR expires_at<=clock_timestamp() THEN RAISE EXCEPTION 'expired quote'; END IF;
 IF NOT EXISTS(SELECT FROM sim.enroll WHERE tenant=v_tenant AND active AND epoch=quoted_epoch FOR SHARE) THEN RAISE EXCEPTION 'stale quote or inactive'; END IF;
 IF jsonb_typeof(configs)<>'array' OR jsonb_array_length(configs) NOT BETWEEN 1 AND 500 THEN RAISE EXCEPTION 'invalid batch'; END IF;
 FOR c IN SELECT value FROM jsonb_array_elements(configs) LOOP
  i:=i+1;
  answer:=public.savoir_monitoring_enqueue(v_tenant,project_id,c,batch_key||':'||i);
  IF answer->>'accepted' IS DISTINCT FROM 'true' THEN RAISE EXCEPTION '%',answer->>'reason'; END IF;
  ids:=ids||ARRAY(SELECT value::uuid FROM jsonb_array_elements_text(answer->'runIds'));
  IF cardinality(ids)>500 THEN RAISE EXCEPTION 'fanout limit'; END IF;
 END LOOP;
 IF EXISTS(SELECT FROM public.monitoring_runs WHERE id=ANY(ids) GROUP BY item_key HAVING count(*)>1) THEN RAISE EXCEPTION 'duplicate observation'; END IF;
 INSERT INTO sim.batch VALUES(project_id,batch_key,configs,ids); RETURN ids;
END $$;
REVOKE ALL ON FUNCTION sim.admit(uuid,text,jsonb,int,timestamptz) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION sim.admit(uuid,text,jsonb,int,timestamptz) TO savoir_runtime;
-- Finance-only fixture command. Gross used stays recorded. Each compensation restores available.
CREATE FUNCTION sim.compensate(r uuid,k uuid,n int) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE job public.monitoring_runs%ROWTYPE; original sim.refund%ROWTYPE;
BEGIN
 SELECT * INTO STRICT job FROM public.monitoring_runs WHERE id=r FOR UPDATE;
 SELECT * INTO original FROM sim.refund WHERE command=k;
 IF FOUND THEN
  IF original.run<>r OR original.units<>n THEN RAISE EXCEPTION 'compensation conflict'; END IF;
  RETURN false;
 END IF;
 IF job.status NOT IN ('succeeded','refused') OR n<=0 OR (job.request->>'heldUnits') IS NULL OR n+(SELECT coalesce(sum(units),0) FROM sim.refund WHERE run=r)>(job.request->>'heldUnits')::int
 THEN RAISE EXCEPTION 'invalid refund'; END IF;
 INSERT INTO sim.refund VALUES(r,k,n);
 UPDATE public.monitoring_credits SET available=available+n WHERE tenant_id=job.tenant_id;
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION sim.compensate(uuid,uuid,int) FROM PUBLIC;
CREATE TABLE sim.reversal(command uuid PRIMARY KEY, refund uuid UNIQUE REFERENCES sim.refund(command));
CREATE FUNCTION sim.reverse_refund(k uuid,original uuid) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE paid sim.refund%ROWTYPE; t uuid;
BEGIN
 SELECT * INTO STRICT paid FROM sim.refund WHERE command=original FOR UPDATE;
 IF EXISTS(SELECT FROM sim.reversal WHERE command=k AND refund<>original) THEN RAISE EXCEPTION 'reversal conflict'; END IF;
 IF EXISTS(SELECT FROM sim.reversal WHERE refund=original) THEN RETURN false; END IF;
 SELECT tenant_id INTO STRICT t FROM public.monitoring_runs WHERE id=paid.run;
 UPDATE public.monitoring_credits SET available=available-paid.units WHERE tenant_id=t AND available>=paid.units;
 IF NOT FOUND THEN RAISE EXCEPTION 'reversal requires review'; END IF;
 INSERT INTO sim.reversal VALUES(k,original); RETURN true;
END $$;
REVOKE ALL ON FUNCTION sim.reverse_refund(uuid,uuid) FROM PUBLIC;
