-- Disposable prototype. No application caller or migration installs this schema.
DO $$ BEGIN
 IF current_database() !~ '^savoir_test_[a-f0-9]{32}$' THEN
   RAISE EXCEPTION 'Disposable database required';
 END IF;
END $$;
CREATE SCHEMA adjustment_fixture;
REVOKE ALL ON SCHEMA adjustment_fixture FROM PUBLIC;
GRANT USAGE ON SCHEMA adjustment_fixture TO savoir_operator;
CREATE TABLE adjustment_fixture.receipts (
 operator_id uuid NOT NULL, command_id uuid NOT NULL, tenant_id uuid NOT NULL,
 category text NOT NULL, amount integer NOT NULL, reason text NOT NULL,
 balance_after integer, PRIMARY KEY(operator_id,command_id)
);
CREATE FUNCTION adjustment_fixture.adjust(actor uuid, command uuid, tenant uuid,
 category_name text, delta integer, justification text, ip text) RETURNS integer
 LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $$
DECLARE prior adjustment_fixture.receipts%ROWTYPE; balance integer;
BEGIN
 INSERT INTO adjustment_fixture.receipts(operator_id,command_id,tenant_id,category,amount,reason)
 VALUES(actor,command,tenant,category_name,delta,btrim(justification))
 ON CONFLICT (operator_id,command_id) DO NOTHING;
 IF NOT FOUND THEN
   SELECT * INTO STRICT prior FROM adjustment_fixture.receipts
     WHERE operator_id=actor AND command_id=command;
   IF (prior.tenant_id,prior.category,prior.amount,prior.reason)
      IS DISTINCT FROM (tenant,category_name,delta,btrim(justification)) THEN
     RAISE EXCEPTION 'COMMAND_CONFLICT';
   END IF;
   RETURN prior.balance_after;
 END IF;
 balance := public.savoir_operator_adjust_credits(actor,tenant,category_name,delta,justification,ip);
 UPDATE adjustment_fixture.receipts SET balance_after=balance WHERE operator_id=actor AND command_id=command;
 RETURN balance;
END $$;
REVOKE ALL ON FUNCTION adjustment_fixture.adjust(uuid,uuid,uuid,text,integer,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION adjustment_fixture.adjust(uuid,uuid,uuid,text,integer,text,text) TO savoir_operator;
