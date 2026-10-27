CREATE TABLE public.estimate_open_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  version_id uuid NOT NULL REFERENCES public.estimate_versions(id) ON DELETE CASCADE,
  scope_id uuid REFERENCES public.estimate_scopes(id) ON DELETE SET NULL,
  question text NOT NULL CHECK (char_length(question) BETWEEN 1 AND 500),
  answer text CHECK (answer IS NULL OR char_length(answer) <= 2000),
  status text NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN','ANSWERED','DISMISSED')),
  blocks_pricing boolean NOT NULL DEFAULT false,
  source text NOT NULL DEFAULT 'PERSON' CHECK (source IN ('PERSON','AI')),
  created_by uuid DEFAULT auth.uid(),
  answered_by uuid,
  answered_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX estimate_open_questions_version_idx ON public.estimate_open_questions(version_id, status);
GRANT SELECT, INSERT, UPDATE ON public.estimate_open_questions TO authenticated;
GRANT ALL ON public.estimate_open_questions TO service_role;
ALTER TABLE public.estimate_open_questions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "open questions readable" ON public.estimate_open_questions FOR SELECT TO authenticated USING (true);
CREATE POLICY "open questions insert" ON public.estimate_open_questions FOR INSERT TO authenticated WITH CHECK (public.can_write('estimating'));
CREATE POLICY "open questions update" ON public.estimate_open_questions FOR UPDATE TO authenticated USING (public.can_write('estimating')) WITH CHECK (public.can_write('estimating'));
CREATE TRIGGER estimate_open_questions_updated BEFORE UPDATE ON public.estimate_open_questions FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();