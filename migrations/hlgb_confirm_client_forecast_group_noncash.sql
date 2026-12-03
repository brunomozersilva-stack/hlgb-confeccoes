-- Applied migration 20261203002537. Noncash documentary linking only.
CREATE OR REPLACE FUNCTION public.hlgb_confirm_client_forecast_group(p_client text, p_hub text, p_hub_revision bigint, p_reference uuid, p_selected jsonb, p_evidence text, p_reason text, p_confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n public.hlgb_records%rowtype; t public.hlgb_records%rowtype; h public.hlgb_records%rowtype; a record; s jsonb; request jsonb; marker jsonb; payload jsonb; total numeric:=0; available numeric; paid numeric; credits numeric; note_ids text[]:='{}'; title_ids text[]:='{}'; c bigint;
begin
 if auth.uid() is null or not public.hlgb_pode_escrever_modulo('hubFinanceEntries') or exists(select 1 from unnest(array['clients','projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_ler_modulo(m) is not true) then raise exception 'permission' using errcode='42501';end if;
 if nullif(trim(p_client),'') is null or nullif(trim(p_hub),'') is null or p_hub_revision is null or p_hub_revision<1 or p_reference is null or p_confirmed is distinct from true or p_evidence is null or length(trim(p_evidence)) not between 3 and 200 or p_reason is null or length(trim(p_reason)) not between 5 and 500 or jsonb_typeof(p_selected) is distinct from 'array' or jsonb_array_length(p_selected) not between 1 and 50 then raise exception 'input';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 request:=jsonb_build_object('clientId',p_client,'hubId',p_hub,'expectedRevision',p_hub_revision,'selection',p_selected,'evidence',trim(p_evidence),'reason',trim(p_reason));
 select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=p_hub and deleted_at is null;
 if not found then raise exception 'hub-not-found';end if;
 if h.data->'clientForecastGroupV9975'->>'reference'=p_reference::text then
  if h.data->'clientForecastGroupV9975'->'request' is distinct from request or h.data->'clientForecastGroupV9975'->>'actor' is distinct from auth.uid()::text then raise exception 'reference-conflict';end if;
  return h.data->'clientForecastGroupV9975';
 end if;
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.data->'clientForecastGroupV9975'->>'reference'=p_reference::text) then raise exception 'reference-conflict';end if;
 if h.revision<>p_hub_revision or h.data->>'id' is distinct from p_hub or h.data->>'flow' is distinct from 'Entrada' or h.data->>'status' is distinct from 'Previsto' or coalesce(h.data->>'realizedAt','')<>'' or exists(select 1 from unnest(array['sourceType','sourceId','projectionInvoiceId','clientId','clientForecastLinkV9815','clientForecastGroupV9975']) k where nullif(h.data->>k,'') is not null) then raise exception 'hub-review';end if;
 if not exists(select 1 from public.hlgb_records where module='clients' and entity_id=p_client and deleted_at is null and data->>'id'=p_client) then raise exception 'client';end if;
 for s in select value from jsonb_array_elements(p_selected) loop
  if nullif(s->>'noteId','') is null or nullif(s->>'titleId','') is null or coalesce(s->>'noteRevision','') !~ '^[1-9][0-9]{0,15}$' or coalesce(s->>'titleRevision','') !~ '^[1-9][0-9]{0,15}$' or coalesce(s->>'amountCents','') !~ '^[1-9][0-9]{0,12}$' or (s->>'noteId')=any(note_ids) or (s->>'titleId')=any(title_ids) then raise exception 'selection';end if;
  select * into n from public.hlgb_records where module='projectionInvoices' and entity_id=s->>'noteId' and deleted_at is null;
  if not found then raise exception 'note';end if;
  select * into t from public.hlgb_records where module='finance' and entity_id=s->>'titleId' and deleted_at is null;
  if not found then raise exception 'title';end if;
  if n.revision<>(s->>'noteRevision')::bigint or t.revision<>(s->>'titleRevision')::bigint or n.data->>'id' is distinct from n.entity_id or t.data->>'id' is distinct from t.entity_id or n.data->>'clientId' is distinct from p_client or t.data->>'clientId' is distinct from p_client or t.data->>'projectionInvoiceId' is distinct from n.entity_id or n.data->>'status' not in ('Pendente','Parcial') or n.data->>'status' is null or t.data->>'status' is distinct from n.data->>'status' or coalesce(n.data->>'migratedToNoteQueueV9223','false')='true' or jsonb_typeof(n.data->'items') is distinct from 'array' or exists(select 1 from jsonb_array_elements(n.data->'items') i where i->>'source'='faction_delivery_v9140') then raise exception 'note-title-review';end if;
  if (select count(*) from public.hlgb_records where module='finance' and deleted_at is null and data->>'projectionInvoiceId'=n.entity_id)<>1 then raise exception 'duplicate-title';end if;
  if jsonb_typeof(coalesce(n.data->'paymentHistory','[]')) is distinct from 'array' or jsonb_typeof(coalesce(n.data->'acertoReturnsV9565','[]')) is distinct from 'array' then raise exception 'history';end if;
  if exists(select 1 from jsonb_array_elements(coalesce(n.data->'paymentHistory','[]')) e group by e->>'id' having count(*)>1 or coalesce(e->>'id','')='') or exists(select 1 from jsonb_array_elements(coalesce(n.data->'acertoReturnsV9565','[]')) e group by e->>'id' having count(*)>1 or coalesce(e->>'id','')='') then raise exception 'history';end if;
  select coalesce(sum((e->>'value')::numeric),0) into paid from jsonb_array_elements(coalesce(n.data->'paymentHistory','[]')) e;
  select coalesce(sum((e->>'value')::numeric),0) into credits from jsonb_array_elements(coalesce(n.data->'acertoReturnsV9565','[]')) e where coalesce(e->>'reversedAt','')='';
  available:=(n.data->>'remaining')::numeric;
  if available is null or available<=0 or available*100 is distinct from (s->>'amountCents')::numeric or paid is distinct from (n.data->>'paid')::numeric or (n.data->>'value')::numeric-paid-credits is distinct from available or (t.data->>'value')::numeric is distinct from (n.data->>'value')::numeric or (t.data->>'paid')::numeric is distinct from paid or (t.data->>'remaining')::numeric is distinct from available or coalesce((t.data->>'creditReturnsV9565')::numeric,0) is distinct from credits then raise exception 'balance-review';end if;
  note_ids:=array_append(note_ids,n.entity_id);title_ids:=array_append(title_ids,t.entity_id);total:=total+available;
 end loop;
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.deleted_at is null and x.entity_id<>p_hub and (x.data->>'projectionInvoiceId'=any(note_ids) or x.data->>'sourceId'=any(title_ids) or x.data->'clientForecastLinkV9815'->>'titleId'=any(title_ids) or x.data->'clientForecastGroupV9975'->'noteIds' ?| note_ids or x.data->'clientForecastGroupV9975'->'titleIds' ?| title_ids)) then raise exception 'competing-link';end if;
 if total is distinct from (h.data->>'value')::numeric then raise exception 'forecast-total';end if;
 marker:=jsonb_build_object('reference',p_reference,'actor',auth.uid(),'at',now(),'request',request,'noteIds',to_jsonb(note_ids),'titleIds',to_jsonb(title_ids),'amountCents',total*100,'revision',p_hub_revision+1);
 payload:=h.data||jsonb_build_object('clientForecastGroupV9975',marker);
 select * into a from public.hlgb_save_record('hubFinanceEntries',p_hub,payload,p_hub_revision,false);
 if a.applied is distinct from true or a.data is distinct from payload or a.revision is distinct from p_hub_revision+1 then raise exception 'hub-save';end if;
 return marker;
end$function$

;
revoke all on function public.hlgb_confirm_client_forecast_group(text,text,bigint,uuid,jsonb,text,text,boolean) from public,anon;
grant execute on function public.hlgb_confirm_client_forecast_group(text,text,bigint,uuid,jsonb,text,text,boolean) to authenticated;
