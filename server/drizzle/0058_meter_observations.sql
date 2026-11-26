-- Shadow evidence only. No financial settlement function or customer table is modified.
CREATE TABLE public.meter_provider_attempts (
 id uuid PRIMARY KEY, root_id uuid NOT NULL, parent_id uuid NOT NULL, tenant_id uuid,
 scope_id uuid GENERATED ALWAYS AS (coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid)) STORED,
 purpose text NOT NULL, endpoint text NOT NULL, requested_model text, account_scope text, transport text NOT NULL,
 CHECK(tenant_id IS NULL OR tenant_id <> '00000000-0000-0000-0000-000000000000'::uuid),
 started_at timestamptz NOT NULL, UNIQUE(id,scope_id)
);
CREATE TABLE public.meter_provider_outbox (
 attempt_id uuid NOT NULL, scope_id uuid NOT NULL, phase text NOT NULL CHECK(phase IN ('receipt','completion')),
 outcome text NOT NULL, http_status integer CHECK(http_status BETWEEN 100 AND 599), evidence jsonb NOT NULL,
 CONSTRAINT meter_shadow_receipt_units CHECK(phase <> 'receipt' OR (evidence ? 'units' AND jsonb_typeof(evidence->'units')='object')),
 recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(), PRIMARY KEY(attempt_id,phase),
 FOREIGN KEY(attempt_id,scope_id) REFERENCES public.meter_provider_attempts(id,scope_id) ON DELETE RESTRICT
);
CREATE INDEX meter_provider_attempts_time ON public.meter_provider_attempts(started_at DESC,id);
CREATE INDEX meter_provider_outbox_time ON public.meter_provider_outbox(recorded_at) WHERE phase='receipt';
CREATE TABLE public.meter_observed_tariffs (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), endpoint text NOT NULL, model text NOT NULL, account_scope text NOT NULL,
 effective_from timestamptz NOT NULL,effective_until timestamptz NOT NULL CHECK(effective_until>effective_from),
 currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'), prices jsonb NOT NULL CHECK(jsonb_typeof(prices)='object'),
 evidence_ref text NOT NULL,actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(endpoint,model,account_scope,effective_from)
);
CREATE TABLE public.meter_observed_costs (
 attempt_id uuid PRIMARY KEY REFERENCES public.meter_provider_attempts(id) ON DELETE RESTRICT,
 tariff_id uuid REFERENCES public.meter_observed_tariffs(id) ON DELETE RESTRICT, basis text NOT NULL,currency text,
 known_subtotal numeric NOT NULL CHECK(known_subtotal>=0), total numeric, missing text[] NOT NULL,
 valued_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE public.meter_invoice_lines (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), account_scope text NOT NULL,vendor text NOT NULL,bill_ref text NOT NULL,line_ref text NOT NULL,
 category text NOT NULL CHECK(category IN ('provider','payment','storage')),currency text NOT NULL CHECK(currency ~ '^[A-Z]{3}$'),
 amount numeric(28,12) NOT NULL CHECK(amount<>'NaN'), incurred_at timestamptz NOT NULL, evidence_ref text NOT NULL,
 attempt_id uuid REFERENCES public.meter_provider_attempts(id) ON DELETE RESTRICT,actor uuid NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), UNIQUE(vendor,account_scope,bill_ref,line_ref),
 tenant_id uuid REFERENCES public.tenants(id) ON DELETE RESTRICT,
 CHECK(category='provider' OR attempt_id IS NULL), CHECK(attempt_id IS NULL OR tenant_id IS NULL)
);
CREATE INDEX meter_invoice_attempt ON public.meter_invoice_lines(attempt_id);
--> statement-breakpoint
DO $$
DECLARE t text;
BEGIN
 FOREACH t IN ARRAY ARRAY['meter_provider_attempts','meter_provider_outbox','meter_observed_tariffs','meter_observed_costs','meter_invoice_lines'] LOOP
   EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
   EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
   EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,savoir_runtime,savoir_operator',t);
   EXECUTE format('CREATE POLICY meter_evidence_owner ON public.%I TO CURRENT_USER USING(true) WITH CHECK(true)',t);
   EXECUTE format('GRANT SELECT ON public.%I TO savoir_operator',t);
   EXECUTE format('CREATE POLICY meter_evidence_operator ON public.%I TO savoir_operator USING(true) WITH CHECK(true)',t);
 END LOOP;
END $$;
GRANT INSERT ON public.meter_provider_attempts,public.meter_provider_outbox TO savoir_runtime;
CREATE POLICY attempt_append ON public.meter_provider_attempts FOR INSERT TO savoir_runtime WITH CHECK(
 coalesce(tenant_id,'00000000-0000-0000-0000-000000000000'::uuid)=nullif(current_setting('savoir.meter_scope',true),'')::uuid
);
CREATE POLICY receipt_append ON public.meter_provider_outbox FOR INSERT TO savoir_runtime WITH CHECK(
 scope_id=nullif(current_setting('savoir.meter_scope',true),'')::uuid
);
GRANT INSERT ON public.meter_observed_tariffs,public.meter_invoice_lines TO savoir_operator;
CREATE TRIGGER meter_tariff_audit BEFORE INSERT OR UPDATE OR DELETE ON public.meter_observed_tariffs
 FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_decision_audit();
