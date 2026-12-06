-- Candidate owner-only financial discovery. One parent expense per result.
-- Latest published allocation replaces original attribution; plans do not.
CREATE FUNCTION dpg_agent_private.search_expenses(p_key uuid,p_digest text,p_start date,p_end date,p_query text,p_approval text,p_attribution text,p_project uuid,p_receipt text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE needle text:=lower(btrim(p_query)); payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['finance.read','projects.read']) IS NULL THEN RETURN NULL; END IF;
 IF p_start IS NULL OR p_end IS NULL OR NOT isfinite(p_start) OR NOT isfinite(p_end) OR p_end-p_start NOT BETWEEN 0 AND 365
 OR needle IS NULL OR length(needle)>150 OR p_approval IS NULL OR p_approval NOT IN ('all','approved','pending_approval','rejected')
 OR p_attribution IS NULL OR p_attribution NOT IN ('all','project','overhead')
 OR (p_attribution='project') IS DISTINCT FROM (p_project IS NOT NULL)
 OR p_receipt IS NULL OR p_receipt NOT IN ('all','reviewed','missing_reference') OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
 THEN RAISE EXCEPTION 'Invalid expense search'; END IF;
 IF p_project IS NOT NULL AND NOT EXISTS(SELECT 1 FROM public.projects WHERE id=p_project) THEN RAISE EXCEPTION 'Project unavailable'; END IF;
 WITH source AS (
  SELECT e.id,e.vendor,e.category,e.expense_date,e.amount,e.approval_status::text AS approval_status,e.project_id AS original_project_id,
   r.expense_id IS NOT NULL AS has_reviewed_receipt,
   nullif(btrim(e.receipt_url),'') IS NOT NULL OR r.expense_id IS NOT NULL AS has_receipt_reference,
   coalesce(a.revision,0) AS published_revision,
   coalesce(plan.revision,0) AS latest_plan_revision,
   CASE WHEN p_attribution='all' THEN NULL
    WHEN a.revision IS NULL AND e.project_id IS NOT DISTINCT FROM p_project THEN e.amount
    WHEN a.revision IS NOT NULL THEN (SELECT (v->>'total_cents')::numeric/100 FROM jsonb_array_elements(a.project_totals) v WHERE (v->>'project_id')::uuid IS NOT DISTINCT FROM p_project)
    ELSE NULL END AS matched_attributed_amount
  FROM public.expenses e
  LEFT JOIN public.expense_receipts r ON r.expense_id=e.id
  LEFT JOIN LATERAL (SELECT revision,project_totals FROM public.expense_allocation_publications WHERE expense_id=e.id ORDER BY revision DESC LIMIT 1) a ON true
  LEFT JOIN LATERAL (SELECT revision FROM public.expense_receipt_allocation_plans WHERE expense_id=e.id ORDER BY revision DESC LIMIT 1) plan ON true
  WHERE e.expense_date BETWEEN p_start AND p_end
   AND (p_approval='all' OR e.approval_status::text=p_approval)
   AND (p_receipt='all' OR (p_receipt='reviewed' AND r.expense_id IS NOT NULL) OR (p_receipt='missing_reference' AND nullif(btrim(e.receipt_url),'') IS NULL AND r.expense_id IS NULL))
   AND (needle='' OR e.id::text=needle OR position(needle in lower(concat_ws(' ',e.vendor,e.category,r.reviewed->>'receiptNumber')))>0
    OR EXISTS(SELECT 1 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(r.reviewed->'items')='array' THEN r.reviewed->'items' ELSE '[]'::jsonb END) i WHERE position(needle in lower(concat_ws(' ',i->>'description',i->>'sku')))>0))
 ), matches AS (
  SELECT * FROM source WHERE p_attribution='all' OR matched_attributed_amount IS NOT NULL
 ), page AS (
  SELECT * FROM matches ORDER BY expense_date DESC,id DESC LIMIT 30 OFFSET p_offset
 )
 SELECT jsonb_build_object('total',(SELECT count(*) FROM matches),'offset',p_offset,'page_size',30,
 'has_more',(SELECT count(*) FROM matches)>p_offset+30,'records',coalesce((SELECT jsonb_agg(to_jsonb(p) ORDER BY expense_date DESC,id DESC) FROM page p),'[]'::jsonb),
 'generated_at',statement_timestamp(),'currency','USD',
 'basis','Search results, not financial report totals. Amount is the entire parent expense; matched_attributed_amount is only the selected project or overhead share, null for an unfiltered search. Pending/rejected expenses do not count in the approved cost view. Unpublished plans do not determine attribution. Receipt reference is not verified document availability.')
 INTO payload;
 IF octet_length(payload::text)>500000 THEN RAISE EXCEPTION 'Expense search page too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.search_expenses(uuid,text,date,date,text,text,text,uuid,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.search_expenses(uuid,text,date,date,text,text,text,uuid,text,integer) TO dpg_agent_metadata;
