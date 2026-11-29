-- Dedicated non-bypass application role for Prisma db.forTenant(tenantId)
-- Enables defense-in-depth: Prisma Client Extension (Capa 1) + Postgres RLS (Capa 2).
-- Idempotent and compatible with Supavisor Transaction Mode (:6543).

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'tariffos_app') THEN
    CREATE ROLE tariffos_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO tariffos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tariffos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tariffos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tariffos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO tariffos_app;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_namespace WHERE nspname = 'filings') THEN
    GRANT USAGE ON SCHEMA filings TO tariffos_app;
    GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA filings TO tariffos_app;
    GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA filings TO tariffos_app;
  END IF;
END
$$;

-- Allow the pooler/current role to switch into tariffos_app via SET LOCAL ROLE inside transactions
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'postgres') THEN
    GRANT tariffos_app TO postgres;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticator') THEN
    GRANT tariffos_app TO authenticator;
  END IF;
END
$$;

-- Stable helper returning the transaction-scoped tenant id (TEXT / cuid)
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS text
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_tenant', true), '');
$$;

-- Tenant-scoped RLS policies for tariffos_app (column names match schema.prisma @map)
-- Accepts both Prisma transaction-local context (public.current_tenant_id())
-- and native Supabase JWT claim (auth.jwt() ->> 'tenant_id') via COALESCE.
-- Tables with column "tenant_id"
DO $$
DECLARE
  tbl text;
  tenant_expr text := $expr$COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id'))$expr$;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Membership',
    'Invitation',
    'ClassificationSession',
    'ChatMessage',
    'ProductMaster',
    'DecisionArtifact',
    'FileMetadata',
    'BatchJob',
    'BatchJobItem',
    'LangGraphCheckpoint',
    'LangGraphCheckpointWrite',
    'filing_status_events',
    'FilingLine',
    'dashboard_indicators'
  ]
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "tariffos_app_tenant_isolation" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "tariffos_app_tenant_isolation" ON public.%I TO tariffos_app USING (tenant_id = %s) WITH CHECK (tenant_id = %s)',
        tbl, tenant_expr, tenant_expr
      );
    END IF;
  END LOOP;
END
$$;

-- CustomClassificationRule: tenant rows + read-only GLOBAL fallback rules
DO $$
DECLARE
  tenant_expr text := $expr$COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id'))$expr$;
BEGIN
  IF to_regclass('public."CustomClassificationRule"') IS NOT NULL THEN
    DROP POLICY IF EXISTS "tariffos_app_tenant_isolation" ON public."CustomClassificationRule";
    DROP POLICY IF EXISTS "tariffos_app_custom_rule_select" ON public."CustomClassificationRule";
    DROP POLICY IF EXISTS "tariffos_app_custom_rule_write" ON public."CustomClassificationRule";
    EXECUTE format(
      'CREATE POLICY "tariffos_app_custom_rule_select" ON public."CustomClassificationRule" FOR SELECT TO tariffos_app USING (tenant_id = %s OR tenant_id = ''GLOBAL'')',
      tenant_expr
    );
    EXECUTE format(
      'CREATE POLICY "tariffos_app_custom_rule_write" ON public."CustomClassificationRule" FOR ALL TO tariffos_app USING (tenant_id = %s) WITH CHECK (tenant_id = %s)',
      tenant_expr, tenant_expr
    );
  END IF;
END
$$;

-- Tables with camelCase column "tenantId"
DO $$
DECLARE
  tbl text;
  tenant_expr text := $expr$COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id'))$expr$;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'UsageRecord',
    'AgentSession',
    'BillingPeriod',
    'Payment'
  ]
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "tariffos_app_tenant_isolation" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "tariffos_app_tenant_isolation" ON public.%I TO tariffos_app USING ("tenantId" = %s) WITH CHECK ("tenantId" = %s)',
        tbl, tenant_expr, tenant_expr
      );
    END IF;
  END LOOP;
END
$$;

-- Tables with column "organization_id"
DO $$
DECLARE
  tbl text;
  tenant_expr text := $expr$COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id'))$expr$;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'clients',
    'filings'
  ]
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "tariffos_app_tenant_isolation" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "tariffos_app_tenant_isolation" ON public.%I TO tariffos_app USING (organization_id = %s) WITH CHECK (organization_id = %s)',
        tbl, tenant_expr, tenant_expr
      );
    END IF;
  END LOOP;
END
$$;

-- Tenant row itself: tariffos_app can only read/update its own Tenant row
DROP POLICY IF EXISTS "tariffos_app_tenant_self" ON public."Tenant";
CREATE POLICY "tariffos_app_tenant_self" ON public."Tenant"
  TO tariffos_app
  USING (id = COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id')))
  WITH CHECK (id = COALESCE((select public.current_tenant_id()), ((select auth.jwt()) ->> 'tenant_id')));

-- Global read-only catalog / reference tables accessible inside tenant transactions
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'Country',
    'Plan',
    'NationalTariff',
    'TariffExemptionRule',
    'TariffNodeEmbedding',
    'ExchangeRate',
    'TradeAgreement',
    'LegalKnowledgeParent',
    'LegalKnowledgeChunk',
    'GlobalLegalResource',
    'LegalDocumentChunk',
    'PermitType',
    'HsPermitRequirement',
    'SystemSetting'
  ]
  LOOP
    IF to_regclass(format('public.%I', tbl)) IS NOT NULL THEN
      EXECUTE format('DROP POLICY IF EXISTS "tariffos_app_global_read" ON public.%I', tbl);
      EXECUTE format(
        'CREATE POLICY "tariffos_app_global_read" ON public.%I FOR SELECT TO tariffos_app USING (true)',
        tbl
      );
    END IF;
  END LOOP;
END
$$;
