-- Applied migration 20261203005605. Actual cash refund, not bookkeeping-only correction.
alter table public.hlgb_client_balance_events drop constraint hlgb_client_balance_events_kind_check;
alter table public.hlgb_client_balance_events add constraint hlgb_client_balance_events_kind_check check(kind in ('opening','adjustment','receipt','receipt_refund'));
CREATE OR REPLACE FUNCTION hlgb_client_ledger_private.reverse_receipt_residual(p_client text, p_original uuid, p_ref uuid, p_hub text, p_residual bigint)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare a public.hlgb_client_accounts%rowtype; e public.hlgb_client_balance_events%rowtype; h public.hlgb_records%rowtype; uid uuid:=auth.uid(); after_amount bigint;
begin
 if uid is null or public.hlgb_pode_escrever_modulo('clients') is not true or public.hlgb_pode_escrever_modulo('finance') is not true or public.hlgb_pode_escrever_modulo('projectionInvoices') is not true or public.hlgb_pode_escrever_modulo('hubFinanceEntries') is not true then raise exception 'permission' using errcode='42501';end if;
 if p_ref is null or p_original is null or p_residual is null or p_residual<=0 then raise exception 'input';end if;
 perform pg_advisory_xact_lock(hashtextextended('hlgb-client-balance-operation:'||p_ref::text,0));
 perform pg_advisory_xact_lock(hashtextextended('hlgb-client-balance-account:'||p_client,0));
 select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=p_hub and deleted_at is null;
 if not found or h.data->>'sourceType' is distinct from 'client_global_refund_v9978' or h.data->>'status' is distinct from 'Realizado' or h.data->'clientGlobalRefundV9978'->>'reference' is distinct from p_ref::text or h.data->'clientGlobalRefundV9978'->>'originalReference' is distinct from p_original::text or h.data->'clientGlobalRefundV9978'->>'clientId' is distinct from p_client or h.data->'clientGlobalRefundV9978'->>'actor' is distinct from uid::text or (h.data->'clientGlobalRefundV9978'->>'residualCents')::bigint is distinct from p_residual then raise exception 'refund-proof';end if;
 select * into e from public.hlgb_client_balance_events where operation_id=p_original and client_id=p_client and kind='receipt';
 if not found or e.delta_cents is distinct from -p_residual then raise exception 'original-balance-event';end if;
 select * into a from public.hlgb_client_accounts where client_id=p_client for update;
 if not found or a.revision<>e.revision_after or a.independent_cents<>e.after_cents then raise exception 'account-changed-after-receipt';end if;
 after_amount:=a.independent_cents+p_residual;
 if after_amount is distinct from e.before_cents then raise exception 'balance-proof';end if;
 update public.hlgb_client_accounts set revision=a.revision+1,independent_cents=after_amount,updated_by=uid,updated_at=now() where client_id=p_client;
 insert into public.hlgb_client_balance_events(operation_id,client_id,kind,delta_cents,before_cents,after_cents,revision_before,revision_after,reason,recorded_by) values(p_ref,p_client,'receipt_refund',p_residual,a.independent_cents,after_amount,a.revision,a.revision+1,'Estorno com devolução de dinheiro '||p_original::text,uid);