CREATE TRIGGER meter_invoice_audit BEFORE INSERT OR UPDATE OR DELETE ON public.meter_invoice_lines
 FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_decision_audit();
--> statement-breakpoint
CREATE FUNCTION public.savoir_meter_evidence_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Shadow financial evidence is immutable' USING ERRCODE='23514'; END $$;
CREATE TRIGGER meter_attempt_immutable BEFORE UPDATE OR DELETE ON public.meter_provider_attempts FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_evidence_immutable();
CREATE TRIGGER meter_outbox_immutable BEFORE UPDATE OR DELETE ON public.meter_provider_outbox FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_evidence_immutable();
CREATE TRIGGER meter_cost_immutable BEFORE UPDATE OR DELETE ON public.meter_observed_costs FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_evidence_immutable();
--> statement-breakpoint
-- The receipt is its own durable outbox message. Projection insertion acknowledges the message atomically.
CREATE FUNCTION public.savoir_meter_project(p_limit integer) RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE n integer;
BEGIN
 WITH pending AS MATERIALIZED (
  SELECT o.attempt_id,o.evidence,o.outcome,a.started_at,a.endpoint,a.account_scope
  FROM public.meter_provider_outbox o JOIN public.meter_provider_attempts a ON a.id=o.attempt_id
  WHERE o.phase='receipt' AND NOT EXISTS (SELECT FROM public.meter_observed_costs c WHERE c.attempt_id=o.attempt_id)
  ORDER BY o.recorded_at,o.attempt_id LIMIT least(greatest(coalesce(p_limit,1),1),250) FOR UPDATE OF o SKIP LOCKED
 ), rated AS (
  SELECT p.*, t.id AS tariff,t.currency,t.prices,
    CASE WHEN p.endpoint IN ('dataforseo.live','openrouter.chat') AND p.evidence->>'reportedUsd' ~ '^[0-9]{1,12}(\.[0-9]{1,12})?$'
         THEN (p.evidence->>'reportedUsd')::numeric END AS reported
  FROM pending p LEFT JOIN LATERAL (
   SELECT r.* FROM public.meter_observed_tariffs r WHERE r.endpoint=p.endpoint AND r.account_scope=p.account_scope
    AND r.model=CASE WHEN p.endpoint IN ('serper.overview','firecrawl.scrape','dataforseo.live') THEN '' ELSE p.evidence->>'returnedModel' END
    AND r.effective_from<=p.started_at AND p.started_at<r.effective_until AND r.created_at<=p.started_at
   ORDER BY r.effective_from DESC LIMIT 1
  ) t ON true
 ), totals AS (
  SELECT r.*, u.floor,u.gaps FROM rated r CROSS JOIN LATERAL (
   SELECT coalesce(sum(quantity * price),0) AS floor, coalesce(array_agg(key ORDER BY key) FILTER(WHERE quantity IS NULL OR (quantity>0 AND price IS NULL)),'{}'::text[]) AS gaps
   FROM (SELECT k.key,CASE WHEN k.value ~ '^[0-9]{1,16}$' THEN k.value::numeric END AS quantity,
    CASE WHEN r.prices->>k.key ~ '^[0-9]{1,12}(\.[0-9]{1,12})?$' THEN (r.prices->>k.key)::numeric END AS price
    FROM jsonb_each_text(r.evidence->'units') k) cells
  ) u
 )
 INSERT INTO public.meter_observed_costs(attempt_id,tariff_id,basis,currency,known_subtotal,total,missing)
 SELECT attempt_id,CASE WHEN reported IS NULL THEN tariff END,CASE WHEN reported IS NULL THEN 'usage' ELSE 'vendor_reported' END,
 CASE WHEN reported IS NULL THEN currency ELSE 'USD' END,coalesce(reported,floor),
 CASE WHEN reported IS NOT NULL THEN reported WHEN tariff IS NOT NULL AND cardinality(gaps)=0 AND outcome='response' AND evidence->'units'<>'{}'::jsonb THEN floor END,
 CASE WHEN reported IS NOT NULL THEN '{}'::text[] ELSE gaps || array_remove(ARRAY[CASE WHEN tariff IS NULL THEN 'tariff' END, CASE WHEN outcome<>'response' THEN 'billing_outcome' END],NULL) END
 FROM totals ON CONFLICT DO NOTHING;
 GET DIAGNOSTICS n=ROW_COUNT; RETURN n;
END $$;
REVOKE ALL ON FUNCTION public.savoir_meter_project(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_meter_project(integer) TO savoir_runtime,savoir_operator;
