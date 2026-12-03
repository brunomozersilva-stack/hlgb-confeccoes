-- Applied migration 20261203004833. Preserve prior RPC; v2 adds residual receipt ledger.
alter table public.hlgb_client_balance_events drop constraint hlgb_client_balance_events_kind_check;
alter table public.hlgb_client_balance_events add constraint hlgb_client_balance_events_kind_check check(kind in ('opening','adjustment','receipt'));
CREATE OR REPLACE FUNCTION hlgb_client_ledger_private.apply_receipt_residual(p_client text, p_ref uuid, p_hub text, p_revision bigint, p_before bigint, p_residual bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.hlgb_client_accounts%rowtype; h public.hlgb_records%rowtype; uid uuid:=auth.uid(); after_amount bigint; receipt jsonb; reason text;
begin
 if uid is null or public.hlgb_pode_escrever_modulo('clients') is not true or public.hlgb_pode_escrever_modulo('finance') is not true or public.hlgb_pode_escrever_modulo('hubFinanceEntries') is not true or public.hlgb_pode_escrever_modulo('projectionInvoices') is not true then raise exception 'permission' using errcode='42501';end if;
 if p_ref is null or p_revision is null or p_revision<1 or p_before is null or p_residual is null or p_residual not between 1 and 1000000000000 then raise exception 'account-input';end if;
 perform pg_advisory_xact_lock(hashtextextended('hlgb-client-balance-operation:'||p_ref::text,0));
 perform pg_advisory_xact_lock(hashtextextended('hlgb-client-balance-account:'||p_client,0));
 select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=p_hub and deleted_at is null;
 receipt:=h.data->'clientGlobalReceiptV9976';
 if not found or h.data->>'status' is distinct from 'Realizado' or h.data->>'sourceType' is distinct from 'client_global_receipt_v9815' or receipt->>'actor' is distinct from uid::text or receipt->>'reference' is distinct from p_ref::text or receipt->'request'->>'clientId' is distinct from p_client or (receipt->>'residualCents')::bigint is distinct from p_residual or (receipt->'request'->>'accountRevision')::bigint is distinct from p_revision or (receipt->'request'->>'accountBeforeCents')::bigint is distinct from p_before then raise exception 'receipt-proof';end if;
 select * into a from public.hlgb_client_accounts where client_id=p_client for update;
 if not found or a.revision<>p_revision or a.independent_cents<>p_before or not exists(select 1 from public.hlgb_client_balance_events where client_id=p_client and kind='opening') then raise exception 'account-revision';end if;
 after_amount:=p_before-p_residual;
 if after_amount not between -1000000000000 and 1000000000000 then raise exception 'balance-limit';end if;
 reason:='Recebimento consolidado '||p_ref::text;
 update public.hlgb_client_accounts set revision=p_revision+1,independent_cents=after_amount,updated_by=uid,updated_at=now() where client_id=p_client;
 insert into public.hlgb_client_balance_events(operation_id,client_id,kind,delta_cents,before_cents,after_cents,revision_before,revision_after,reason,recorded_by) values(p_ref,p_client,'receipt',-p_residual,p_before,after_amount,p_revision,p_revision+1,reason,uid);
 return jsonb_build_object('reference',p_ref,'afterCents',after_amount,'revision',p_revision+1);
end$function$
;
revoke all on function hlgb_client_ledger_private.apply_receipt_residual(text,uuid,text,bigint,bigint,bigint) from public,anon,authenticated;
grant execute on function hlgb_client_ledger_private.apply_receipt_residual(text,uuid,text,bigint,bigint,bigint) to authenticated;
CREATE OR REPLACE FUNCTION public.hlgb_receive_client_consolidated_v2(p_client text, p_ref uuid, p_day date, p_method text, p_amount bigint, p_selected jsonb, p_forecast text, p_forecast_revision bigint, p_existing text, p_existing_revision bigint, p_document text, p_confirmed boolean, p_account_revision bigint, p_account_before bigint)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare n public.hlgb_records%rowtype; t public.hlgb_records%rowtype; h public.hlgb_records%rowtype; f public.hlgb_records%rowtype; c public.hlgb_records%rowtype; ack record; s jsonb; req jsonb; receipt jsonb; payload jsonb; event jsonb; ids text[]:='{}'; titles text[]:='{}'; group_ids text[]; selected_sum bigint:=0; applied bigint; avail numeric; paid numeric; credit numeric; total numeric; new_status text; alloc jsonb:='[]'; hub_id text; group_remaining numeric:=0; actor uuid:=auth.uid(); residual bigint; balance_result jsonb;
begin
 if actor is null or exists(select 1 from unnest(array['clients','projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_ler_modulo(m) is not true) or exists(select 1 from unnest(array['projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_escrever_modulo(m) is not true) then raise exception 'permission' using errcode='42501';end if;
 if p_ref is null or nullif(trim(p_client),'') is null or p_day is null or p_day>(now() at time zone 'America/Sao_Paulo')::date or p_method is null or p_method not in ('PIX','Transferência','Dinheiro','Cheque','Outro') or p_amount is null or p_amount not between 1 and 1000000000000 or jsonb_typeof(p_selected) is distinct from 'array' or jsonb_array_length(p_selected)>50 or p_confirmed is distinct from true or p_document is null or length(trim(p_document)) not between 3 and 200 or (p_forecast is null)<>(p_forecast_revision is null) or (p_existing is null)<>(p_existing_revision is null) or p_forecast is not null and p_forecast=p_existing then raise exception 'input';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 hub_id:=coalesce(p_existing,'client-receipt-'||p_ref);
 req:=jsonb_build_object('clientId',p_client,'reference',p_ref,'date',p_day,'method',p_method,'amountCents',p_amount,'selected',p_selected,'forecast',p_forecast,'forecastRevision',p_forecast_revision,'existing',p_existing,'existingRevision',p_existing_revision,'document',trim(p_document),'accountRevision',p_account_revision,'accountBeforeCents',p_account_before);
 select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=hub_id;
 if found and h.data->'clientGlobalReceiptV9976'->>'reference'=p_ref::text then
  if h.deleted_at is not null or h.data->'clientGlobalReceiptV9976'->'request' is distinct from req or h.data->'clientGlobalReceiptV9976'->>'actor' is distinct from actor::text then raise exception 'reference-conflict';end if;
  return h.data->'clientGlobalReceiptV9976';
 end if;
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and (x.data->'clientGlobalReceiptV9976'->>'reference'=p_ref::text or (x.data->'clientGlobalReceiptV9976'->'request'->>'clientId'=p_client and lower(x.data->'clientGlobalReceiptV9976'->'request'->>'document')=lower(trim(p_document))))) then raise exception 'receipt-already-registered';end if;
 select * into c from public.hlgb_records where module='clients' and entity_id=p_client and deleted_at is null;
 if not found or c.data->>'id' is distinct from p_client or c.data->>'active'='false' then raise exception 'client';end if;
 if p_existing is not null then
  if h.revision is distinct from p_existing_revision or h.deleted_at is not null or h.data->>'id' is distinct from p_existing or h.data->>'flow' is distinct from 'Entrada' or h.data->>'status' is distinct from 'Realizado' or (h.data->>'value')::numeric*100 is distinct from p_amount::numeric or h.data->>'realizedAt' is distinct from p_day::text or exists(select 1 from unnest(array['sourceType','sourceId','projectionInvoiceId','clientId','clientForecastLinkV9815','clientForecastGroupV9975','clientGlobalReceiptV9976']) k where nullif(h.data->>k,'') is not null) then raise exception 'existing-receipt-review';end if;
 else
  if h.entity_id is not null or exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.deleted_at is null and x.data->>'flow'='Entrada' and x.data->>'status'='Realizado' and coalesce(x.data->>'realizedAt',x.data->>'date')=p_day::text and (x.data->>'value')::numeric*100=p_amount and nullif(x.data->>'sourceType','') is null) then raise exception 'existing-receipt-candidate';end if;
 end if;
 if p_forecast is not null then
  select * into f from public.hlgb_records where module='hubFinanceEntries' and entity_id=p_forecast and deleted_at is null;
  if not found or f.revision<>p_forecast_revision or f.data->>'flow' is distinct from 'Entrada' or f.data->>'status' is distinct from 'Previsto' or f.data->'clientForecastGroupV9975'->'request'->>'clientId' is distinct from p_client or jsonb_typeof(f.data->'clientForecastGroupV9975'->'noteIds') is distinct from 'array' then raise exception 'forecast-review';end if;
  group_ids:=array(select jsonb_array_elements_text(f.data->'clientForecastGroupV9975'->'noteIds'));
  if cardinality(group_ids)=0 or cardinality(group_ids)>50 then raise exception 'forecast-group';end if;
  select coalesce(sum((data->>'remaining')::numeric),0) into group_remaining from public.hlgb_records where module='projectionInvoices' and deleted_at is null and entity_id=any(group_ids) and data->>'clientId'=p_client;
  if (select count(*) from public.hlgb_records where module='projectionInvoices' and deleted_at is null and entity_id=any(group_ids) and data->>'clientId'=p_client)<>cardinality(group_ids) or group_remaining is distinct from (f.data->>'value')::numeric then raise exception 'forecast-balance';end if;
 end if;
 for s in select value from jsonb_array_elements(p_selected) loop
  if nullif(s->>'noteId','') is null or nullif(s->>'titleId','') is null or coalesce(s->>'noteRevision','') !~ '^[1-9][0-9]{0,15}$' or coalesce(s->>'titleRevision','') !~ '^[1-9][0-9]{0,15}$' or coalesce(s->>'amountCents','') !~ '^[1-9][0-9]{0,12}$' or (s->>'noteId')=any(ids) or (s->>'titleId')=any(titles) then raise exception 'selection';end if;
  select * into n from public.hlgb_records where module='projectionInvoices' and entity_id=s->>'noteId' and deleted_at is null;
  if not found then raise exception 'note';end if;
  select * into t from public.hlgb_records where module='finance' and entity_id=s->>'titleId' and deleted_at is null;
  if not found then raise exception 'title';end if;
  if n.revision<>(s->>'noteRevision')::bigint or t.revision<>(s->>'titleRevision')::bigint or n.data->>'id' is distinct from n.entity_id or t.data->>'id' is distinct from t.entity_id or n.data->>'clientId' is distinct from p_client or t.data->>'clientId' is distinct from p_client or t.data->>'projectionInvoiceId' is distinct from n.entity_id or coalesce(n.data->>'status','') not in ('Pendente','Parcial') or t.data->>'status' is distinct from n.data->>'status' or coalesce(n.data->>'migratedToNoteQueueV9223','false')='true' or jsonb_typeof(n.data->'items') is distinct from 'array' or exists(select 1 from jsonb_array_elements(n.data->'items') i where i->>'source'='faction_delivery_v9140') or coalesce(n.data->>'issueDate',n.data->>'date','') !~ '^\d{4}-\d{2}-\d{2}$' or coalesce(n.data->>'issueDate',n.data->>'date')::date>p_day then raise exception 'note-title-review';end if;
  if (select count(*) from public.hlgb_records where module='finance' and deleted_at is null and data->>'projectionInvoiceId'=n.entity_id)<>1 then raise exception 'duplicate-title';end if;
  if jsonb_typeof(coalesce(n.data->'paymentHistory','[]')) is distinct from 'array' or jsonb_typeof(coalesce(n.data->'acertoReturnsV9565','[]')) is distinct from 'array' then raise exception 'history';end if;
  if exists(select 1 from jsonb_array_elements(coalesce(n.data->'paymentHistory','[]')) e group by e->>'id' having count(*)>1 or coalesce(e->>'id','')='') or exists(select 1 from jsonb_array_elements(coalesce(n.data->'acertoReturnsV9565','[]')) e group by e->>'id' having count(*)>1 or coalesce(e->>'id','')='') then raise exception 'history';end if;
  if exists(select 1 from jsonb_array_elements(coalesce(n.data->'paymentHistory','[]')) e where coalesce((e->>'value')::numeric,0)<=0 or (e->>'value')::numeric*100<>trunc((e->>'value')::numeric*100)) then raise exception 'history-values';end if;
  select coalesce(sum((e->>'value')::numeric),0) into paid from jsonb_array_elements(coalesce(n.data->'paymentHistory','[]')) e;
  select coalesce(sum((e->>'value')::numeric),0) into credit from jsonb_array_elements(coalesce(n.data->'acertoReturnsV9565','[]')) e where coalesce(e->>'reversedAt','')='';
  avail:=(n.data->>'remaining')::numeric;total:=(n.data->>'value')::numeric;applied:=(s->>'amountCents')::bigint;
  if avail is null or avail<=0 or avail*100<>trunc(avail*100) or applied>avail*100 or paid is distinct from (n.data->>'paid')::numeric or total-paid-credit is distinct from avail or (t.data->>'value')::numeric is distinct from total or (t.data->>'paid')::numeric is distinct from paid or (t.data->>'remaining')::numeric is distinct from avail or coalesce((t.data->>'creditReturnsV9565')::numeric,0) is distinct from credit then raise exception 'balance-review';end if;
  if p_forecast is not null and not(n.entity_id=any(group_ids)) then raise exception 'forecast-membership';end if;
  if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.deleted_at is null and x.entity_id is distinct from p_forecast and x.data->>'status'='Previsto' and (x.data->>'projectionInvoiceId'=n.entity_id or x.data->>'sourceId'=t.entity_id or x.data->'clientForecastGroupV9975'->'noteIds' ? n.entity_id)) then raise exception 'competing-forecast';end if;
  ids:=array_append(ids,n.entity_id);titles:=array_append(titles,t.entity_id);selected_sum:=selected_sum+applied;
  new_status:=case when avail*100=applied then 'Pago' else 'Parcial' end;
  event:=jsonb_build_object('id','client-receipt-'||p_ref||':'||n.entity_id,'value',applied::numeric/100,'method',p_method,'date',p_day,'globalPaymentReference9775',p_ref,'hubId',hub_id,'actorId',actor,'createdAt',now());
  payload:=n.data||jsonb_build_object('paymentHistory',coalesce(n.data->'paymentHistory','[]')||jsonb_build_array(event),'paid',paid+applied::numeric/100,'remaining',avail-applied::numeric/100,'status',new_status,'acertoCreditTotalV9565',credit,'updatedAt',now());
  select * into ack from public.hlgb_save_record('projectionInvoices',n.entity_id,payload,n.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from n.revision+1 then raise exception 'note-save';end if;
  payload:=t.data||jsonb_build_object('paid',paid+applied::numeric/100,'remaining',avail-applied::numeric/100,'status',new_status,'creditReturnsV9565',credit,'updatedAt',now());
  select * into ack from public.hlgb_save_record('finance',t.entity_id,payload,t.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from t.revision+1 then raise exception 'title-save';end if;
  alloc:=alloc||jsonb_build_array(jsonb_build_object('noteId',n.entity_id,'titleId',t.entity_id,'amountCents',applied,'beforeCents',avail*100,'afterCents',avail*100-applied));
 end loop;
 residual:=p_amount-selected_sum;
 if residual<0 or (residual=0 and (p_account_revision is not null or p_account_before is not null)) or (residual>0 and (p_account_revision is null or p_account_before is null)) then raise exception 'allocation-total';end if;
 if residual>0 and exists(select 1 from public.hlgb_records x where x.module='projectionInvoices' and x.deleted_at is null and x.data->>'clientId'=p_client and x.data->>'status' in ('Pendente','Parcial') and coalesce((x.data->>'remaining')::numeric,0)>0) then raise exception 'open-notes-before-credit';end if;
 if p_forecast is not null then
  if selected_sum=0 then raise exception 'forecast-without-allocation';end if;
  payload:=f.data||jsonb_build_object('value',group_remaining-selected_sum::numeric/100,'status',case when group_remaining*100=selected_sum then 'Encerrado' else 'Previsto' end,'updatedAt',now(),'clientForecastReceiptsV9976',coalesce(f.data->'clientForecastReceiptsV9976','[]')||jsonb_build_array(jsonb_build_object('reference',p_ref,'amountCents',selected_sum,'hubId',hub_id,'at',now())));
  select * into ack from public.hlgb_save_record('hubFinanceEntries',p_forecast,payload,p_forecast_revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from p_forecast_revision+1 then raise exception 'forecast-save';end if;
 end if;
 receipt:=jsonb_build_object('reference',p_ref,'actor',actor,'at',now(),'request',req,'allocations',alloc,'hubId',hub_id,'amountCents',p_amount,'allocatedCents',selected_sum,'residualCents',residual,'reusedExisting',p_existing is not null);
 if p_existing is not null then payload:=h.data||jsonb_build_object('sourceType','client_global_receipt_v9815','sourceId',p_ref,'clientId',p_client,'clientGlobalReceiptV9976',receipt,'updatedAt',now());
 else payload:=jsonb_build_object('id',hub_id,'flow','Entrada','status','Realizado','value',p_amount::numeric/100,'date',p_day,'realizedAt',p_day,'method',p_method,'paymentMethod',p_method,'category','Vendas','description','Recebimento consolidado — '||coalesce(c.data->>'name',p_client),'person',coalesce(c.data->>'name',''),'sourceType','client_global_receipt_v9815','sourceId',p_ref,'clientId',p_client,'clientGlobalReceiptV9976',receipt,'createdAt',now(),'updatedAt',now());end if;
 select * into ack from public.hlgb_save_record('hubFinanceEntries',hub_id,payload,coalesce(p_existing_revision,0),false);
 if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from coalesce(p_existing_revision,0)+1 then raise exception 'hub-save';end if;
 if residual>0 then balance_result:=hlgb_client_ledger_private.apply_receipt_residual(p_client,p_ref,hub_id,p_account_revision,p_account_before,residual);end if;
 return receipt;
end$function$
;
revoke all on function public.hlgb_receive_client_consolidated_v2(text,uuid,date,text,bigint,jsonb,text,bigint,text,bigint,text,boolean,bigint,bigint) from public,anon;
grant execute on function public.hlgb_receive_client_consolidated_v2(text,uuid,date,text,bigint,jsonb,text,bigint,text,bigint,text,boolean,bigint,bigint) to authenticated;