end$function$
;
revoke all on function hlgb_client_ledger_private.reverse_receipt_residual(text,uuid,uuid,text,bigint) from public,anon,authenticated;
grant execute on function hlgb_client_ledger_private.reverse_receipt_residual(text,uuid,uuid,text,bigint) to authenticated;
CREATE OR REPLACE FUNCTION public.hlgb_refund_client_receipt(p_client text, p_hub text, p_revision bigint, p_ref uuid, p_day date, p_method text, p_document text, p_reason text, p_confirmed boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare h public.hlgb_records%rowtype; n public.hlgb_records%rowtype; t public.hlgb_records%rowtype; f public.hlgb_records%rowtype; o public.hlgb_records%rowtype; ack record; r jsonb; req jsonb; a jsonb; g jsonb; ev jsonb; hist jsonb; payload jsonb; result jsonb; forecasts jsonb; original uuid; refund_id text; actor uuid:=auth.uid(); amount bigint; residual bigint; part bigint; allocated bigint:=0; before_amount numeric; after_amount numeric; paid numeric; credit numeric; total numeric; old_status text; members text[]; restored numeric; observed numeric;
begin
 if actor is null or exists(select 1 from unnest(array['clients','projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_ler_modulo(m) is not true) or exists(select 1 from unnest(array['projectionInvoices','finance','hubFinanceEntries']) m where public.hlgb_pode_escrever_modulo(m) is not true) then raise exception 'permission' using errcode='42501';end if;
 if nullif(trim(p_client),'') is null or nullif(trim(p_hub),'') is null or p_revision is null or p_revision<1 or p_ref is null or p_day is null or p_day>(now() at time zone 'America/Sao_Paulo')::date or p_method is null or p_method not in ('PIX','Transferência','Dinheiro','Cheque','Outro') or p_document is null or length(trim(p_document)) not between 3 and 200 or p_reason is null or length(trim(p_reason)) not between 5 and 500 or p_confirmed is distinct from true then raise exception 'input';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 refund_id:='client-refund-'||p_ref;
 req:=jsonb_build_object('clientId',p_client,'hubId',p_hub,'expectedRevision',p_revision,'date',p_day,'method',p_method,'document',trim(p_document),'reason',trim(p_reason));
 select * into o from public.hlgb_records where module='hubFinanceEntries' and entity_id=refund_id;
 if found then
  if o.deleted_at is not null or o.data->'clientGlobalRefundV9978'->'request' is distinct from req or o.data->'clientGlobalRefundV9978'->>'actor' is distinct from actor::text then raise exception 'reference-conflict';end if;
  return o.data->'clientGlobalRefundV9978';
 end if;
 select * into h from public.hlgb_records where module='hubFinanceEntries' and entity_id=p_hub and deleted_at is null;
 if not found or h.revision<>p_revision or h.data->>'status' is distinct from 'Realizado' or h.data->>'flow' is distinct from 'Entrada' or h.data->>'sourceType' is distinct from 'client_global_receipt_v9815' or h.data->>'clientId' is distinct from p_client or h.data ? 'clientGlobalRefundV9978' then raise exception 'receipt-review';end if;
 r:=h.data->'clientGlobalReceiptV9976';original:=(r->>'reference')::uuid;amount:=(r->>'amountCents')::bigint;residual:=coalesce((r->>'residualCents')::bigint,0);
 if original is null or amount is null or amount<=0 or residual<0 or residual>amount or (h.data->>'value')::numeric*100 is distinct from amount::numeric or p_day<(r->'request'->>'date')::date or r->'request'->>'clientId' is distinct from p_client or jsonb_typeof(r->'allocations') is distinct from 'array' then raise exception 'receipt-proof';end if;
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.data->'clientGlobalRefundV9978'->>'originalReference'=original::text) then raise exception 'already-refunded';end if;
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.deleted_at is null and x.data->>'flow'='Saída' and x.data->>'status'='Realizado' and coalesce(x.data->>'realizedAt',x.data->>'date')=p_day::text and (x.data->>'value')::numeric*100=amount and nullif(x.data->>'sourceType','') is null) then raise exception 'existing-refund-candidate';end if;
 forecasts:=coalesce(r->'request'->'forecasts',case when nullif(r->'request'->>'forecast','') is not null then jsonb_build_array(jsonb_build_object('id',r->'request'->>'forecast')) else '[]'::jsonb end);
 if jsonb_typeof(forecasts) is distinct from 'array' then raise exception 'forecast-proof';end if;
 for g in select value from jsonb_array_elements(forecasts) loop
  select * into f from public.hlgb_records where module='hubFinanceEntries' and entity_id=g->>'id' and deleted_at is null;
  if not found or f.data->'clientForecastGroupV9975'->'request'->>'clientId' is distinct from p_client or f.data->'clientForecastReceiptsV9976'->-1->>'reference' is distinct from original::text or coalesce(f.data->>'status','') not in ('Previsto','Encerrado') then raise exception 'forecast-changed-after-receipt';end if;
  members:=array(select jsonb_array_elements_text(f.data->'clientForecastGroupV9975'->'noteIds'));
  select coalesce(sum((data->>'remaining')::numeric),0) into observed from public.hlgb_records where module='projectionInvoices' and entity_id=any(members) and deleted_at is null;
  if observed is distinct from (f.data->>'value')::numeric then raise exception 'forecast-balance';end if;
 end loop;
 for a in select value from jsonb_array_elements(r->'allocations') loop
  part:=(a->>'amountCents')::bigint;before_amount:=(a->>'beforeCents')::numeric/100;after_amount:=(a->>'afterCents')::numeric/100;
  if part is null or part<=0 or before_amount-after_amount is distinct from part::numeric/100 then raise exception 'allocation-proof';end if;
  select * into n from public.hlgb_records where module='projectionInvoices' and entity_id=a->>'noteId' and deleted_at is null;
  if not found then raise exception 'note';end if;
  select * into t from public.hlgb_records where module='finance' and entity_id=a->>'titleId' and deleted_at is null;
  if not found or n.data->>'clientId' is distinct from p_client or t.data->>'clientId' is distinct from p_client or t.data->>'projectionInvoiceId' is distinct from n.entity_id or (n.data->>'remaining')::numeric is distinct from after_amount or (t.data->>'remaining')::numeric is distinct from after_amount or jsonb_typeof(n.data->'paymentHistory') is distinct from 'array' then raise exception 'note-changed-after-receipt';end if;
  hist:=n.data->'paymentHistory';ev:=hist->-1;
  if ev->>'globalPaymentReference9775' is distinct from original::text or ev->>'hubId' is distinct from p_hub or (ev->>'value')::numeric*100 is distinct from part::numeric then raise exception 'payment-changed-after-receipt';end if;
  if (select count(*) from jsonb_array_elements(hist) v where v->>'globalPaymentReference9775'=original::text)<>1 then raise exception 'duplicate-payment';end if;
  select coalesce(sum((v->>'value')::numeric),0) into paid from jsonb_array_elements(hist) v;
  select coalesce(sum((v->>'value')::numeric),0) into credit from jsonb_array_elements(coalesce(n.data->'acertoReturnsV9565','[]')) v where coalesce(v->>'reversedAt','')='';
  total:=(n.data->>'value')::numeric;
  if paid is distinct from (n.data->>'paid')::numeric or paid is distinct from (t.data->>'paid')::numeric or total is distinct from (t.data->>'value')::numeric or total-paid-credit is distinct from after_amount or coalesce((t.data->>'creditReturnsV9565')::numeric,0) is distinct from credit then raise exception 'balance-review';end if;
  paid:=paid-part::numeric/100;old_status:=case when paid+credit>0 then 'Parcial' else 'Pendente' end;
  payload:=n.data||jsonb_build_object('paymentHistory',hist-(jsonb_array_length(hist)-1),'paid',paid,'remaining',before_amount,'status',old_status,'clientRefundHistoryV9978',coalesce(n.data->'clientRefundHistoryV9978','[]')||jsonb_build_array(jsonb_build_object('receipt',ev,'refundReference',p_ref,'day',p_day,'reason',trim(p_reason),'actor',actor,'at',now())),'updatedAt',now());
  select * into ack from public.hlgb_save_record('projectionInvoices',n.entity_id,payload,n.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from n.revision+1 then raise exception 'note-save';end if;
  payload:=t.data||jsonb_build_object('paid',paid,'remaining',before_amount,'status',old_status,'updatedAt',now());
  select * into ack from public.hlgb_save_record('finance',t.entity_id,payload,t.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from t.revision+1 then raise exception 'title-save';end if;
  allocated:=allocated+part;
 end loop;
 if allocated+residual<>amount then raise exception 'refund-total';end if;
 for g in select value from jsonb_array_elements(forecasts) loop
  select * into f from public.hlgb_records where module='hubFinanceEntries' and entity_id=g->>'id' and deleted_at is null;
  part:=(f.data->'clientForecastReceiptsV9976'->-1->>'amountCents')::bigint;
  restored:=(f.data->>'value')::numeric+part::numeric/100;
  members:=array(select jsonb_array_elements_text(f.data->'clientForecastGroupV9975'->'noteIds'));
  select coalesce(sum((data->>'remaining')::numeric),0) into observed from public.hlgb_records where module='projectionInvoices' and entity_id=any(members) and deleted_at is null;
  if part is null or part<=0 or restored is distinct from observed then raise exception 'forecast-restore';end if;
  payload:=f.data||jsonb_build_object('value',restored,'status','Previsto','clientForecastReceiptsV9976',(f.data->'clientForecastReceiptsV9976')-(jsonb_array_length(f.data->'clientForecastReceiptsV9976')-1),'clientForecastRefundsV9978',coalesce(f.data->'clientForecastRefundsV9978','[]')||jsonb_build_array(jsonb_build_object('originalReference',original,'reference',p_ref,'amountCents',part,'at',now())),'updatedAt',now());
  select * into ack from public.hlgb_save_record('hubFinanceEntries',f.entity_id,payload,f.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from f.revision+1 then raise exception 'forecast-save';end if;
 end loop;
 result:=jsonb_build_object('reference',p_ref,'originalReference',original,'clientId',p_client,'actor',actor,'request',req,'hubId',refund_id,'amountCents',amount,'residualCents',residual,'at',now());
 payload:=jsonb_build_object('id',refund_id,'flow','Saída','status','Realizado','value',amount::numeric/100,'date',p_day,'realizedAt',p_day,'method',p_method,'paymentMethod',p_method,'category','Estorno de recebimentos','description','Devolução de recebimento consolidado','person',coalesce(h.data->>'person',''),'sourceType','client_global_refund_v9978','sourceId',p_ref,'clientId',p_client,'clientGlobalRefundV9978',result,'createdAt',now(),'updatedAt',now());
 select * into ack from public.hlgb_save_record('hubFinanceEntries',refund_id,payload,0,false);
 if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from 1 then raise exception 'refund-save';end if;
 payload:=h.data||jsonb_build_object('clientGlobalRefundV9978',result,'updatedAt',now());
 select * into ack from public.hlgb_save_record('hubFinanceEntries',p_hub,payload,p_revision,false);
 if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from p_revision+1 then raise exception 'receipt-mark';end if;
 if residual>0 then perform hlgb_client_ledger_private.reverse_receipt_residual(p_client,original,p_ref,refund_id,residual);end if;
 return result;
end$function$
;
revoke all on function public.hlgb_refund_client_receipt(text,text,bigint,uuid,date,text,text,text,boolean) from public,anon;
grant execute on function public.hlgb_refund_client_receipt(text,text,bigint,uuid,date,text,text,text,boolean) to authenticated;