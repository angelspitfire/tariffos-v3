-- Agency-wide sealing approval policy on Tenant and personal autoOpenCanvas preference on profiles.
-- Idempotent and preserves RLS deny-by-default on public tables.

ALTER TABLE public."Tenant"
  ADD COLUMN IF NOT EXISTS "approval_workflow_mode" TEXT NOT NULL DEFAULT 'agent_decides';

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS "auto_open_canvas" BOOLEAN NOT NULL DEFAULT true;

-- Backfill Tenant.approval_workflow_mode from an active OWNER or Capacitado Aduanero (REVIEWER/BROKER) profile when customized.
UPDATE public."Tenant" t
SET "approval_workflow_mode" = p."approval_workflow_mode"
FROM public."Membership" m
JOIN public.profiles p ON p.id = m."user_id"
WHERE m."tenant_id" = t.id
  AND UPPER(m.role) IN ('OWNER', 'REVIEWER', 'BROKER')
  AND p."approval_workflow_mode" IN ('agent_decides', 'direct_seal', 'always_review')
  AND t."approval_workflow_mode" = 'agent_decides';

ALTER TABLE public."Tenant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
