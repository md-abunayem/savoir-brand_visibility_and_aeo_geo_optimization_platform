ALTER TABLE public.meter_permissions DROP CONSTRAINT meter_permissions_capability_check,
 ADD CHECK(capability IN ('catalog_editor','finance_approver','platform_admin','sandbox_merchant'));
CREATE TABLE public.meter_test_receipts (
 account text NOT NULL, event_id text NOT NULL, evidence jsonb NOT NULL,
 received_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(account,event_id)
);
CREATE TABLE public.meter_test_prices (
 account text NOT NULL, price text NOT NULL, version_id uuid REFERENCES public.meter_plan_versions(id) ON DELETE RESTRICT,
 source_event text NOT NULL, actor uuid NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account,price), FOREIGN KEY(account,source_event) REFERENCES public.meter_test_receipts(account,event_id)
);
CREATE TABLE public.meter_test_checkout_lines (
 account text NOT NULL,event_id text NOT NULL, actor uuid NOT NULL, evidence jsonb NOT NULL,recorded_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(account,event_id), FOREIGN KEY(account,event_id) REFERENCES public.meter_test_receipts(account,event_id)
);
ALTER TABLE public.meter_test_prices ADD CONSTRAINT meter_test_version_price UNIQUE NULLS NOT DISTINCT(account,version_id);
--> statement-breakpoint
DO $$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['meter_test_receipts','meter_test_prices','meter_test_checkout_lines'] LOOP
 EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY',t);
 EXECUTE format('ALTER TABLE public.%I FORCE ROW LEVEL SECURITY',t);
 EXECUTE format('CREATE POLICY meter_test_owner ON public.%I TO CURRENT_USER USING(true) WITH CHECK(true)',t);
 EXECUTE format('REVOKE ALL ON public.%I FROM PUBLIC,savoir_runtime,savoir_operator',t);
 END LOOP;
END $$;
CREATE FUNCTION public.savoir_protect_test_ledger() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Test payment evidence is immutable'; END $$;
CREATE TRIGGER immutable_lines BEFORE UPDATE OR DELETE ON public.meter_test_checkout_lines FOR EACH ROW EXECUTE FUNCTION public.savoir_protect_test_ledger();
CREATE TRIGGER immutable_receipt BEFORE UPDATE OR DELETE ON public.meter_test_receipts FOR EACH ROW EXECUTE FUNCTION public.savoir_protect_test_ledger();
CREATE TRIGGER immutable_mapping BEFORE INSERT OR UPDATE OR DELETE ON public.meter_test_prices FOR EACH ROW EXECUTE FUNCTION public.savoir_meter_decision_audit();
--> statement-breakpoint
CREATE FUNCTION public.savoir_record_test_event(e jsonb) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF coalesce(e->>'account','') !~ '^acct_[a-zA-Z0-9]+$' OR coalesce(e->>'event','') !~ '^evt_[a-zA-Z0-9_]+$'
 OR coalesce(e->>'hash','') !~ '^[a-f0-9]{64}$' THEN RAISE EXCEPTION 'Invalid test receipt'; END IF;
 INSERT INTO public.meter_test_receipts VALUES(e->>'account',e->>'event',e,now()) ON CONFLICT DO NOTHING;
 IF NOT EXISTS(SELECT FROM public.meter_test_receipts WHERE account=e->>'account' AND event_id=e->>'event' AND evidence=e)
 THEN RAISE EXCEPTION 'Conflicting test receipt'; END IF;
