-- No business-data grants or pre-enrolled scopes. Scope enrollment belongs to the database owner.
CREATE TABLE public.meter_recon_scopes (
 actor uuid NOT NULL, tenant_id uuid NOT NULL REFERENCES public.tenants(id), account_scope text NOT NULL,
 category text NOT NULL CHECK (category IN ('monitoring','crawl')),
 PRIMARY KEY(actor,tenant_id,account_scope,category)
);
CREATE TABLE public.meter_recon_checkpoints (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), tenant_id uuid NOT NULL REFERENCES public.tenants(id),
 category text NOT NULL, account_scope text NOT NULL, source_hash text NOT NULL,
 payload jsonb NOT NULL, captured_at timestamptz NOT NULL, cutoff text NOT NULL,
 previous_id uuid REFERENCES public.meter_recon_checkpoints(id),
 UNIQUE NULLS NOT DISTINCT (tenant_id,category,account_scope,previous_id,source_hash)
);
REVOKE ALL ON public.meter_recon_scopes,public.meter_recon_checkpoints FROM PUBLIC,savoir_operator,savoir_runtime;
CREATE TRIGGER immutable_checkpoint BEFORE UPDATE OR DELETE ON public.meter_recon_checkpoints
 FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_evidence_immutable();
ALTER TABLE public.meter_invoice_lines
 ADD COLUMN evidence_class text NOT NULL DEFAULT 'unverified' CHECK(evidence_class IN ('synthetic','unverified')),
 ADD COLUMN corrects_id uuid REFERENCES public.meter_invoice_lines(id),
 ADD COLUMN source_hash text CHECK(source_hash ~ '^[a-f0-9]{64}$'),
 ADD COLUMN sku text,
 ADD COLUMN billing_unit text,
 ADD COLUMN invoiced_model text,
 ADD COLUMN allocations jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(allocations)='object'),
 ADD COLUMN disputed boolean NOT NULL DEFAULT false;
--> statement-breakpoint
CREATE FUNCTION public.savoir_validate_invoice_line() RETURNS trigger
 LANGUAGE plpgsql SET search_path=pg_catalog,public AS $$
DECLARE prior public.meter_invoice_lines%ROWTYPE;
BEGIN
 IF NEW.allocations <> '{}' THEN
  IF NEW.tenant_id IS NOT NULL OR NEW.attempt_id IS NOT NULL OR EXISTS (
    SELECT FROM jsonb_each_text(NEW.allocations) v
    WHERE v.value IS NULL OR v.value !~ '^-?(0|[1-9][0-9]{0,11})(\.[0-9]{1,12})?$'
       OR NOT EXISTS(SELECT FROM public.tenants t WHERE t.id::text=v.key)
  ) THEN RAISE EXCEPTION 'Invalid shared allocation' USING ERRCODE='23514'; END IF;
  IF (SELECT sum(abs(value::numeric))>abs(NEW.amount) OR bool_or(sign(value::numeric)<>sign(NEW.amount))
     FROM jsonb_each_text(NEW.allocations)) THEN RAISE EXCEPTION 'Allocation exceeds source' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.corrects_id IS NOT NULL THEN
  SELECT * INTO STRICT prior FROM public.meter_invoice_lines WHERE id=NEW.corrects_id;
  IF (prior.vendor,prior.account_scope,prior.currency,prior.attempt_id,prior.tenant_id,prior.category,prior.evidence_class,prior.sku,prior.billing_unit,prior.invoiced_model)
    IS DISTINCT FROM (NEW.vendor,NEW.account_scope,NEW.currency,NEW.attempt_id,NEW.tenant_id,NEW.category,NEW.evidence_class,NEW.sku,NEW.billing_unit,NEW.invoiced_model)
  THEN RAISE EXCEPTION 'Conflicting correction scope' USING ERRCODE='23514'; END IF;
 END IF;
 IF NEW.attempt_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.meter_provider_attempts a WHERE a.id=NEW.attempt_id
    AND a.account_scope=NEW.account_scope AND split_part(a.endpoint,'.',1)=NEW.vendor
    AND (NEW.sku IS NULL OR NEW.sku=a.endpoint))
 THEN RAISE EXCEPTION 'Incompatible attempt identity' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER validate_invoice_line BEFORE INSERT ON public.meter_invoice_lines FOR EACH ROW EXECUTE FUNCTION public.savoir_validate_invoice_line();
