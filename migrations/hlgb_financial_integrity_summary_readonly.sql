-- Applied migration 20261203091729. Read-only aggregate, existing permissions.
CREATE OR REPLACE FUNCTION public.hlgb_financial_integrity_summary_v9981()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare actor uuid:=auth.uid(); out jsonb;
begin
 if actor is null or exists(select 1 from unnest(array['clients','projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_ler_modulo(m) is not true) then raise exception 'permission' using errcode='42501';end if;
 with hub as (select entity_id id,data d from public.hlgb_records where module='hubFinanceEntries' and deleted_at is null),
 notes as (select entity_id id,data d from public.hlgb_records where module='projectionInvoices' and deleted_at is null),
 titles as (select entity_id id,data d from public.hlgb_records where module='finance' and deleted_at is null),
 receipts as (select id,d,d->'clientGlobalReceiptV9976' r from hub where d->>'sourceType'='client_global_receipt_v9815' and d ? 'clientGlobalReceiptV9976'),
 checks as (
 select 'missing-realized-date' code,count(*) n from hub where d->>'status'='Realizado' and d->>'flow' in ('Entrada','Saída') and coalesce(d->>'realizedAt','')=''
 union all select 'receipt-hub-value',count(*) from receipts where case when coalesce(r->>'amountCents','') !~ '^[0-9]{1,15}$' or coalesce(d->>'value','') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' then true when d->>'voidedReceiptV9981'='true' then d->>'status' is distinct from 'Encerrado' or (d->>'value')::numeric<>0 else d->>'status' is distinct from 'Realizado' or (d->>'value')::numeric*100<>(r->>'amountCents')::numeric end
 union all select 'refund-without-original',count(*) from hub h where h.d->>'sourceType'='client_global_refund_v9978' and not exists(select 1 from receipts r where r.r->>'reference'=h.d->'clientGlobalRefundV9978'->>'originalReference')
 union all select 'duplicate-receipt-reference',count(*) from (select r->>'reference' from receipts group by 1 having count(*)>1 or r->>'reference' is null) q
 union all select 'receipt-refund-history',count(*) from receipts r where exists(select 1 from jsonb_array_elements(case when jsonb_typeof(r.d->'clientGlobalRefundsV9981')='array' then r.d->'clientGlobalRefundsV9981' else '[]'::jsonb end) m where m->>'mode'='refund' and not exists(select 1 from hub h where h.d->>'sourceType'='client_global_refund_v9978' and h.d->'clientGlobalRefundV9978'=m))
 union all select 'forecast-group-balance',count(*) from hub h where h.d ? 'clientForecastGroupV9975' and (case when jsonb_typeof(h.d->'clientForecastGroupV9975'->'noteIds') is distinct from 'array' or coalesce(h.d->>'value','') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' then true else (select count(*) from jsonb_array_elements_text(h.d->'clientForecastGroupV9975'->'noteIds') x left join notes n on n.id=x where n.id is null or coalesce(n.d->>'remaining','') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$')>0 or (select coalesce(sum(case when coalesce(n.d->>'remaining','') ~ '^[0-9]{1,15}([.][0-9]{1,2})?$' then (n.d->>'remaining')::numeric else 0 end),0) from jsonb_array_elements_text(h.d->'clientForecastGroupV9975'->'noteIds') x join notes n on n.id=x) is distinct from (h.d->>'value')::numeric end)
 union all select 'receipt-note-title-balance',count(*) from (select distinct a->>'noteId' nid,a->>'titleId' tid from receipts r cross join lateral jsonb_array_elements(case when jsonb_typeof(r.r->'allocations')='array' then r.r->'allocations' else '[]'::jsonb end) a) v left join notes n on n.id=v.nid left join titles t on t.id=v.tid where n.id is null or t.id is null or t.d->>'projectionInvoiceId' is distinct from n.id or t.d->>'clientId' is distinct from n.d->>'clientId' or t.d->>'status' is distinct from n.d->>'status' or case when coalesce(n.d->>'remaining','') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' or coalesce(t.d->>'remaining','') !~ '^[0-9]{1,15}([.][0-9]{1,2})?$' then true else (n.d->>'remaining')::numeric is distinct from (t.d->>'remaining')::numeric end
 )
 select jsonb_build_object('state','remote-observed','checkedAt',now(),'receiptCount',(select count(*) from receipts),'refundCount',(select count(*) from hub where d->>'sourceType'='client_global_refund_v9978'),'forecastCount',(select count(*) from hub where d ? 'clientForecastGroupV9975'),'checks',jsonb_agg(jsonb_build_object('code',code,'count',n) order by code)) into out from checks;
 return out;
end$function$
;
revoke all on function public.hlgb_financial_integrity_summary_v9981() from public,anon;
grant execute on function public.hlgb_financial_integrity_summary_v9981() to authenticated;