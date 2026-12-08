-- Lets the seed script delete suspensions. It clears store_suspension before
-- store, but 010_store_suspensions.sql did not grant delete. Run once in the
-- Supabase SQL editor, after 010. It only adds a permission, so it is safe to
-- run before the code that uses it is merged.

grant delete on store_suspension to service_role;
