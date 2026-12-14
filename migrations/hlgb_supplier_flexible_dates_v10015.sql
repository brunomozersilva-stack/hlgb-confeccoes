-- Allow explicitly confirmed custom installment dates while preserving atomic activation, revisions and original totals.
create or replace function public.hlgb_activate_supplier_agreement_v10003(p_id text,p_revision bigint,p_confirmed boolean,p_unmatched_confirmed boolean)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare d public.hlgb_records%rowtype; r public.hlgb_records%rowtype; ack record; item jsonb; payload jsonb; a jsonb; notes text[]:='{}'; hubs text[]:='{}'; total bigint:=0; matched bigint:=0; amount bigint; paid bigint; schedule_total bigint:=0; idx integer:=0; due date; first_due date; expected_due date; supplier text; ref text; manual_total boolean:=false; notes_total bigint:=0; old_debt public.hlgb_records%rowtype; old_ref text; source_balance bigint; tx_count integer:=0; custom_dates boolean:=false; previous_due date;
begin
 if auth.uid() is null or exists(select 1 from unnest(array['supplierDebts','purchases','hubFinanceEntries','supplierDebtTransactions']) m where public.hlgb_pode_ler_modulo(m) is not true or public.hlgb_pode_escrever_modulo(m) is not true) or public.hlgb_pode_ler_modulo('suppliers') is not true or public.hlgb_pode_ler_modulo('finance') is not true then raise exception 'permission' using errcode='42501';end if;
 if p_confirmed is not true or p_id is null or p_revision is null then raise exception 'confirmation';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 select * into d from public.hlgb_records where module='supplierDebts' and entity_id=p_id and deleted_at is null;
 if not found or d.data->>'kind' is distinct from 'supplier_negotiation_draft_v10002' or d.data->>'id' is distinct from p_id then raise exception 'draft';end if;
 if d.data?'supplierAgreementV10003' then return jsonb_build_object('id',p_id,'status',d.data->>'status','revision',d.revision);end if;
 if d.revision<>p_revision or d.data->>'active' is distinct from 'false' or d.data->>'status' is distinct from 'Rascunho' then raise exception 'revision';end if;
 supplier:=d.data->>'supplierId'; ref:=p_id;
 if nullif(supplier,'') is null or not exists(select 1 from public.hlgb_records where module='suppliers' and entity_id=supplier and deleted_at is null and data->>'name'=d.data->>'supplierName') then raise exception 'supplier';end if;
 old_ref:=d.data->'sourceDebtV10014'->>'id';
 if old_ref is not null then
  if old_ref=p_id or d.data->'manualTotalV10013' is distinct from 'true'::jsonb then raise exception 'source-debt';end if;
  select * into old_debt from public.hlgb_records where module='supplierDebts' and entity_id=old_ref and deleted_at is null;
  if not found or old_debt.revision is distinct from (d.data->'sourceDebtV10014'->>'revision')::bigint or old_debt.data->>'supplierId' is distinct from supplier or coalesce(old_debt.data->>'active','true')<>'true' or old_debt.data?'supplierAgreementV10003' or old_debt.data?'kind' or coalesce(old_debt.data->>'originalValue','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' then raise exception 'source-debt-changed';end if;
  source_balance:=((old_debt.data->>'originalValue')::numeric*100)::bigint;
  if source_balance is distinct from (d.data->'sourceDebtV10014'->>'original')::bigint or jsonb_typeof(d.data->'sourceDebtV10014'->'history') is distinct from 'array' then raise exception 'source-debt-value';end if;
  for r in select * from public.hlgb_records where module='supplierDebtTransactions' and deleted_at is null and data->>'debtId'=old_ref and coalesce(data->>'status','')<>'Cancelado' loop
   if coalesce(r.data->>'value','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' or coalesce(r.data->>'type','') not in ('Pagamento','Abatimento','Juros','Acréscimo') then raise exception 'source-debt-history';end if;
   amount:=((r.data->>'value')::numeric*100)::bigint;
   if amount<=0 or not exists(select 1 from jsonb_array_elements(d.data->'sourceDebtV10014'->'history') h where h->>'id'=r.entity_id and h->>'type'=r.data->>'type' and (h->>'amount')::bigint=amount) then raise exception 'source-debt-history-changed';end if;
   tx_count:=tx_count+1;source_balance:=source_balance+case when r.data->>'type' in ('Pagamento','Abatimento') then -amount else amount end;
  end loop;
  if tx_count<>jsonb_array_length(d.data->'sourceDebtV10014'->'history') or source_balance<=0 or source_balance is distinct from (d.data->'sourceDebtV10014'->>'balance')::bigint or source_balance is distinct from (d.data->>'balanceCents')::bigint then raise exception 'source-debt-balance';end if;
 end if;
 if exists(select 1 from public.hlgb_records where module='supplierDebts' and deleted_at is null and entity_id<>p_id and entity_id is distinct from old_ref and data->>'supplierId'=supplier and coalesce(data->>'active','true')='true') then raise exception 'existing-debt';end if;
 manual_total:=coalesce(d.data->'manualTotalV10013'='true'::jsonb,false);
 if jsonb_typeof(d.data->'notesSnapshot') is distinct from 'array' or jsonb_array_length(d.data->'notesSnapshot') not between (case when manual_total then 0 else 1 end) and 200 or jsonb_typeof(d.data->'hubSnapshot') is distinct from 'array' or jsonb_array_length(d.data->'hubSnapshot')>200 or jsonb_typeof(d.data->'schedule') is distinct from 'array' or jsonb_array_length(d.data->'schedule') not between 1 and 120 then raise exception 'scope';end if;
 for item in select value from jsonb_array_elements(d.data->'notesSnapshot') loop
  if nullif(item->>'id','') is null or item->>'id'=any(notes) then raise exception 'note-id';end if;
  select * into r from public.hlgb_records where module='purchases' and entity_id=item->>'id' and deleted_at is null;
  if not found or r.revision is distinct from (item->>'revision')::bigint or r.data->>'id' is distinct from r.entity_id or r.data->>'supplierId' is distinct from supplier or r.data->>'invoiceNumber' is distinct from item->>'invoice' or r.data->>'status' not in ('Pendente','Parcial','Em aberto','Vencido','Aberto','A pagar') or r.data?'supplierAgreementV10003' or r.data?'supplierDebtId' then raise exception 'note-changed';end if;
  if coalesce(r.data->>'total','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' or coalesce(r.data->>'paid',r.data->>'paidAmount','0') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' or (r.data->>'status'='Parcial' and r.data->>'paid' is null and r.data->>'paidAmount' is null) or (r.data->>'paid' is not null and r.data->>'paidAmount' is not null and (r.data->>'paid')::numeric<>(r.data->>'paidAmount')::numeric) then raise exception 'note-value';end if;
  amount:=((r.data->>'total')::numeric*100)::bigint;paid:=(coalesce(r.data->>'paid',r.data->>'paidAmount','0')::numeric*100)::bigint;
  if amount<=paid or amount is distinct from (item->>'gross')::bigint or paid is distinct from (item->>'paid')::bigint or amount-paid is distinct from (item->>'balance')::bigint then raise exception 'note-balance';end if;
  if exists(select 1 from public.hlgb_records f where f.module='finance' and f.deleted_at is null and (f.data->>'purchaseId'=r.entity_id or f.data->>'sourcePurchaseId'=r.entity_id or (f.data->>'supplierId'=supplier and f.data->>'type'='Pagar' and f.data->>'status'<>'Pago'))) then raise exception 'finance-link-review';end if;
  if exists(select 1 from public.hlgb_records h where h.module='hubFinanceEntries' and h.deleted_at is null and h.data->>'status'='Previsto' and (h.data->>'purchaseId'=r.entity_id or h.data->>'sourcePurchaseId'=r.entity_id or h.data->>'sourceId'=r.entity_id)) then raise exception 'existing-linked-forecast-review';end if;
  notes:=array_append(notes,r.entity_id);total:=total+amount-paid;
 end loop;
 if exists(select 1 from public.hlgb_records p where p.module='purchases' and p.deleted_at is null and p.data->>'supplierId'=supplier and p.data->>'status' in ('Pendente','Parcial','Em aberto','Vencido','Aberto','A pagar') and not(p.entity_id=any(notes))) then raise exception 'new-purchase-review';end if;
 if manual_total then
  notes_total:=total;
  if coalesce(d.data->>'balanceCents','') !~ '^[0-9]{1,12}$' or coalesce(d.data->>'notesBalanceCents','') !~ '^[0-9]{1,12}$' or (d.data->>'notesBalanceCents')::bigint is distinct from notes_total or length(trim(coalesce(d.data->>'manualReason',''))) not between 3 and 500 then raise exception 'manual-balance-review';end if;
  if exists(select 1 from public.hlgb_records f where f.module='finance' and f.deleted_at is null and f.data->>'supplierId'=supplier and f.data->>'type'='Pagar' and f.data->>'status'<>'Pago') then raise exception 'finance-link-review';end if;
  if exists(select 1 from public.hlgb_records p where p.module='purchases' and p.deleted_at is null and p.data->>'supplierId'=supplier and coalesce(p.data->>'status','') not in ('Pago','Renegociada','Pendente','Parcial','Em aberto','Vencido','Aberto','A pagar')) then raise exception 'purchase-status-review';end if;
  total:=(d.data->>'balanceCents')::bigint;
 end if;
 for item in select value from jsonb_array_elements(d.data->'hubSnapshot') loop
  if nullif(item->>'id','') is null or item->>'id'=any(hubs) then raise exception 'hub-id';end if;
  select * into r from public.hlgb_records where module='hubFinanceEntries' and entity_id=item->>'id' and deleted_at is null;
  if not found or r.revision is distinct from (item->>'revision')::bigint or r.data->>'flow' is distinct from 'Saída' or r.data->>'status' is distinct from 'Previsto' or nullif(r.data->>'sourceType','') is not null or nullif(r.data->>'sourceId','') is not null or r.data?'supplierAgreementV10003' or coalesce(r.data->>'kind','') like 'hub_settings%' or coalesce(r.data->>'value','') !~ '^[0-9]{1,12}(\.[0-9]{1,2})?$' then raise exception 'hub-changed';end if;
  amount:=((r.data->>'value')::numeric*100)::bigint;
  if amount<=0 or amount is distinct from (item->>'amount')::bigint or r.data->>'date' is distinct from item->>'date' or coalesce(r.data->>'description',r.data->>'category','') is distinct from item->>'description' then raise exception 'hub-value';end if;
  hubs:=array_append(hubs,r.entity_id);matched:=matched+amount;
 end loop;
 if total<=0 or total is distinct from (d.data->>'balanceCents')::bigint or total::numeric/100 is distinct from (d.data->>'originalValue')::numeric or matched>total or matched is distinct from (d.data->>'hubMatchedCents')::bigint or total-matched is distinct from (d.data->>'unmatchedCents')::bigint or (matched<total and p_unmatched_confirmed is not true) then raise exception 'unmatched-balance';end if;
 custom_dates:=coalesce(d.data->'customDatesV10015'='true'::jsonb,false);
 if custom_dates and coalesce(d.data->>'payrollPolicyV10015','') not in ('allow','avoid') then raise exception 'schedule-policy';end if;
 first_due:=(d.data->>'firstDate')::date;
 if first_due<(now() at time zone 'America/Sao_Paulo')::date or d.data->>'frequency' not in ('weekly','fortnightly','monthly') then raise exception 'schedule-date';end if;
 for item in select value from jsonb_array_elements(d.data->'schedule') loop
  idx:=idx+1;due:=(item->>'date')::date;amount:=(item->>'amount')::bigint;
  expected_due:=case d.data->>'frequency' when 'weekly' then first_due+7*(idx-1) when 'fortnightly' then first_due+15*(idx-1) else (first_due+make_interval(months=>idx-1))::date end;
  if (item->>'number')::integer is distinct from idx or due is null or amount is null or amount<=0 or (not custom_dates and due is distinct from expected_due) or (custom_dates and (coalesce(item->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' or due<(now() at time zone 'America/Sao_Paulo')::date or (previous_due is not null and due<=previous_due))) then raise exception 'schedule';end if;
  previous_due:=due;
  schedule_total:=schedule_total+amount;
  if exists(select 1 from public.hlgb_records where module='hubFinanceEntries' and entity_id=ref||'-parcel-'||idx) then raise exception 'parcel-exists';end if;
 end loop;
 if schedule_total<>total then raise exception 'schedule-total';end if;
 perform set_config('hlgb.supplier_agreement_v10003','transaction',true);
 a:=jsonb_build_object('agreementId',ref,'actor',auth.uid(),'activatedAt',now());
 if old_ref is not null then
  payload:=old_debt.data||jsonb_build_object('active',false,'status','Replanejada','supplierAgreementV10003',a||jsonb_build_object('role','replacedDebt','remainingAtTransferCents',source_balance,'originalStatus',old_debt.data->>'status'));
  select * into ack from public.hlgb_save_record('supplierDebts',old_ref,payload,old_debt.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload then raise exception 'source-debt-save';end if;
 end if;
 for r in select * from public.hlgb_records where module='purchases' and entity_id=any(notes) loop
  payload:=r.data||jsonb_build_object('status','Renegociada','supplierDebtId',ref,'supplierAgreementV10003',a||jsonb_build_object('role','purchase','originalStatus',r.data->>'status'));
  select * into ack from public.hlgb_save_record(r.module,r.entity_id,payload,r.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload then raise exception 'purchase-save';end if;
 end loop;
 for r in select * from public.hlgb_records where module='hubFinanceEntries' and entity_id=any(hubs) loop
  payload:=r.data||jsonb_build_object('status','Encerrado','value',0,'supplierAgreementV10003',a||jsonb_build_object('role','replaced','originalValue',r.data->'value','originalStatus',r.data->>'status'));
  select * into ack from public.hlgb_save_record(r.module,r.entity_id,payload,r.revision,false);
  if ack.applied is distinct from true or ack.data is distinct from payload then raise exception 'hub-replace';end if;
 end loop;
 for item in select value from jsonb_array_elements(d.data->'schedule') loop
  ref:=p_id||'-parcel-'||(item->>'number');
  payload:=jsonb_build_object('id',ref,'flow','Saída','status','Previsto','date',item->>'date','value',(item->>'amount')::numeric/100,'description','Parcela '||(item->>'number')||' — '||(d.data->>'supplierName'),'category','Dívidas fornecedores','person',d.data->>'supplierName','sourceType','supplier_agreement_installment','sourceId',ref,'supplierAgreementV10003',a||jsonb_build_object('role','installment','number',(item->>'number')::int),'createdAt',now());
  select * into ack from public.hlgb_save_record('hubFinanceEntries',ref,payload,0,false);
  if ack.applied is distinct from true or ack.data is distinct from payload then raise exception 'parcel-save';end if;
 end loop;
 payload:=d.data||jsonb_build_object('active',true,'status','Ativa','startDate',(now() at time zone 'America/Sao_Paulo')::date,'supplierAgreementV10003',a||jsonb_build_object('role','agreement'),'remainingCents',total);
 select * into ack from public.hlgb_save_record('supplierDebts',p_id,payload,d.revision,false);
 if ack.applied is distinct from true or ack.data is distinct from payload then raise exception 'agreement-save';end if;
 perform set_config('hlgb.supplier_agreement_v10003','',true);
 return jsonb_build_object('id',p_id,'status','Ativa','revision',ack.revision,'amountCents',total);
end$$;
revoke all on function public.hlgb_activate_supplier_agreement_v10003(text,bigint,boolean,boolean) from public,anon;
grant execute on function public.hlgb_activate_supplier_agreement_v10003(text,bigint,boolean,boolean) to authenticated;
