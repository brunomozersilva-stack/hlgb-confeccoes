-- Applied migration 20261203080640. Evidence-backed date completion, no money mutation.
CREATE OR REPLACE FUNCTION public.hlgb_confirm_hub_realized_dates(p_ref uuid, p_rows jsonb, p_confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare s jsonb; h public.hlgb_records%rowtype; ack record; day date; ids text[]:='{}'; outrows jsonb:='[]'; payload jsonb; marker jsonb; actor uuid:=auth.uid(); total int;
begin
 if actor is null or public.hlgb_pode_ler_modulo('hubFinanceEntries') is not true or public.hlgb_pode_escrever_modulo('hubFinanceEntries') is not true then raise exception 'permission' using errcode='42501';end if;
 if p_ref is null or p_confirmed is distinct from true or jsonb_typeof(p_rows) is distinct from 'array' or jsonb_array_length(p_rows) not between 1 and 50 then raise exception 'input';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 for s in select value from jsonb_array_elements(p_rows) loop
  if nullif(s->>'id','') is null or (s->>'id')=any(ids) or coalesce(s->>'revision','') !~ '^[1-9][0-9]{0,15}$' or coalesce(s->>'day','') !~ '^\d{4}-\d{2}-\d{2}$' or length(trim(coalesce(s->>'evidence',''))) not between 3 and 200 then raise exception 'row-input';end if;
  day:=(s->>'day')::date;
  if day>(now() at time zone 'America/Sao_Paulo')::date then raise exception 'future-date';end if;
  ids:=array_append(ids,s->>'id');
  select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=s->>'id' and deleted_at is null;
  if not found or h.data->>'id' is distinct from h.entity_id or h.data->>'status' is distinct from 'Realizado' or coalesce(h.data->>'flow','') not in ('Entrada','Saída') or h.data ? 'clientGlobalReceiptV9976' or h.data ? 'clientGlobalRefundV9978' or h.data ? 'clientForecastGroupV9975' or h.data ? 'clientForecastLinkV9815' or coalesce(h.data->>'sourceType','') in ('client_note_forecast_v9815','client_global_receipt_v9815','client_global_refund_v9978','payroll','payroll_month','payroll_paid_date_view') then raise exception 'protected-or-invalid';end if;
  marker:=jsonb_build_object('reference',p_ref,'actor',actor,'previousRevision',(s->>'revision')::bigint,'day',day,'evidence',trim(s->>'evidence'),'batch',p_rows);
  if h.data->'realizedDateProof9980'->>'reference'=p_ref::text then
   if h.data->'realizedDateProof9980'->'request' is distinct from marker or h.data->>'realizedAt' is distinct from day::text then raise exception 'reference-conflict';end if;
   outrows:=outrows||jsonb_build_array(jsonb_build_object('id',h.entity_id,'day',day,'revision',h.revision));continue;
  end if;
  if h.revision<>(s->>'revision')::bigint or nullif(trim(coalesce(h.data->>'realizedAt','')),'') is not null or h.data ? 'realizedDateProof9980' then raise exception 'date-or-revision-changed';end if;
  if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.data->'realizedDateProof9980'->>'reference'=p_ref::text and x.data->'realizedDateProof9980'->'request'->'batch' is distinct from p_rows) then raise exception 'reference-conflict';end if;
  payload:=h.data||jsonb_build_object('realizedAt',day,'realizedDateProof9980',jsonb_build_object('request',marker,'reference',p_ref,'at',now()),'updatedAt',now());
  select * into ack from public.hlgb_save_record('hubFinanceEntries',h.entity_id,payload,h.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from h.revision+1 then raise exception 'save-failed';end if;
  outrows:=outrows||jsonb_build_array(jsonb_build_object('id',h.entity_id,'day',day,'revision',ack.revision));
 end loop;
 return jsonb_build_object('reference',p_ref,'rows',outrows,'count',jsonb_array_length(outrows));
end$function$
;
revoke all on function public.hlgb_confirm_hub_realized_dates(uuid,jsonb,boolean) from public,anon;
grant execute on function public.hlgb_confirm_hub_realized_dates(uuid,jsonb,boolean) to authenticated;
