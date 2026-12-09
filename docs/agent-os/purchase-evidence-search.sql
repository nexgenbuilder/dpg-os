-- Owner-only, approved, immutable reviewed receipt-line purchase evidence.
-- No catalog mutation, supplier identity assertion, allocation or rate approval.
CREATE FUNCTION dpg_agent_private.search_purchase_evidence(p_key uuid,p_digest text,p_start date,p_end date,p_query text,p_vendor text,p_unit text,p_offset integer) RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' SET row_security=on AS $$
DECLARE needle text:=lower(btrim(p_query)); supplier text:=lower(btrim(p_vendor)); unit_filter text:=lower(btrim(p_unit)); payload jsonb;
BEGIN
 IF dpg_agent_private.rehearsal_actor(p_key,p_digest,ARRAY['finance.read','materials.read']) IS NULL THEN RETURN NULL; END IF;
 IF p_start IS NULL OR p_end IS NULL OR NOT isfinite(p_start) OR NOT isfinite(p_end) OR p_end-p_start NOT BETWEEN 0 AND 365
 OR needle IS NULL OR length(needle) NOT BETWEEN 2 AND 150 OR supplier IS NULL OR length(supplier)>150
 OR unit_filter IS NULL OR length(unit_filter)>100 OR p_offset IS NULL OR p_offset NOT BETWEEN 0 AND 100000
 THEN RAISE EXCEPTION 'Invalid purchase evidence search'; END IF;
 WITH matches AS (
  SELECT e.id AS expense_id,e.expense_date AS purchase_date,e.vendor,e.category,
   nullif(btrim(r.reviewed->>'receiptNumber'),'') AS receipt_number,
   (i.ordinality-1)::integer AS line_index,
   btrim(i.item->>'description') AS description,nullif(btrim(i.item->>'sku'),'') AS sku,
   nullif(btrim(i.item->>'unit'),'') AS observed_unit,
   CASE WHEN coalesce(i.item->>'quantity','') ~ '^[0-9]{1,9}([.][0-9]{1,6})?$' THEN (i.item->>'quantity')::numeric END AS quantity,
   CASE WHEN coalesce(i.item->>'unitPrice','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (i.item->>'unitPrice')::numeric END AS printed_unit_price,
   CASE WHEN coalesce(i.item->>'lineTotal','') ~ '^-?[0-9]{1,9}([.][0-9]{1,2})?$' THEN (i.item->>'lineTotal')::numeric END AS line_amount,
   CASE WHEN coalesce(r.reviewed->>'discount','') ~ '^[0-9]{1,9}([.][0-9]{1,2})?$' THEN (r.reviewed->>'discount')::numeric END AS receipt_discount,
   r.duplicate_acknowledged
  FROM public.expenses e JOIN public.expense_receipts r ON r.expense_id=e.id
  CROSS JOIN LATERAL jsonb_array_elements(CASE WHEN jsonb_typeof(r.reviewed->'items')='array' THEN r.reviewed->'items' ELSE '[]'::jsonb END) WITH ORDINALITY i(item,ordinality)
  WHERE e.approval_status='approved' AND e.expense_date BETWEEN p_start AND p_end AND r.reviewed->>'currency'='USD'
   AND (supplier='' OR strpos(lower(e.vendor),supplier)>0)
   AND (unit_filter='' OR lower(btrim(i.item->>'unit'))=unit_filter)
   AND (strpos(lower(coalesce(i.item->>'description','')),needle)>0 OR strpos(lower(coalesce(i.item->>'sku','')),needle)>0 OR e.id::text=needle)
 ), page AS (
  SELECT * FROM matches ORDER BY purchase_date DESC,expense_id DESC,line_index LIMIT 30 OFFSET p_offset
 ), enriched AS (
  SELECT p.*,
   CASE WHEN p.line_amount IS NULL OR p.line_amount<=0 THEN 'nonpositive_or_missing_line'
    WHEN p.quantity IS NULL OR p.quantity<=0 OR p.observed_unit IS NULL THEN 'missing_quantity_or_unit'
    WHEN p.printed_unit_price IS NOT NULL AND (p.printed_unit_price<=0 OR round(p.quantity*p.printed_unit_price,2)<>p.line_amount) THEN 'printed_price_mismatch'
    WHEN p.printed_unit_price IS NULL THEN 'derived_line_rate'
    ELSE 'printed_rate_reconciled' END AS evidence_status,
   CASE WHEN p.line_amount>0 AND p.quantity>0 AND p.observed_unit IS NOT NULL
     AND (p.printed_unit_price IS NULL OR (p.printed_unit_price>0 AND round(p.quantity*p.printed_unit_price,2)=p.line_amount))
    THEN coalesce(p.printed_unit_price,round(p.line_amount/nullif(p.quantity,0),6)) END AS observed_rate,
   coalesce(c.candidates,'[]'::jsonb) AS material_candidates,coalesce(c.has_more,false) AS more_material_candidates,
   coalesce(v.candidates,'[]'::jsonb) AS vendor_candidates,coalesce(v.has_more,false) AS more_vendor_candidates
  FROM page p
  LEFT JOIN LATERAL (
   SELECT jsonb_agg(to_jsonb(m0)-'rank' ORDER BY m0.rank,m0.material_id) FILTER(WHERE m0.rank<=10) AS candidates,count(*)>10 AS has_more FROM (
    SELECT m.id AS material_id,m.name AS material_name,m.sku,m.default_unit_code,mc.name AS material_class,
     CASE WHEN p.sku IS NOT NULL AND lower(btrim(m.sku))=lower(p.sku) THEN 'exact_sku' ELSE 'exact_name' END AS match_basis,
     coalesce(lower(btrim(m.default_unit_code))=lower(p.observed_unit),false) AS same_default_unit,
     row_number() OVER(ORDER BY CASE WHEN p.sku IS NOT NULL AND lower(btrim(m.sku))=lower(p.sku) THEN 0 ELSE 1 END,m.id) AS rank
    FROM public.materials m LEFT JOIN public.material_classes mc ON mc.id=m.material_class_id
    WHERE m.is_active AND ((p.sku IS NOT NULL AND lower(btrim(m.sku))=lower(p.sku)) OR lower(btrim(m.name))=lower(p.description))
    ORDER BY rank LIMIT 11
   ) m0
  ) c ON true
  LEFT JOIN LATERAL (
   SELECT jsonb_agg(to_jsonb(v0)-'rank' ORDER BY v0.rank) FILTER(WHERE v0.rank<=10) AS candidates,count(*)>10 AS has_more FROM (
    SELECT v1.id AS vendor_id,v1.name AS vendor_name,row_number() OVER(ORDER BY v1.id) AS rank
    FROM public.vendors v1 WHERE v1.is_active AND lower(btrim(v1.name))=lower(btrim(p.vendor)) ORDER BY rank LIMIT 11
   ) v0
  ) v ON true
 )
 SELECT jsonb_build_object('generated_at',statement_timestamp(),'currency','USD','total_lines',(SELECT count(*) FROM matches),
 'offset',p_offset,'page_size',30,'has_more',(SELECT count(*) FROM matches)>p_offset+30,
 'records',coalesce((SELECT jsonb_agg(to_jsonb(x) ORDER BY x.purchase_date DESC,x.expense_id DESC,x.line_index) FROM enriched x),'[]'::jsonb),
 'basis','Historical approved reviewed receipt lines, not current quotes or inventory. Candidate matches are not verified material or vendor identity. Observed rate is printed reconciled price or derived line amount per recorded quantity and unit; excludes receipt-level tax, discount and charges. No unit conversion, project allocation or catalog update. Duplicate acknowledged receipts are flagged; do not sum evidence as spend.')
 INTO payload;
 IF octet_length(payload::text)>500000 THEN RAISE EXCEPTION 'Purchase evidence page too large'; END IF;
 RETURN payload;
END $$;
REVOKE ALL ON FUNCTION dpg_agent_private.search_purchase_evidence(uuid,text,date,date,text,text,text,integer) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION dpg_agent_private.search_purchase_evidence(uuid,text,date,date,text,text,text,integer) TO dpg_agent_metadata;
