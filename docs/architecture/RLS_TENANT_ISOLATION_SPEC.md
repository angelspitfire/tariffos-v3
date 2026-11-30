# Especificación Técnica: Aislamiento Multi-Tenant con Prisma 7 + Supavisor + PostgreSQL RLS

- **Estado:** Propuesta técnica (`P0` en [ARCHITECTURE_SUGGESTIONS.md](./ARCHITECTURE_SUGGESTIONS.md))
- **Alcance:** `@tariffos/database`, `apps/web`, `@tariffos/agent`, Inngest v4

---

## 1. Problema y Trampas Clásicas

En un entorno con **Prisma 7 (`@prisma/adapter-pg`)**, **Supabase Supavisor (Transaction Mode `:6543`)** y **PostgreSQL + `pgvector`**:

1. **Inyección de `where: { tenantId }` solo en capa de aplicación:**
   - Falla silenciosamente en relaciones anidadas (`include` / `select`) si algún modelo hijo no repite el filtro, y deja expuestas las consultas vectoriales crudas (`$queryRaw` sobre `pgvector`).
2. **`SET app.current_tenant` a nivel de sesión:**
   - En Supavisor (Transaction Mode), las conexiones del pool se reciclan entre distintos requests, filtrando variables de sesión de un cliente a otro si no se usan variables **locales de transacción** (`SET LOCAL` / `set_config(..., true)`).
3. **Rol privilegiado en conexiones de servidor:**
   - El rol `postgres` de Supabase tiene `BYPASSRLS` activo por defecto; mientras Prisma se conecte como `postgres` sin cambiar de rol en la transacción, las 44 políticas RLS de Postgres son ignoradas.

---

## 2. Arquitectura de Acceso en `@tariffos/database`

Regla principal: **no exportar una instancia global de `prisma` sin ámbito** hacia `apps/web` ni `@tariffos/agent`. Exponer dos factorías explícitas:

- **`db.forTenant(tenantId)`:** Uso obligatorio en rutas de workspace, `/api/classify-stream`, `/api/batch` y steps por cliente en Inngest.
- **`db.forSystem()`:** Uso restringido exclusivamente para migraciones, ingesta global (`NationalTariff`, `LegalKnowledgeChunk` públicos), tasas BCV o webhooks globales antes de resolver el tenant (protegido por regla de `oxlint` en rutas de usuario).

---

## 3. Preparación en PostgreSQL (Rol `NOBYPASSRLS`)

> [!IMPORTANT]
> **Adaptación a las convenciones de este repositorio:**
> - Los tests y guardrails existentes (`packages/database/src/__tests__/rls.test.ts` y `db-guardrails.test.ts`) estandarizan el GUC **`app.current_tenant`** (no `app.current_tenant_id`).
> - Toda cláusula `CREATE POLICY` debe incluir explícitamente **`TO <role>`** (regla `check:db`).

```sql
-- 1. Rol dedicado para la aplicación que SÍ respeta RLS (sin BYPASSRLS)
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'tariffos_app') THEN
    CREATE ROLE tariffos_app NOLOGIN NOBYPASSRLS;
  END IF;
END
$$;

GRANT USAGE ON SCHEMA public TO tariffos_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tariffos_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO tariffos_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tariffos_app;

-- Permitir que el usuario del pooler cambie a tariffos_app dentro de transacciones
GRANT tariffos_app TO postgres;

-- 2. Helper estable para políticas RLS
CREATE OR REPLACE FUNCTION public.current_tenant_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT NULLIF(current_setting('app.current_tenant', true), '')::uuid;
$$;
```

Ejemplo de política RLS compatible con acceso directo Supabase (Realtime/Storage) y Prisma (`tariffos_app`):

```sql
CREATE POLICY tenant_isolation_policy ON "Dossier"
  TO authenticated, tariffos_app
  USING (
    "tenantId" = COALESCE(
      public.current_tenant_id(),
      (auth.jwt() ->> 'tenant_id')::uuid
    )
  )
  WITH CHECK (
    "tenantId" = COALESCE(
      public.current_tenant_id(),
      (auth.jwt() ->> 'tenant_id')::uuid
    )
  );
```

---

## 4. Diseño de Implementación en `packages/database/src/`

### 4.1. `tenant-models.ts`
Define explícitamente los modelos globales del sistema para no inyectarles `tenantId` en el ORM (ej. `NationalTariff`, `BcvExchangeRate`, `SystemAuditLog`, etc.).

### 4.2. `client.ts` (Defensa en Profundidad en 2 Capas)
- **Pool único (Singleton):** `pg.Pool` apuntando a `DATABASE_URL` en **Supavisor Transaction Mode (`:6543`)** en producción (`:5432` solo para migraciones).
- **Capa 1 (ORM via `Prisma.$extends`):**
  - Auto-inyecta `tenantId` en `where` / `data` para `findFirst`, `findMany`, `count`, `aggregate`, `groupBy`, `create`, `createMany`, `update`, `updateMany`, `delete`, `deleteMany`, `upsert`.
  - **Nota sobre `findUnique`:** No inyectar `tenantId` en `where` de `findUnique` salvo en modelos con `@@unique([id, tenantId])`, dejando que la Capa 2 (RLS en Postgres) devuelva `null` si el `id` pertenece a otro tenant.
- **Capa 2 (DB/RLS transaccional):**
  - Envuelve la operación en transacción ejecutando `SET LOCAL ROLE tariffos_app` y `SELECT set_config('app.current_tenant', tenantId, true)`.
  - Para llamadas anidadas dentro de `$tenantTransaction`, propagar el `tx` activo vía `AsyncLocalStorage` (evitando abrir transacciones anidadas o mezclar `query(nextArgs)` fuera de `tx`).
- **Helpers dedicados:**
  - `$tenantQueryRaw(sql)` para búsquedas vectoriales `pgvector` sobre `ProductMaster` o chunks privados bajo RLS.
  - `$tenantTransaction(fn)` para transacciones interactivas multi-paso bajo el mismo contexto RLS.

---

## 5. Verificación y Cierre (`pnpm check:db` + `oxlint`)

1. **Regla `oxlint`:** Prohibir importar `db.forSystem()` dentro de rutas de usuario/workspace en `apps/web/src/app/api/**` (excepto whitelist explícita de crons/ingesta global).
2. **Test de humo cruzado (Vitest / `rls.test.ts`):**
   - Crear `Tenant A` y `Tenant B`.
   - Insertar un `ProductMaster` con `db.forTenant(tenantA)`.
   - Ejecutar `db.forTenant(tenantB).productMaster.findMany()` (sin `where`) y `db.forTenant(tenantB).$tenantQueryRaw(...)` sobre `"ProductMaster"`.
   - Confirmar que ambos devuelven `[]`.
3. **Gate live:** Ejecutar `pnpm check:db` y Supabase `get_advisors` tras aplicar la migración SQL.
