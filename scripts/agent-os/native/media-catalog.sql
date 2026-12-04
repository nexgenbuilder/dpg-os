with rel as (select c.oid,c.relname,c.relrowsecurity from pg_class c where c.oid in ('public.media_comparisons'::regclass,'public.record_media'::regclass)), facts as (
select relname||':rls:'||relrowsecurity as fact from rel union all
select relname||':col:'||attname||':'||format_type(atttypid,atttypmod)||':'||attnotnull||':'||coalesce(pg_get_expr(d.adbin,d.adrelid),'') from rel join pg_attribute a on a.attrelid=rel.oid left join pg_attrdef d on d.adrelid=rel.oid and d.adnum=a.attnum where a.attnum>0 and not a.attisdropped union all
select relname||':constraint:'||pg_get_constraintdef(c.oid) from rel join pg_constraint c on c.conrelid=rel.oid union all
select relname||':index:'||pg_get_indexdef(indexrelid) from rel join pg_index on indrelid=rel.oid union all
select relname||':trigger:'||pg_get_triggerdef(t.oid) from rel join pg_trigger t on tgrelid=rel.oid where not tgisinternal union all
select tablename||':policy:'||policyname||roles::text||cmd||coalesce(qual,'')||coalesce(with_check,'') from pg_policies where schemaname='public' and tablename in ('media_comparisons','record_media') union all
select table_name||':grant:'||grantee||':'||privilege_type from information_schema.role_table_grants where table_schema='public' and table_name in ('media_comparisons','record_media') and grantee in ('anon','authenticated','service_role') union all
select pg_get_functiondef('public.enforce_media_comparison_same_project()'::regprocedure)) select count(*) as facts, md5(string_agg(fact,E'\n' order by fact collate "C")) as fingerprint from facts
