-- 20260611000001_legal_docs.sql
-- Terms & Legal document library — lawyer-provided legal docs (21 docs ×
-- en/zh), shown to users in SettingsPage → Support → Terms & Legal and at
-- /legal/:slug. Admin-editable via AdminDashboard ?tab=help (Legal Docs
-- section), mirroring the help_articles pattern.
--
-- slug is the stable reference key other pages link by (e.g.
-- <LegalDocLink slug="privacy-policy">). en/zh variants of the same
-- document share a slug and differ by lang — UNIQUE (slug, lang).
-- doc_no is the lawyer's numbering (01–22, 20 unassigned) used for
-- ordering; kept separate from slug so renumbering never breaks links.

BEGIN;

CREATE TABLE IF NOT EXISTS public.legal_docs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug         text NOT NULL,             -- e.g. 'terms-of-service'
  lang         text NOT NULL CHECK (lang IN ('en', 'zh')),
  doc_no       integer NOT NULL DEFAULT 0,   -- lawyer's doc numbering, ordering
  title        text NOT NULL,
  body         text NOT NULL,             -- markdown
  published    boolean NOT NULL DEFAULT true,
  created_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by   uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug, lang)
);

CREATE INDEX IF NOT EXISTS legal_docs_order_idx
  ON public.legal_docs (doc_no, slug);

CREATE INDEX IF NOT EXISTS legal_docs_published_idx
  ON public.legal_docs (published)
  WHERE published = true;

-- updated_at auto-touch trigger
CREATE OR REPLACE FUNCTION public.legal_docs_set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS legal_docs_updated_at ON public.legal_docs;
CREATE TRIGGER legal_docs_updated_at
  BEFORE UPDATE ON public.legal_docs
  FOR EACH ROW EXECUTE FUNCTION public.legal_docs_set_updated_at();

-- ── RLS ──
-- Public can read published docs; admin writes go through worker
-- endpoints using SUPABASE_SERVICE_ROLE_KEY (bypasses RLS). No INSERT/
-- UPDATE/DELETE policy = denied for direct PostgREST writes.
ALTER TABLE public.legal_docs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "legal_docs_read_published" ON public.legal_docs;
CREATE POLICY "legal_docs_read_published"
  ON public.legal_docs
  FOR SELECT
  USING (published = true);

GRANT SELECT ON public.legal_docs TO anon, authenticated;

COMMIT;
