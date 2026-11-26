DROP POLICY membership_self ON public.memberships;
--> statement-breakpoint
CREATE POLICY membership_self ON public.memberships TO savoir_runtime
  USING (
    user_id = nullif(current_setting('app.user_id', true), '')::uuid
    AND tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
  );
--> statement-breakpoint
CREATE POLICY project_member_read ON public.projects
  FOR SELECT TO savoir_runtime
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = projects.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
DROP POLICY monitoring_prompts_owner ON public.monitoring_prompts;
CREATE POLICY monitoring_prompts_member_read ON public.monitoring_prompts
  FOR SELECT TO savoir_runtime
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = monitoring_prompts.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
DROP POLICY monitoring_runs_owner ON public.monitoring_runs;
CREATE POLICY monitoring_runs_member_read ON public.monitoring_runs
  FOR SELECT TO savoir_runtime
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = monitoring_runs.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
DROP POLICY monitoring_events_owner ON public.monitoring_events;
CREATE POLICY monitoring_events_member_read ON public.monitoring_events
  FOR SELECT TO savoir_runtime
  USING (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = monitoring_events.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
CREATE POLICY monitoring_events_member_insert ON public.monitoring_events
  FOR INSERT TO savoir_runtime
  WITH CHECK (
    tenant_id = nullif(current_setting('app.tenant_id', true), '')::uuid
    AND EXISTS (
      SELECT 1 FROM public.memberships m
      WHERE m.tenant_id = monitoring_events.tenant_id
        AND m.user_id = nullif(current_setting('app.user_id', true), '')::uuid
    )
  );
--> statement-breakpoint
GRANT INSERT ON public.monitoring_events TO savoir_runtime;
