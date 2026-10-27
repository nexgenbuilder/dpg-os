CREATE OR REPLACE FUNCTION public.log_media_filename_edit()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.filename IS DISTINCT FROM OLD.filename THEN
    INSERT INTO public.media_edit_history(media_id, changed_by, field, previous_value, new_value) VALUES (NEW.id, auth.uid(), 'filename', OLD.filename, NEW.filename);
  END IF;
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.log_media_filename_edit() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER media_filename_history_trg AFTER UPDATE OF filename ON public.media
FOR EACH ROW EXECUTE FUNCTION public.log_media_filename_edit();