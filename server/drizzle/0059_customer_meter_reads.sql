-- Only this commercial projection is available to public-facing application code.
CREATE FUNCTION public.savoir_meter_public_plans() RETURNS TABLE (
 slug text, segment text, version integer, label text, price text, currency text, cadence text,
 cycles integer, credits integer, responses integer, pages integer, documents integer, scans integer,
 reviews integer, brands integer, seats integer, features jsonb, readiness jsonb
) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT DISTINCT ON (v.family_slug) v.family_slug,f.segment,v.version,v.tier,v.price_usd::text,'USD'::text,v.cadence,
 v.cycles,v.monitoring_credits,v.responses_if_equal_engines,v.crawl_pages,v.studio_documents,v.grader_scans,
 v.explicit_reviews,v.brands,v.seats,
 (SELECT jsonb_object_agg(k,val) FROM jsonb_each_text(v.cost_assumptions#>'{editor,features}') AS e(k,val)
 WHERE k=ANY(ARRAY['crawl','studio','grader','review','reporting','integrations','api','exports','retention','prioritySupport','whiteLabel','agencyRoles']) AND val IN ('included','planned','off')),
 (SELECT jsonb_object_agg(k,val) FROM jsonb_each_text(v.cost_assumptions#>'{editor,readiness}') AS e(k,val)
 WHERE k=ANY(ARRAY['crawl','studio','grader','review','reporting','integrations','api','exports','retention','prioritySupport','whiteLabel','agencyRoles']) AND val IN ('implemented','gated','missing'))
 FROM public.meter_plan_versions v JOIN public.meter_plan_families f ON f.slug=v.family_slug
 WHERE v.status='published' AND v.public_visibility
 AND EXISTS(SELECT 1 FROM public.meter_plan_decisions d WHERE d.version_id=v.id AND d.decision='approved')
 AND NOT EXISTS(SELECT 1 FROM public.meter_plan_decisions d WHERE d.version_id=v.id AND d.decision='archived')
 ORDER BY v.family_slug,v.version DESC
$$;
REVOKE ALL ON FUNCTION public.savoir_meter_public_plans() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_meter_public_plans() TO savoir_runtime;
--> statement-breakpoint
-- membership_self intentionally hides other users. Return only the owner's tenant count.
CREATE POLICY meter_seat_counter ON public.memberships FOR SELECT TO CURRENT_USER
 USING (tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid);
CREATE FUNCTION public.savoir_meter_seats() RETURNS bigint
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 SELECT count(*) FROM public.memberships m
 WHERE m.tenant_id=nullif(current_setting('app.tenant_id',true),'')::uuid
 AND EXISTS (SELECT 1 FROM public.memberships o WHERE o.tenant_id=m.tenant_id
 AND o.user_id=nullif(current_setting('app.user_id',true),'')::uuid AND o.role='owner')
$$;
REVOKE ALL ON FUNCTION public.savoir_meter_seats() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.savoir_meter_seats() TO savoir_runtime;