--> statement-breakpoint
CREATE FUNCTION public.savoir_meter_checkpoint(actor_id uuid, tenant uuid, cat text, acct text, action_name text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public SET timezone='UTC' SET jit=off AS $$
DECLARE doc jsonb; digest text; saved public.meter_recon_checkpoints%ROWTYPE;
 previous public.meter_recon_checkpoints%ROWTYPE; recorded_delta bigint; documented_delta bigint;
BEGIN
 IF cat IS NULL OR cat NOT IN ('crawl','monitoring') OR action_name IS NULL OR action_name NOT IN ('capture','export')
 OR NOT EXISTS(SELECT FROM public.meter_permissions WHERE user_id=actor_id AND capability='finance_approver')
 OR NOT EXISTS(SELECT FROM public.meter_recon_scopes WHERE actor=actor_id AND tenant_id=tenant AND account_scope=acct AND category=cat)
 THEN RAISE EXCEPTION 'Scope unavailable' USING ERRCODE='42501'; END IF;
 IF current_setting('transaction_isolation') NOT IN ('repeatable read','serializable') THEN RAISE EXCEPTION 'Consistent snapshot required'; END IF;

 WITH wallet AS (
 SELECT available,reserved,used FROM public.monitoring_credits WHERE tenant_id=tenant AND cat='monitoring'
 UNION ALL SELECT available,NULL,used FROM public.crawl_credits WHERE tenant_id=tenant AND cat='crawl'
 ), events AS (
 SELECT id,project_id,kind,details,created_at FROM public.monitoring_events WHERE tenant_id=tenant AND cat='monitoring'
 AND kind IN ('credits.reserved','run.completed','run.failed')
 ), runs AS (
 SELECT r.id,r.status,r.attempts,r.lease_id IS NOT NULL AS leased,r.locked_at,
 r.locked_at < now()-interval '5 minutes' AND r.status='processing' AS stale,
 (r.result->>'evidenceHash' ~ '^[0-9a-f]{64}$' AND r.result->>'evidenceKey' ~ ('^monitoring/'||tenant||'/'||r.project_id||'/'||r.id||'/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}[.]json$')) IS TRUE AS evidence,
 (SELECT count(*) FROM events e WHERE e.project_id=r.project_id AND e.kind='credits.reserved' AND e.details->>'batchKey'=r.batch_key) reservations,
 (SELECT count(*) FROM events e WHERE e.project_id=r.project_id AND e.details->>'runId'=r.id::text AND e.kind IN ('run.completed','run.failed')) terminals,
 (SELECT count(*) FROM events e WHERE e.project_id=r.project_id AND e.details->>'runId'=r.id::text
 AND e.details->>'status'=r.status AND ((r.status IN ('succeeded','refused') AND e.kind='run.completed' AND e.details->>'creditsCommitted'='1' AND e.details->>'creditsReleased'='0')
 OR (r.status IN ('failed','uncertain') AND e.kind='run.failed' AND e.details->>'creditsCommitted'='0' AND e.details->>'creditsReleased'='1'))) valid_terminals
 FROM public.monitoring_runs r WHERE r.tenant_id=tenant AND cat='monitoring'
 ), movements AS (
 SELECT id,entry_type,amount,balance_after,created_at,reference_id FROM public.credit_ledger_entries WHERE tenant_id=tenant AND category=cat
 ), grants AS (
 SELECT g.reference_id,(SELECT count(*) FROM movements m WHERE g.reference_id=(CASE m.entry_type WHEN 'plan_allocation' THEN 'invoice:' WHEN 'credit_topup' THEN 'checkout:' END)||m.reference_id) AS ledger_links
 FROM public.billing_credit_grants g WHERE tenant_id=tenant AND category=cat
 ), attempts AS (
 SELECT a.id,a.root_id,a.parent_id,a.started_at,a.endpoint,a.requested_model,o.outcome,o.evidence->>'returnedModel' AS returned_model,
 (SELECT jsonb_object_agg(key,value) FROM jsonb_each(coalesce(o.evidence->'units','{}')) WHERE key IN ('input_uncached','input_cached','output_billed','web_calls','grounding_billed_queries','native_search','serper_credits','live_tasks','crawl_credits','embedding_tokens','other_units') AND jsonb_typeof(value) IN ('number','null')) AS units,o.evidence->>'reportedUsd' AS reported_usd,c.tariff_id,c.currency,c.known_subtotal::text,c.total::text,c.missing
 FROM public.meter_provider_attempts a LEFT JOIN public.meter_provider_outbox o ON o.attempt_id=a.id AND o.phase='receipt'
 LEFT JOIN public.meter_observed_costs c ON c.attempt_id=a.id WHERE a.tenant_id=tenant AND a.account_scope=acct
 ), lines AS (
 SELECT l.* FROM public.meter_invoice_lines l WHERE l.account_scope=acct AND
 (l.allocations ? tenant::text OR l.tenant_id=tenant OR l.attempt_id IN (SELECT id FROM attempts))
 ), valued AS (
 SELECT a.*, x.line_count,x.invoiced,x.line_currency,x.corrections,x.disputed,
 CASE WHEN x.disputed THEN 'DISPUTED'
      WHEN x.line_count=0 AND a.total IS NULL THEN 'UNKNOWN'
      WHEN x.line_count=0 THEN 'UNMATCHED'
      WHEN x.currencies<>1 OR x.classes<>1 OR (a.currency IS NOT NULL AND x.line_currency<>a.currency) THEN 'REQUIRES_REVIEW'
      WHEN a.total IS NULL OR NOT x.documented THEN 'PARTIAL'
      WHEN a.total::numeric=x.invoiced THEN 'MATCHED' ELSE 'REQUIRES_REVIEW' END AS state,
 CASE WHEN x.currencies=1 AND x.classes=1 AND a.currency=x.line_currency THEN (x.invoiced-a.total::numeric)::text END AS difference
 FROM attempts a CROSS JOIN LATERAL (
 SELECT count(*) line_count,count(DISTINCT currency) currencies,count(DISTINCT evidence_class) classes,
 CASE WHEN count(DISTINCT currency)=1 AND count(DISTINCT evidence_class)=1 THEN sum(amount) END invoiced,
 CASE WHEN count(DISTINCT currency)=1 THEN min(currency) END line_currency,
 count(corrects_id) corrections,bool_or(disputed) disputed,bool_and((source_hash IS NOT NULL AND sku IS NOT NULL AND sku=a.endpoint
 AND date_trunc('month',incurred_at)=date_trunc('month',a.started_at)
 AND (a.endpoint IN ('firecrawl.scrape','dataforseo.live','serper.overview') OR (a.returned_model IS NOT NULL AND a.returned_model IS NOT DISTINCT FROM invoiced_model))
 AND (billing_unit='attempt' OR (jsonb_typeof(a.units->billing_unit)='number' AND (a.units->>billing_unit)::numeric > 0))) IS TRUE) IS TRUE documented
 FROM lines WHERE attempt_id=a.id) x
 ), sandbox AS (
 SELECT t.event_id,t.kind,t.outcome,t.currency,t.amount_minor,t.object_id,r.evidence FROM public.meter_test_reconciliation(acct) t
 JOIN public.meter_test_receipts r ON r.account=t.account AND r.event_id=t.event_id
 WHERE r.evidence->>'tenant'=tenant::text OR (r.evidence->>'tenant' IS NULL AND r.evidence->>'subscription' IS NOT NULL AND
 EXISTS(SELECT FROM public.meter_test_receipts l WHERE l.account=acct AND l.evidence->>'kind'='checkout.session.completed'
 AND l.evidence->>'tenant'=tenant::text AND l.evidence->>'subscription'=r.evidence->>'subscription')
 AND NOT EXISTS(SELECT FROM public.meter_test_receipts l WHERE l.account=acct AND l.evidence->>'kind'='checkout.session.completed'
 AND l.evidence->>'subscription'=r.evidence->>'subscription' AND l.evidence->>'tenant' IS DISTINCT FROM tenant::text))
 ), open_count AS (SELECT count(*)::int AS n FROM runs WHERE status IN ('queued','processing'))
 SELECT jsonb_build_object(
 'schema', (SELECT max(created_at)::text FROM drizzle.__drizzle_migrations),'scope','synthetic','tenant',tenant,'category',cat,'account',acct,
 'wallet',(SELECT to_jsonb(w) FROM wallet w),'openHolds',(SELECT n FROM open_count),
 'reservedResidual',(SELECT reserved-n FROM wallet,open_count),
 'usedResidual',(SELECT used-(SELECT count(*) FROM runs WHERE status IN ('succeeded','refused')) FROM wallet WHERE cat='monitoring'),
 'method','tenant-category ledger and source references; one valuation per provider attempt','reviewState','UNREVIEWED','completeness','PARTIAL','openingBalance',NULL,'availableResidual',NULL,'paymentVerification','UNKNOWN',
 'subscription',(SELECT jsonb_build_object('tier',plan_tier,'state',status,'periodStart',current_period_start,'periodEnd',current_period_end,
 'subscriptionHash',encode(sha256(convert_to(stripe_subscription_id,'UTF8')),'hex'),'customerHash',encode(sha256(convert_to(stripe_customer_id,'UTF8')),'hex')) FROM public.tenant_subscriptions WHERE tenant_id=tenant),
 'runs',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY id) FROM runs r),'[]'),
 'events',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'kind',kind,'at',created_at,'run',details->>'runId','committed',details->'creditsCommitted','released',details->'creditsReleased','reserved',details->'credits','sourceHash',encode(sha256(convert_to(details::text,'UTF8')),'hex')) ORDER BY id) FROM events),'[]'),
 'grants',coalesce((SELECT jsonb_agg(jsonb_build_object('referenceHash',encode(sha256(convert_to(reference_id,'UTF8')),'hex'),'ledgerLinks',ledger_links) ORDER BY reference_id) FROM grants),'[]'),
 'operatorAudits',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'at',created_at,'sourceHash',encode(sha256(convert_to(details::text,'UTF8')),'hex')) ORDER BY id)
 FROM public.operator_audit_logs WHERE target_tenant_id=tenant AND action='credits.adjust' AND details->>'category'=cat),'[]'),
 'ledger',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'kind',entry_type,'amount',amount,'balanceAfter',balance_after,'at',created_at,'referenceHash',encode(sha256(convert_to(reference_id,'UTF8')),'hex')) ORDER BY id) FROM movements),'[]'),
 'attempts',coalesce((SELECT jsonb_agg((to_jsonb(a)-'invoiced')||jsonb_build_object('invoiced',invoiced::text) ORDER BY id) FROM valued a),'[]'),
 'expenseSummary',coalesce((SELECT jsonb_agg(to_jsonb(v) ORDER BY currency NULLS LAST) FROM (
 SELECT currency,sum(known_subtotal::numeric)::text known_subtotal,count(*) FILTER(WHERE total IS NULL) unknown_count,
 sum(total::numeric) FILTER(WHERE reported_usd IS NOT NULL)::text reported_total,
 count(*) FILTER(WHERE state<>'MATCHED') pending_review FROM valued GROUP BY currency) v),'[]'),
 'actualReconciledExpense',NULL,
 'creditExceptions',jsonb_build_object(
 'missingWallet',NOT EXISTS(SELECT FROM wallet),
 'missingReservation',(SELECT count(*) FROM runs WHERE reservations<>1),
 'terminalMismatch',(SELECT count(*) FROM runs WHERE CASE WHEN status IN ('processing','queued') THEN terminals<>0 ELSE terminals<>1 OR valid_terminals<>1 END),
 'incompleteEvidence',(SELECT count(*) FROM runs WHERE status IN ('succeeded','refused') AND NOT evidence),
 'orphanTerminal',(SELECT count(*) FROM events e WHERE kind IN ('run.failed','run.completed') AND NOT EXISTS(SELECT FROM runs WHERE id::text=e.details->>'runId')),
 'staleLeases',(SELECT count(*) FROM runs WHERE stale),
 'leaseMismatch',(SELECT count(*) FROM runs WHERE leased IS DISTINCT FROM (status='processing')),
 'grantLedgerMismatch',(SELECT count(*) FROM grants WHERE ledger_links<>1),
 'unlinkedPaymentLedger',(SELECT count(*) FROM movements m WHERE entry_type IN ('plan_allocation','credit_topup') AND NOT EXISTS(SELECT FROM grants WHERE reference_id=(CASE m.entry_type WHEN 'plan_allocation' THEN 'invoice:' ELSE 'checkout:' END)||m.reference_id)),
 'unkeyedOperatorAdjustments',(SELECT count(*) FROM movements WHERE entry_type='operator_adjustment' AND reference_id IS NULL)),
 'sandboxPayments',coalesce((SELECT jsonb_agg(jsonb_build_object('kind',kind,'outcome',outcome,'currency',currency,'minorUnits',amount_minor::text,
 'objectHash',encode(sha256(convert_to(object_id,'UTF8')),'hex'),'eventHash',encode(sha256(convert_to(event_id,'UTF8')),'hex'),
 'priceHash',encode(sha256(convert_to(evidence->>'price','UTF8')),'hex'),'periodStart',evidence->>'periodStart','periodEnd',evidence->>'periodEnd') ORDER BY event_id) FROM sandbox),'[]'),
 'invoiceSummary',coalesce((SELECT jsonb_agg(to_jsonb(i) ORDER BY currency,evidence_class,category) FROM
 (SELECT currency,evidence_class,category,sum(coalesce((allocations->>tenant::text)::numeric,amount))::text imported_amount,count(*) FILTER(WHERE attempt_id IS NULL) without_attempt FROM lines GROUP BY 1,2,3) i),'[]'),
 'invoiceLines',coalesce((SELECT jsonb_agg(jsonb_build_object('id',id,'vendor',vendor,'category',category,'sku',sku,'billingUnit',billing_unit,'invoicedModel',invoiced_model,'currency',currency,'amount',coalesce(allocations->>tenant::text,amount::text),'period',date_trunc('month',incurred_at),'incurredAt',incurred_at,'importedAt',created_at,'classification',evidence_class,'attempt',attempt_id,'corrects',corrects_id,'disputed',disputed,'sourceHash',source_hash,'billHash',encode(sha256(convert_to(bill_ref,'UTF8')),'hex'),'lineHash',encode(sha256(convert_to(line_ref,'UTF8')),'hex')) ORDER BY id) FROM lines),'[]'),
 'unallocatedByCurrency',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY currency,category,evidence_class) FROM
 (SELECT currency,category,evidence_class,sum(amount-coalesce((SELECT sum(value::numeric) FROM jsonb_each_text(allocations)),0))::text amount,count(*) lines FROM public.meter_invoice_lines WHERE account_scope=acct AND attempt_id IS NULL AND tenant_id IS NULL GROUP BY 1,2,3) p),'[]')
 ) INTO doc;
 digest:=encode(sha256(convert_to(doc::text,'UTF8')),'hex');
 SELECT * INTO previous FROM public.meter_recon_checkpoints WHERE tenant_id=tenant AND category=cat AND account_scope=acct
 ORDER BY captured_at DESC,id DESC LIMIT 1;
 IF previous.source_hash IS NOT DISTINCT FROM digest THEN
  saved:=previous;
  SELECT * INTO previous FROM public.meter_recon_checkpoints WHERE id=saved.previous_id;
 ELSE
  INSERT INTO public.meter_recon_checkpoints(tenant_id,category,account_scope,source_hash,payload,captured_at,cutoff,previous_id)
  VALUES(tenant,cat,acct,digest,doc,clock_timestamp(),pg_current_snapshot()::text,previous.id)
  ON CONFLICT DO NOTHING RETURNING * INTO saved;
  IF saved.id IS NULL THEN RAISE EXCEPTION 'Concurrent checkpoint' USING ERRCODE='40001'; END IF;
 END IF;
 INSERT INTO public.operator_audit_logs(operator_id,action,target_tenant_id,details) VALUES(actor_id::text,'meter_checkpoint.'||action_name,tenant,jsonb_build_object('checkpoint',saved.id,'hash',digest));
 IF jsonb_typeof(previous.payload->'wallet')='object' AND jsonb_typeof(doc->'wallet')='object' THEN
  SELECT sum(coalesce((doc->'wallet'->>k)::bigint,0)-coalesce((previous.payload->'wallet'->>k)::bigint,0))
  INTO recorded_delta FROM unnest(ARRAY['available','reserved','used']) k;
  SELECT coalesce(sum((m->>'amount')::bigint),0) INTO documented_delta FROM jsonb_array_elements(doc->'ledger') m
  WHERE m->>'kind' IN ('plan_allocation','credit_topup','operator_adjustment','refund')
  AND NOT EXISTS(SELECT FROM jsonb_array_elements(previous.payload->'ledger') old_m WHERE old_m->>'id'=m->>'id');
 END IF;
 RETURN jsonb_build_object('id',saved.id,'sourceHash',digest,'capturedAt',saved.captured_at,'cutoff',saved.cutoff,'sources',doc,'comparison',jsonb_build_object('previousHash',previous.source_hash,'inventoryChange',recorded_delta::text,
 'documentedFundingChange',documented_delta::text,'unexplainedUnits',(recorded_delta-documented_delta)::text));
END $$;
REVOKE ALL ON FUNCTION public.savoir_meter_checkpoint(uuid,uuid,text,text,text) FROM PUBLIC,savoir_runtime;
GRANT EXECUTE ON FUNCTION public.savoir_meter_checkpoint(uuid,uuid,text,text,text) TO savoir_operator;
