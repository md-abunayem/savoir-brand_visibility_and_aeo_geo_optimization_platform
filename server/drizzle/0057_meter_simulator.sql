CREATE TABLE public.meter_permissions (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  capability text NOT NULL CHECK (capability IN ('catalog_editor','finance_approver','platform_admin')),
  PRIMARY KEY (user_id,capability)
);
-- Decimal amounts in the immutable JSON snapshots use canonical strings so a
-- JSON parser cannot round money. JSON null is the only unknown-rate sentinel.
CREATE FUNCTION public.savoir_meter_valid_rates(card jsonb) RETURNS boolean
LANGUAGE plpgsql IMMUTABLE STRICT SET search_path=pg_catalog AS $$
DECLARE item text; parent text; path text; value jsonb;
        paths text[]:=ARRAY['serper','standard','live','packPrice','storageGbMonth','computeHour',
          'supportHour','paymentRate','billingRate','transactionFee'];
BEGIN
  FOREACH parent IN ARRAY ARRAY['openai','gemini','openrouter'] LOOP
    FOREACH item IN ARRAY ARRAY['input','cached','cacheWrite','output','tool'] LOOP
      paths:=array_append(paths,parent||'.'||item);
    END LOOP;
  END LOOP;
  FOREACH parent IN ARRAY ARRAY['base','stress'] LOOP
    FOREACH item IN ARRAY ARRAY['page','studio','grader','review'] LOOP
      paths:=array_append(paths,parent||'.'||item);
    END LOOP;
  END LOOP;
  FOREACH path IN ARRAY paths LOOP
    value:=card #> string_to_array(path,'.');
    IF value IS NULL THEN RETURN false; END IF;
    IF value='null'::jsonb THEN CONTINUE; END IF;
    IF jsonb_typeof(value)<>'string' OR (value #>> '{}') !~ '^(0|[1-9][0-9]{0,8})(\.[0-9]{1,8})?$' THEN RETURN false; END IF;
    IF path IN ('paymentRate','billingRate') AND (value #>> '{}')::numeric>1 THEN RETURN false; END IF;
  END LOOP;
  RETURN true;
END $$;
--> statement-breakpoint
CREATE TABLE public.meter_rate_cards (
  version integer PRIMARY KEY CHECK (version > 0),
  card jsonb NOT NULL CHECK (jsonb_typeof(card)='object' AND public.savoir_meter_valid_rates(card)),
  actor text NOT NULL, reason text NOT NULL, created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.meter_version_sources (
  version_id uuid PRIMARY KEY REFERENCES public.meter_plan_versions(id) ON DELETE CASCADE,
  rate_version integer NOT NULL REFERENCES public.meter_rate_cards(version) ON DELETE RESTRICT,
  cloned_from uuid REFERENCES public.meter_plan_versions(id) ON DELETE RESTRICT
);
CREATE TABLE public.meter_plan_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.meter_plan_versions(id) ON DELETE RESTRICT,
  decision text NOT NULL CHECK(decision IN ('approved','archived')),
  actor uuid NOT NULL, reason text NOT NULL, calculation jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(version_id,decision)
);
--> statement-breakpoint
DO $$
DECLARE tab text;
BEGIN
  FOREACH tab IN ARRAY ARRAY['meter_permissions','meter_rate_cards','meter_version_sources','meter_plan_decisions'] LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',tab);
    EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',tab);
    EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,savoir_runtime,savoir_operator',tab);
    EXECUTE format('GRANT SELECT ON public.%I TO savoir_operator',tab);
    EXECUTE format('CREATE POLICY meter_owner ON public.%I TO CURRENT_USER USING(true) WITH CHECK(true)',tab);
    EXECUTE format('CREATE POLICY meter_operator ON public.%I TO savoir_operator USING(true) WITH CHECK(true)',tab);
  END LOOP;
END $$;
GRANT INSERT ON public.meter_rate_cards,public.meter_version_sources,public.meter_plan_decisions TO savoir_operator;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION public.savoir_meter_catalog_change() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE snapshot jsonb;
BEGIN
  IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Catalog snapshots are immutable' USING ERRCODE='23514'; END IF;
  snapshot := CASE WHEN TG_OP='DELETE' THEN to_jsonb(OLD) ELSE to_jsonb(NEW) END;
  INSERT INTO public.operator_audit_logs(operator_id,action,details)
    VALUES(coalesce(nullif(current_setting('savoir.operator_id',true),''),session_user),
      TG_TABLE_NAME||'.'||lower(TG_OP),jsonb_build_object('snapshot',snapshot,'import',nullif(current_setting('savoir.meter_import',true),''),
      'database_principal',session_user,'reason',nullif(current_setting('savoir.meter_reason',true),'')));
  RETURN NULL;
END $$;
--> statement-breakpoint
CREATE FUNCTION public.savoir_meter_decision_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF TG_OP <> 'INSERT' THEN
    RAISE EXCEPTION 'Financial evidence is append-only' USING ERRCODE='23514';
  END IF;
  INSERT INTO public.operator_audit_logs(operator_id,action,details)
  VALUES(coalesce(nullif(current_setting('savoir.operator_id',true),''),session_user),
    TG_TABLE_NAME||'.insert',jsonb_build_object('snapshot',to_jsonb(NEW),'database_principal',session_user));
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION public.savoir_meter_decision_audit() FROM PUBLIC;
CREATE TRIGGER meter_rate_audit BEFORE INSERT OR UPDATE OR DELETE ON public.meter_rate_cards
  FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_decision_audit();
CREATE TRIGGER meter_decision_audit BEFORE INSERT OR UPDATE OR DELETE ON public.meter_plan_decisions
  FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_decision_audit();
INSERT INTO public.meter_rate_cards(version,card,actor,reason)
VALUES(1,'{"source":"Savoir v4 pp. 4-5 and repository pricing audit","effectiveFrom":"2026-11-23","effectiveTo":"2026-12-31","openai":{"model":"gpt-6-luna","input":"0.10","cacheWrite":null,"cached":"0.01","output":"0.50","tool":"0.010"},"gemini":{"model":"gemini-3.8-flash","input":"0.75","cacheWrite":null,"cached":"0.075","output":"3.75","tool":"0.014"},"openrouter":{"model":"openai/gpt-6-luna","input":null,"cacheWrite":null,"cached":null,"output":null,"tool":null},"serper":"0.001","standard":"0.0012","live":"0.004","base":{"page":"0.0025","studio":"0.08","grader":"0.75","review":"0.04"},"stress":{"page":"0.005","studio":"0.15","grader":"1.50","review":"0.10"},"packPrice":null,"packCredits":100000,"storageGbMonth":null,"computeHour":null,"supportHour":null,"paymentRate":"0.029","billingRate":"0.007","transactionFee":"0.30"}','migration','Illustrative v4 benchmark');

