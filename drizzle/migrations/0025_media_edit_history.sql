CREATE TABLE public.media_edit_history (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_id uuid NOT NULL REFERENCES public.media(id) ON DELETE CASCADE,
  changed_by uuid,
  field text NOT NULL,
  previous_value text,
  new_value text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX media_edit_history_media_idx ON public.media_edit_history(media_id, created_at DESC);
GRANT SELECT ON public.media_edit_history TO authenticated;
GRANT ALL ON public.media_edit_history TO service_role;
ALTER TABLE public.media_edit_history ENABLE ROW LEVEL SECURITY;
CREATE POLICY "media history team read" ON public.media_edit_history FOR SELECT TO authenticated USING (true);

CREATE OR REPLACE FUNCTION public.log_media_edit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.description IS DISTINCT FROM OLD.description THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'description', OLD.description, NEW.description);
  END IF;
  IF NEW.alt_text IS DISTINCT FROM OLD.alt_text THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'alt_text', OLD.alt_text, NEW.alt_text);
  END IF;
  IF NEW.tags IS DISTINCT FROM OLD.tags THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'tags', array_to_string(OLD.tags, ', '), array_to_string(NEW.tags, ', '));
  END IF;
  IF NEW.visibility IS DISTINCT FROM OLD.visibility THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'visibility', OLD.visibility, NEW.visibility);
  END IF;
  IF NEW.category IS DISTINCT FROM OLD.category THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'category', OLD.category, NEW.category);
  END IF;
  IF NEW.is_archived IS DISTINCT FROM OLD.is_archived THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'archived', OLD.is_archived::text, NEW.is_archived::text);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_media_edit() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER media_edit_history_trg AFTER UPDATE ON public.media
FOR EACH ROW EXECUTE FUNCTION public.log_media_edit();