import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { checkPrismaSchema, checkSqlMigration } from '../db-guardrails.mjs';

describe('checkPrismaSchema', () => {
  it('flags duplicate indexes and unindexed foreign keys', () => {
    const schema = [
      'model Filing {',
      '  id       String @id',
      '  tenantId String',
      '  tenant   Tenant @relation(fields: [tenantId], references: [id])',
      '  userId   String',
      '  user     User   @relation(fields: [userId], references: [id])',
      '',
      '  @@index([tenantId])',
      '  @@index([tenantId])',
      '}',
    ].join('\n');
    const issues = checkPrismaSchema(schema);
    assert.equal(issues.length, 2);
    assert.deepEqual(
      issues.map((i) => i.code).sort(),
      ['duplicate_index', 'unindexed_fk'],
    );
  });
});

describe('checkSqlMigration', () => {
  it('requires RLS on new tables and explicit TO <role> + wrapped initplan in policies', () => {
    const badSql = `
      CREATE TABLE public.invoices (id uuid PRIMARY KEY);
      CREATE POLICY "bad_policy" ON public.invoices
        FOR SELECT
        USING (tenant_id = current_setting('app.current_tenant', true)::uuid);
    `;
    const issues = checkSqlMigration(badSql, '001.sql');
    const codes = issues.map((i) => i.code).sort();
    assert.deepEqual(codes, ['missing_rls', 'policy_missing_to', 'policy_unwrapped_initplan']);
  });

  it('allows multiline (SELECT current_setting(...)) and (SELECT auth.uid()) inside CREATE POLICY', () => {
    const goodSql = `
      CREATE TABLE public.invoices (id uuid PRIMARY KEY);
      ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;
      CREATE POLICY "tenant_select" ON public.invoices
        FOR SELECT
        TO authenticated
        USING (
          tenant_id = (
            SELECT current_setting('app.current_tenant', true)::uuid
          )
          AND user_id = (
            SELECT auth.uid()
          )
        );
    `;
    const issues = checkSqlMigration(goodSql, '002.sql');
    assert.deepEqual(issues, []);
  });

  it('flags GRANT TO anon and SECURITY DEFINER functions in public', () => {
    const badSql = `
      GRANT SELECT ON public.invoices TO anon;
      CREATE FUNCTION public.leak() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT 1; $$;
    `;
    const issues = checkSqlMigration(badSql, '003.sql');
    assert.deepEqual(
      issues.map((i) => i.code).sort(),
      ['grant_to_anon', 'security_definer_public'],
    );
  });
});
