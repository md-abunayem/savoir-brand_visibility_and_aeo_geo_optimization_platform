BEGIN;
DO $$ BEGIN
 IF (SELECT max(created_at) FROM drizzle.__drizzle_migrations) IS DISTINCT FROM 1794807771711 THEN
 RAISE EXCEPTION 'Roll back later migrations first'; END IF;
END $$;
DROP FUNCTION public.savoir_meter_public_plans(), public.savoir_meter_seats();
DROP POLICY meter_seat_counter ON public.memberships;
DELETE FROM drizzle.__drizzle_migrations WHERE created_at=1794807771711;
COMMIT;
