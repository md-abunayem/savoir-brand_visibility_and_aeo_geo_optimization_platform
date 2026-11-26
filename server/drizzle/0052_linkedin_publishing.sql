ALTER TABLE public.publishing_deliveries DROP CONSTRAINT publishing_deliveries_platform_check;
--> statement-breakpoint
ALTER TABLE public.publishing_deliveries ADD CONSTRAINT publishing_deliveries_platform_check CHECK (platform IN ('facebook','instagram','linkedin','x','tiktok','youtube','wordpress'));
