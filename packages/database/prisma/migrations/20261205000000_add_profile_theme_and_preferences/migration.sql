-- Persist user themePreference, defaultJurisdictionId, predictiveSearchEnabled, and webEnrichmentEnabled on public.profiles.
-- Idempotent and preserves RLS deny-by-default on public.profiles.

ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS "theme_preference" TEXT NOT NULL DEFAULT 'light',
  ADD COLUMN IF NOT EXISTS "default_jurisdiction_id" TEXT NOT NULL DEFAULT 've-seniat',
  ADD COLUMN IF NOT EXISTS "predictive_search_enabled" BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS "web_enrichment_enabled" BOOLEAN NOT NULL DEFAULT true;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