END $$;
REVOKE ALL ON FUNCTION public.savoir_record_test_event(jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_record_test_event(jsonb) TO savoir_runtime;
--> statement-breakpoint
CREATE FUNCTION public.savoir_map_test_price(actor_id uuid,acct text,price_id text,version_id_arg uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
DECLARE receipt public.meter_test_receipts%ROWTYPE; v public.meter_plan_versions%ROWTYPE;
 sku text:='topup_1000'; amount numeric:=5000; cadence text:='one_time'; version_tag text:='1';
BEGIN
 IF NOT EXISTS(SELECT FROM public.meter_permissions WHERE user_id=actor_id AND capability='sandbox_merchant') THEN RETURN false; END IF;
 IF version_id_arg IS NOT NULL THEN
 SELECT * INTO v FROM public.meter_plan_versions WHERE id=version_id_arg;
 IF NOT FOUND OR v.cadence='free_acquisition'
 OR EXISTS(SELECT FROM public.meter_plan_decisions WHERE version_id=v.id AND decision='archived') THEN RETURN false; END IF;
 sku:=v.family_slug; amount:=v.price_usd*100; cadence:=CASE WHEN v.cadence='monthly' THEN 'month' ELSE 'one_time' END; version_tag:=v.version::text;
 END IF;
 SELECT * INTO receipt FROM public.meter_test_receipts WHERE account=acct AND evidence->>'object'=price_id AND evidence->>'kind' LIKE 'price.%'
 ORDER BY (evidence->>'created')::bigint DESC,received_at DESC LIMIT 1;
 IF NOT FOUND OR NOT coalesce((receipt.evidence->>'kind' IN ('price.created','price.updated')
 AND receipt.evidence->>'product' ~ '^prod_[A-Za-z0-9_]+$' AND receipt.evidence->>'currency'='usd'
 AND receipt.evidence->>'active'='true' AND receipt.evidence->>'sku'=sku AND receipt.evidence->>'version'=version_tag
 AND receipt.evidence->>'cadence'=cadence AND (receipt.evidence->>'amount')::numeric=amount),false) THEN RETURN false; END IF;
 PERFORM set_config('savoir.operator_id',actor_id::text,true);
 INSERT INTO public.meter_test_prices(account,price,version_id,source_event,actor) VALUES(acct,price_id,version_id_arg,receipt.event_id,actor_id) ON CONFLICT DO NOTHING;
 RETURN EXISTS(SELECT FROM public.meter_test_prices WHERE account=acct AND price=price_id AND version_id IS NOT DISTINCT FROM version_id_arg);
END $$;
REVOKE ALL ON FUNCTION public.savoir_map_test_price(uuid,text,text,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_map_test_price(uuid,text,text,uuid) TO savoir_operator;
--> statement-breakpoint
CREATE FUNCTION public.savoir_attach_test_lines(merchant uuid,acct text,evt text,line jsonb)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 IF jsonb_typeof(line) IS DISTINCT FROM 'object' OR (line - ARRAY['price','product','quantity','lineAmount']) <> '{}'::jsonb
 OR coalesce(line->>'price','') !~ '^price_[a-zA-Z0-9_]+$' OR coalesce(line->>'product','') !~ '^prod_[a-zA-Z0-9_]+$'
 OR line->'quantity' IS DISTINCT FROM '1'::jsonb OR coalesce(line->>'lineAmount','') !~ '^[0-9]{1,16}$' THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT FROM public.meter_permissions WHERE user_id=merchant AND capability='sandbox_merchant')
 OR NOT EXISTS(SELECT FROM public.meter_test_receipts r WHERE r.account=acct AND r.event_id=evt AND r.evidence->>'kind' IN ('checkout.session.completed','checkout.session.async_payment_succeeded')
 AND r.evidence->>'price' IS NULL) THEN RETURN false; END IF;
 INSERT INTO public.meter_test_checkout_lines VALUES(acct,evt,merchant,line,now()) ON CONFLICT DO NOTHING;
 RETURN EXISTS(SELECT FROM public.meter_test_checkout_lines WHERE account=acct AND event_id=evt AND evidence=line);
END $$;
REVOKE ALL ON FUNCTION public.savoir_attach_test_lines(uuid,text,text,jsonb) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_attach_test_lines(uuid,text,text,jsonb) TO savoir_operator;
--> statement-breakpoint
-- Re-evaluate dependency joins on read. Invoice-before-link and reversal-before-payment
-- therefore converge without replaying a webhook or mutating the underlying receipts.
CREATE FUNCTION public.meter_test_reconciliation(test_account text) RETURNS TABLE (
 account text,event_id text,kind text,object_id text,created bigint,outcome text,currency text,amount_minor bigint,test_monitoring_units integer
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public SET jit=off AS $$
WITH events AS (
 SELECT r.account,r.event_id,r.evidence || coalesce(l.evidence,'{}'::jsonb) e, r.evidence->>'kind' kind,r.evidence->>'object' object_id,(r.evidence->>'created')::bigint created
 FROM public.meter_test_receipts r LEFT JOIN public.meter_test_checkout_lines l USING(account,event_id) WHERE r.account=$1
), classified AS (
 SELECT a.*,v.monitoring_credits,m.version_id, CASE
 WHEN a.object_id IS NULL THEN 'incomplete object'
 WHEN a.kind LIKE 'price.%' THEN CASE WHEN m.price IS NULL THEN 'price awaiting mapping' ELSE 'mapped price evidence' END
 WHEN a.kind LIKE 'refund.%' OR a.kind LIKE 'charge.dispute.%' OR a.kind='charge.refunded' THEN
 CASE WHEN EXISTS(SELECT FROM events p WHERE p.account=a.account AND p.e->>'paid'='true'
 AND (p.e->>'payment'=a.e->>'payment' OR p.e->>'charge'=a.e->>'charge' OR EXISTS(SELECT FROM events ch WHERE ch.account=a.account AND ch.kind='charge.succeeded' AND ch.object_id=a.e->>'charge' AND ch.e->>'payment'=p.e->>'payment'))) THEN 'reversal linked for review' ELSE 'reversal awaiting payment evidence' END
 WHEN a.kind LIKE 'customer.subscription.%' THEN 'subscription status evidence'
 WHEN a.kind LIKE 'checkout.session.%' AND a.e->>'mode'='subscription' THEN 'subscription link evidence'
 WHEN a.kind='invoice.payment_failed' OR a.e->>'paid'='false' THEN 'unpaid or observation only'
 WHEN a.kind NOT IN ('invoice.paid','checkout.session.completed','checkout.session.async_payment_succeeded') THEN 'observation only'
 WHEN m.price IS NULL OR EXISTS(SELECT FROM public.meter_plan_decisions d WHERE d.version_id=m.version_id AND d.decision='archived') THEN 'missing eligible price mapping'
 WHEN m.version_id IS NOT NULL AND NOT EXISTS(SELECT FROM public.meter_plan_decisions d WHERE d.version_id=m.version_id AND d.decision='approved') THEN 'awaiting plan approval'
 WHEN EXISTS(SELECT FROM events u WHERE u.account=a.account AND u.object_id=m.price AND u.kind LIKE 'price.%' AND u.created>=p.created AND u.created<=a.created AND (u.kind='price.deleted' OR u.e->>'active'='false')) THEN 'inactive price review'
 WHEN a.e->>'quantity' IS DISTINCT FROM '1' OR a.e->>'currency' IS DISTINCT FROM p.e->>'currency'
 OR a.e->>'amount' IS DISTINCT FROM p.e->>'amount' OR a.e->>'lineAmount' IS DISTINCT FROM p.e->>'amount'
 OR (a.e->>'product' IS NOT NULL AND a.e->>'product' IS DISTINCT FROM p.e->>'product')
 OR a.e->>'customer' IS NULL THEN 'incomplete or mismatched payment evidence'
 WHEN a.kind='invoice.paid' THEN CASE
 WHEN a.e->>'payment' IS NULL OR (a.e->>'periodStart') IS NULL OR (a.e->>'periodEnd') IS NULL OR (a.e->>'periodEnd')::bigint <= (a.e->>'periodStart')::bigint THEN 'incomplete invoice payment or period'
 WHEN p.e->>'cadence'<>'month' OR coalesce(a.e->>'reason','') NOT IN ('subscription_create','subscription_cycle') THEN 'invoice policy review'
 WHEN EXISTS(SELECT FROM events s WHERE s.account=a.account AND s.e->>'subscription'=a.e->>'subscription'
 AND (s.kind='customer.subscription.deleted' OR (s.kind='customer.subscription.updated' AND s.e->>'status'='canceled'))) THEN 'canceled subscription review'
 WHEN (SELECT count(DISTINCT l.e->>'tenant') FROM events l WHERE l.account=a.account AND l.kind='checkout.session.completed'
 AND l.e->>'mode'='subscription' AND l.e->>'subscription'=a.e->>'subscription')<>1 THEN 'awaiting unambiguous subscription link'
 WHEN NOT EXISTS(SELECT FROM events l WHERE l.account=a.account AND l.kind='checkout.session.completed'
 AND l.e->>'mode'='subscription' AND l.e->>'subscription'=a.e->>'subscription' AND l.e->>'tenant' IS NOT NULL
 AND l.e->>'customer'=a.e->>'customer') THEN 'subscription customer mismatch'
 WHEN EXISTS(SELECT FROM events l JOIN events other ON other.account=l.account AND other.e->>'tenant'=l.e->>'tenant' AND other.e->>'subscription'<>l.e->>'subscription'
 WHERE l.account=a.account AND l.kind='checkout.session.completed' AND other.kind=l.kind AND l.e->>'subscription'=a.e->>'subscription'
 AND l.e->>'mode'='subscription' AND other.e->>'mode'='subscription') THEN 'subscription replacement review'
 ELSE 'matched' END
 WHEN a.e->>'mode'='payment' AND p.e->>'cadence'='one_time' AND a.e->>'payment' IS NOT NULL AND a.e->>'tenant' IS NOT NULL THEN 'matched'
 ELSE 'incomplete checkout evidence' END status
 FROM events a LEFT JOIN public.meter_test_prices m ON m.account=a.account AND m.price=a.e->>'price'
 LEFT JOIN events p ON p.account=m.account AND p.event_id=m.source_event
 LEFT JOIN public.meter_plan_versions v ON v.id=m.version_id
), ranked AS (
 SELECT *,row_number() OVER(PARTITION BY account,status,object_id ORDER BY created,event_id) object_ordinal,
 row_number() OVER(PARTITION BY account,status,e->>'payment' ORDER BY (kind='invoice.paid') DESC,created,event_id) payment_ordinal
 FROM classified
) SELECT account,event_id,kind,object_id,created,CASE WHEN status='matched' AND (object_ordinal>1 OR payment_ordinal>1) THEN 'duplicate financial object' ELSE status END outcome, e->>'currency' currency,(e->>'amount')::bigint amount_minor,
 CASE WHEN status='matched' AND object_ordinal=1 AND payment_ordinal=1 THEN coalesce(monitoring_credits,1000) END test_monitoring_units FROM ranked
$$;
REVOKE ALL ON FUNCTION public.meter_test_reconciliation(text) FROM PUBLIC,savoir_runtime;
GRANT EXECUTE ON FUNCTION public.meter_test_reconciliation(text) TO savoir_operator;
