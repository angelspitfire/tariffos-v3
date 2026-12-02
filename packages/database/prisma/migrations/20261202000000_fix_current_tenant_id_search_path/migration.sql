-- Lock search_path on public.current_tenant_id() to resolve Supabase
-- security advisor lint 0011_function_search_path_mutable.
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT NULLIF(pg_catalog.current_setting('app.current_tenant', true), '');
$$;
