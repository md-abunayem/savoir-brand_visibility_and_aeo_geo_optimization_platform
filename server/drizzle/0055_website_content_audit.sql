CREATE FUNCTION public.savoir_website_content_audit() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, public AS $$
DECLARE actor text; item_id uuid;
BEGIN
  actor := current_setting('savoir.operator_id', true);
  IF actor IS NULL OR actor !~ '^[0-9a-fA-F-]{36}$' THEN
    RAISE EXCEPTION 'Authenticated operator required' USING ERRCODE = '42501';
  END IF;
  item_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.id ELSE NEW.id END;
  INSERT INTO public.operator_audit_logs(operator_id, action, details)
  VALUES (actor, 'website_content.' || lower(TG_OP), jsonb_build_object('contentId', item_id));
  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
REVOKE ALL ON FUNCTION public.savoir_website_content_audit() FROM PUBLIC;
CREATE TRIGGER website_content_audit AFTER INSERT OR UPDATE OR DELETE ON public.website_content
FOR EACH ROW EXECUTE FUNCTION public.savoir_website_content_audit();
