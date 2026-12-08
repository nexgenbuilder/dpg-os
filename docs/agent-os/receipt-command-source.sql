-- Candidate owner-only receipt triage; same metadata-only snapshot query as migration 0062.
-- Never impersonate auth.uid(), disclose private draft payloads or trigger recognition.
CREATE FUNCTION dpg_agent_private.read_receipt_command_source(p_key uuid,p_digest text,_start date,_end date)
 RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE result jsonb; n bigint;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['finance.read']) IS NULL THEN RETURN NULL; END IF;
 IF _start IS NULL OR _end IS NULL OR NOT isfinite(_start) OR NOT isfinite(_end) OR _end-_start NOT BETWEEN 0 AND 30 THEN RAISE EXCEPTION 'Choose a 1–31 day activity range'; END IF;
 WITH open_drafts AS (
  SELECT d.* FROM public.expense_receipt_drafts d
  WHERE NOT d.archived AND NOT EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.expense_id=d.id OR r.sha256=d.source_sha256)
  ORDER BY d.updated_at,d.id LIMIT 2001
 ), reviewed AS (
  SELECT d.id,d.owner_id AS employee_id,coalesce(nullif(btrim(p.full_name),''),'Team member') AS employee_name,
   coalesce(p.is_active,false) AS employee_active,d.created_at,d.updated_at,d.attribution_chosen,
   EXISTS(SELECT 1 FROM storage.objects o WHERE o.bucket_id='expense-receipts'
    AND o.name=d.owner_id::text||'/'||d.id::text||'/'||d.source_sha256||
    CASE d.source_mime WHEN 'image/jpeg' THEN '.jpg' WHEN 'image/png' THEN '.png' WHEN 'application/pdf' THEN '.pdf' ELSE '.webp' END) AS original_retained,
   d.review='{"vendor":null,"date":null,"receiptNumber":null,"currency":null,"items":[{"description":"","sku":null,"quantity":null,"unit":null,"unitPrice":null,"lineTotal":null}],"subtotal":null,"tax":null,"discount":null,"otherCharges":null,"total":null,"warnings":[]}'::jsonb AS blank,
   NOT coalesce(
    nullif(btrim(d.review->>'vendor'),'') IS NOT NULL
    AND coalesce(d.review->>'date','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    AND d.review->>'currency'='USD'
    AND d.review->'warnings'='[]'::jsonb
    AND line_stats.n BETWEEN 1 AND 200 AND line_stats.all_valid
    AND amounts.total>0 AND amounts.discount>=0
    AND (d.review->>'subtotal' IS NULL OR amounts.subtotal=line_stats.line_sum)
    AND line_stats.line_sum+amounts.tax-amounts.discount+amounts.other=amounts.total
   ,false) AS review_issue,
   (SELECT count(*) FROM public.receipt_recognition_attempts a WHERE a.draft_id=d.id) AS attempts
  FROM open_drafts d LEFT JOIN public.profiles p ON p.id=d.owner_id
  CROSS JOIN LATERAL (
   SELECT count(*) AS n,
    bool_and(nullif(btrim(i->>'description'),'') IS NOT NULL AND coalesce(i->>'lineTotal','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$') AS all_valid,
    sum(CASE WHEN coalesce(i->>'lineTotal','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (i->>'lineTotal')::numeric END) AS line_sum
   FROM jsonb_array_elements(CASE WHEN jsonb_typeof(d.review->'items')='array' THEN d.review->'items' ELSE '[]'::jsonb END) i
  ) line_stats
  CROSS JOIN LATERAL (SELECT
   CASE WHEN coalesce(d.review->>'total','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (d.review->>'total')::numeric END AS total,
   CASE WHEN coalesce(d.review->>'subtotal','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (d.review->>'subtotal')::numeric END AS subtotal,
   CASE WHEN coalesce(d.review->>'tax','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (d.review->>'tax')::numeric END AS tax,
   CASE WHEN coalesce(d.review->>'discount','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (d.review->>'discount')::numeric END AS discount,
   CASE WHEN coalesce(d.review->>'otherCharges','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (d.review->>'otherCharges')::numeric END AS other
  ) amounts
 ), activity AS (
  SELECT employee_id,sum(drafts_created) AS drafts_created,sum(receipts_posted) AS receipts_posted,sum(attempts_reserved) AS attempts_reserved
  FROM (
   SELECT owner_id AS employee_id,count(*) AS drafts_created,0::bigint AS receipts_posted,0::bigint AS attempts_reserved
   FROM public.expense_receipt_drafts WHERE created_at>=(_start::timestamp AT TIME ZONE 'UTC') AND created_at<((_end+1)::timestamp AT TIME ZONE 'UTC') GROUP BY owner_id
   UNION ALL
   SELECT created_by,0,count(*),0 FROM public.expense_receipts
   WHERE created_at>=(_start::timestamp AT TIME ZONE 'UTC') AND created_at<((_end+1)::timestamp AT TIME ZONE 'UTC') GROUP BY created_by
   UNION ALL
   SELECT owner_id,0,0,count(*) FROM public.receipt_recognition_attempts
   WHERE reserved_at>=(_start::timestamp AT TIME ZONE 'UTC') AND reserved_at<((_end+1)::timestamp AT TIME ZONE 'UTC') GROUP BY owner_id
  ) a GROUP BY employee_id
 ), named_activity AS (
  SELECT a.*,coalesce(nullif(btrim(p.full_name),''),'Team member') AS employee_name,coalesce(p.is_active,false) AS employee_active
  FROM activity a LEFT JOIN public.profiles p ON p.id=a.employee_id ORDER BY a.employee_id LIMIT 2001
 )
 SELECT jsonb_build_object(
  'asOf',statement_timestamp(),
  'drafts',coalesce((SELECT jsonb_agg(to_jsonb(r) ORDER BY r.updated_at,r.id) FROM reviewed r),'[]'::jsonb),
  'activity',coalesce((SELECT jsonb_agg(to_jsonb(a) ORDER BY a.employee_name,a.employee_id) FROM named_activity a),'[]'::jsonb),
  'missingReceiptReferences',(SELECT count(*) FROM public.expenses e WHERE e.expense_date BETWEEN _start AND _end
   AND nullif(btrim(e.receipt_url),'') IS NULL AND NOT EXISTS(SELECT 1 FROM public.expense_receipts r WHERE r.expense_id=e.id))
 ),greatest((SELECT count(*) FROM reviewed),(SELECT count(*) FROM named_activity))
 INTO result,n;
 IF n>2000 OR octet_length(result::text)>2000000 THEN RAISE EXCEPTION 'Receipt oversight exceeds bounded snapshot; no partial totals returned'; END IF;
 RETURN result;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.read_receipt_command_source(uuid,text,date,date) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.read_receipt_command_source(uuid,text,date,date) TO dpg_agent_metadata;
