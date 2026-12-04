ALTER TABLE public.media ADD COLUMN IF NOT EXISTS content_sha256 text;
CREATE INDEX IF NOT EXISTS media_content_sha256_idx ON public.media (content_sha256) WHERE content_sha256 IS NOT NULL;