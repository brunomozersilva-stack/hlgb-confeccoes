create function public.hlgb_settle_faction_week(p_owner text,p_week date,p_ref uuid,p_date date,p_method text,p_expected jsonb,p_amount bigint)
returns jsonb language plpgsql security invoker set search_path='' as $body$
declare m public.hlgb_records%rowtype; r public.hlgb_records%rowtype; f public.hlgb_records%rowtype; ack record; payload jsonb;
 h jsonb; adj jsonb; day date; qty bigint; rate bigint; val bigint; total bigint:=0; count_matches bigint; selected jsonb:='[]'; req jsonb; item jsonb; ids text[]:='{}'; groups text[]:='{}'; history jsonb; hub_id text;
begin
 if auth.uid() is null or public.hlgb_pode_escrever_modulo('factionPayments') is not true
    or public.hlgb_pode_escrever_modulo('hubFinanceEntries') is not true
    or exists(select 1 from unnest(array['factionMasters','factions','factionPayments','hubFinanceEntries']) k where public.hlgb_pode_ler_modulo(k) is not true) then raise exception 'permission' using errcode='42501';end if;
 if p_owner is null or p_week is null or extract(isodow from p_week)<>1 or p_ref is null or p_date is null or p_date>(now() at time zone 'America/Sao_Paulo')::date or p_date<p_week or p_method is null or p_method not in ('PIX','Transferência','Dinheiro','Cheque','Outro') or p_amount is null or p_amount<=0 or jsonb_typeof(p_expected) is distinct from 'array' or jsonb_array_length(p_expected) not between 1 and 500 then raise exception 'input';end if;
 lock table public.hlgb_records in share row exclusive mode nowait;
 req:=jsonb_build_object('owner',p_owner,'week',p_week,'date',p_date,'method',p_method,'items',p_expected,'amountCents',p_amount);
 hub_id:='faction-week-'||p_ref;
 select * into r from public.hlgb_records where module='hubFinanceEntries' and entity_id=hub_id;
 if found then
  if r.deleted_at is not null or r.data->'weeklyRequest' is distinct from req then raise exception 'reference-conflict';end if;
  return jsonb_build_object('hubId',hub_id,'reference',p_ref,'amountCents',p_amount);
 end if;
 select * into m from public.hlgb_records where module='factionMasters' and entity_id=p_owner and deleted_at is null;
 if not found or m.data->>'id' is distinct from p_owner or coalesce(m.data->>'active','true')<>'true'
 or coalesce(m.data->>'factionRoleV9577','faccao')<>'faccao' or nullif(trim(m.data->>'name'),'') is null then raise exception 'owner';end if;
 if (select count(*) from public.hlgb_records where module='factionMasters' and deleted_at is null and coalesce(data->>'active','true')='true' and lower(trim(data->>'name'))=lower(trim(m.data->>'name')))<>1 then raise exception 'ambiguous-owner';end if;
 if exists(select 1 from public.hlgb_records where module='factionPayments' and deleted_at is null and data->>'status' in ('Pendente','Parcial') and lower(trim(data->>'factionName'))=lower(trim(m.data->>'name')) and nullif(data->>'factionMasterId','') is null) then raise exception 'Confirme os vínculos da facção.';end if;
 -- Determine membership from registered delivery evidence, never planned date.
 for r in select * from public.hlgb_records x where x.module='factionPayments' and x.deleted_at is null and x.data->>'factionMasterId'=p_owner and x.data->>'status' in ('Pendente','Parcial') order by x.entity_id collate "C" loop
  day:=null;qty:=null;
  if r.data->>'manual'='true' then
   if r.data->>'manualDeliveryOwnerV9875' is distinct from p_owner or coalesce(r.data->>'manualDeliveryDateV9875','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'Confirme a data real do grupo avulso.';end if;
   day:=(r.data->>'manualDeliveryDateV9875')::date;
  else
   select * into f from public.hlgb_records x where x.module='factions' and x.entity_id=r.data->>'factionServiceId' and x.deleted_at is null;
   if not found or lower(trim(f.data->>'name')) is distinct from lower(trim(m.data->>'name')) or coalesce(f.data->>'status','') in ('Cancelado','Excluído','Excluido') or jsonb_typeof(f.data->'deliveryHistory') is distinct from 'array' then raise exception 'delivery-source';end if;
   select count(*) into count_matches from jsonb_array_elements(f.data->'deliveryHistory') e where e->>'id'=r.data->>'deliveryId' and coalesce(e->>'deleted','false')<>'true' and coalesce(e->>'status','') not in ('Cancelado','Excluido','Excluído');

   if count_matches<>1 then raise exception 'duplicate-delivery-history';end if;
   select e into h from jsonb_array_elements(f.data->'deliveryHistory') e where e->>'id'=r.data->>'deliveryId' and coalesce(e->>'deleted','false')<>'true' and coalesce(e->>'status','') not in ('Cancelado','Excluido','Excluído');
   if coalesce(h->>'date','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then raise exception 'delivery-date';end if;
   day:=(h->>'date')::date;
  end if;
  if day<p_week or day>=p_week+7 then continue;end if;
  if r.data ?| array['previouslyPaidV95104','weeklySettlementV9883'] or coalesce(r.data->>'lastGroupSettlementId','')<>'' or day>p_date or r.data->>'id' is distinct from r.entity_id or lower(trim(r.data->>'factionName')) is distinct from lower(trim(m.data->>'name')) or r.data->>'status' is distinct from 'Pendente' or coalesce(r.data->>'paidAmount','0')::numeric<>0 or coalesce(r.data->>'discountAmount','0')::numeric<>0 or coalesce(r.data->'paymentHistory','[]') is distinct from '[]'::jsonb or coalesce(r.data->>'serviceModeV9577','faccao')<>'faccao' or coalesce(r.data->>'manualCanceledV9590','false')='true' then raise exception 'weekly-item-review';end if;
  if coalesce(r.data->>'quantity','') !~ '^[1-9][0-9]{0,6}$' or coalesce(r.data->>'unitPrice','') !~ '^[0-9]{1,10}([.][0-9]{1,20})?$' or coalesce(r.data->>'value','') !~ '^[0-9]{1,10}([.][0-9]{1,20})?$' then raise exception 'item-value';end if;
  qty:=(r.data->>'quantity')::bigint;
  if (r.data->>'unitPrice')::numeric*100<>trunc((r.data->>'unitPrice')::numeric*100) or (r.data->>'value')::numeric*100<>trunc((r.data->>'value')::numeric*100) then raise exception 'item-value';end if;
  rate:=((r.data->>'unitPrice')::numeric*100)::bigint;val:=((r.data->>'value')::numeric*100)::bigint;
  if rate<=0 or val<=0 or rate>1000000 or qty>1000000 then raise exception 'item-value';end if;
  if r.data->>'manual'='true' then
   if coalesce(r.data->>'manualKindV9566','product') not in ('product','service') or coalesce(r.data->>'travetaPricingVersion','')<>'' or coalesce(r.data->>'travetaDiscount','0')::numeric<>0 or coalesce(r.data->>'travetaDiscountUnitV9577','0')::numeric<>0 or coalesce(r.data->>'manualGroupId','')='' or coalesce(r.data->'manualDirectAdjustmentsV9591','[]') is distinct from '[]'::jsonb or coalesce(r.data->'manualApplicationsV9590','[]') is distinct from '[]'::jsonb or coalesce(r.data->'manualCorrectionsV9590','[]') is distinct from '[]'::jsonb or coalesce(r.data->>'travetaDiscountTotalV9577','0')::numeric<>0 then raise exception 'manual-review';end if;
   if exists(select 1 from public.hlgb_records x where x.module='factionPayments' and x.deleted_at is null and x.data->>'manualGroupId'=r.data->>'manualGroupId' and (x.data->>'manual' is distinct from 'true' or x.data->>'status' is distinct from 'Pendente' or x.data->>'factionMasterId' is distinct from p_owner or x.data->>'manualDeliveryOwnerV9875' is distinct from p_owner or x.data->>'manualDeliveryDateV9875' is distinct from r.data->>'manualDeliveryDateV9875')) then raise exception 'manual-group-review';end if;
   groups:=array_append(groups,r.data->>'manualGroupId');
  else
   if coalesce(h->>'qty','') !~ '^[1-9][0-9]{0,6}$' or (h->>'qty')::bigint<>qty or coalesce(f.data->>'done','0')::numeric<qty then raise exception 'delivery-quantity';end if;
   if (select count(*) from public.hlgb_records x where x.module='factionPayments' and x.deleted_at is null and x.data->>'factionServiceId'=f.entity_id and x.data->>'deliveryId'=h->>'id' and coalesce(x.data->>'manual','false')<>'true' and coalesce(x.data->>'status','') not in ('Cancelado','Excluido','Excluído'))<>1 then raise exception 'duplicate-delivery';end if;
   if coalesce(r.data->>'travetaPricingVersion','')<>'' or coalesce(f.data->>'travetaPricingVersion','')<>'' or coalesce(r.data->>'travetaDiscountTotalV9577','0')::numeric<>0 or coalesce(r.data->>'travetaDiscountUnitV9577','0')::numeric<>0 or coalesce(r.data->>'travetaDiscount','0')::numeric<>0 then raise exception 'special-pricing';end if;
   if r.data ? 'settlementAdjustmentV9879' then
    adj:=r.data->'settlementAdjustmentV9879';
    if r.data->'settlementAdjustmentHistoryV9901'->-1 is distinct from adj or not(adj ?& array['reference','actor','deliveredQuantity','payableQuantity','deliveryDate','unitCents','totalCents']) or nullif(adj->>'reference','') is null or (adj->>'deliveredQuantity')::bigint is distinct from qty or adj->>'deliveryDate' is distinct from day::text or (adj->>'unitCents')::bigint is distinct from rate or (adj->>'totalCents')::bigint is distinct from val then raise exception 'adjustment-proof';end if;
    qty:=(adj->>'payableQuantity')::bigint;
   end if;
  end if;
  if qty is null or qty<=0 or qty>(r.data->>'quantity')::bigint or qty*rate<>val then raise exception 'item-value';end if;
  selected:=selected||jsonb_build_array(jsonb_build_object('id',r.entity_id,'revision',r.revision,'amountCents',val));
  ids:=array_append(ids,r.entity_id);total:=total+val;
 end loop;
 if jsonb_array_length(selected)=0 or selected is distinct from p_expected or total<>p_amount then raise exception 'scope-or-value-changed';end if;
 -- Check individual, group and legacy source identifiers before creating the receipt.
 if exists(select 1 from public.hlgb_records x where x.module='hubFinanceEntries' and x.deleted_at is null and (x.entity_id=any(array(select 'fpayhub-'||v from unnest(ids) v)) or x.data->>'sourceId'=any(ids||groups) or x.data->>'sourcePaymentId'=any(ids) or x.data->>'factionPaymentId'=any(ids) or x.data->>'originalPaymentId'=any(ids) or (x.data->'paymentIds') ?| ids)) then raise exception 'linked-hub';end if;

 for item in select value from jsonb_array_elements(selected) loop
  select data into payload from public.hlgb_records where module='factionPayments' and entity_id=item->>'id';
  history:=jsonb_build_array(jsonb_build_object('id',p_ref::text||':'||(item->>'id'),'date',p_date,'paid',(item->>'amountCents')::numeric/100,'discount',0,'method',p_method,'groupSettlementId',p_ref,'groupWeek',p_week,'groupFaction',m.data->>'name'));
  payload:=payload||jsonb_build_object('status','Pago','paidAmount',(item->>'amountCents')::numeric/100,'paymentDate',p_date,'paymentMethod',p_method,'paymentHistory',history,'lastGroupSettlementId',p_ref,'weeklySettlementV9883',jsonb_build_object('hubId',hub_id,'week',p_week,'reference',p_ref,'actor',auth.uid()),'updatedAt',now());
  select * into ack from public.hlgb_save_record('factionPayments',item->>'id',payload,(item->>'revision')::bigint,false);
  if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from (item->>'revision')::bigint+1 then raise exception 'payment-save';end if;
 end loop;
 payload:=jsonb_build_object('id',hub_id,'flow','Saída','description','Acerto semanal — '||(m.data->>'name'),'status','Realizado','value',total::numeric/100,'date',p_date,'realizedAt',p_date,'paymentMethod',p_method,'category','Facções','person',m.data->>'name','sourceType','faction_weekly_settlement','sourceId',p_ref,'paymentIds',to_jsonb(ids),'weeklyRequest',req,'createdAt',now(),'updatedAt',now());
 select * into ack from public.hlgb_save_record('hubFinanceEntries',hub_id,payload,0,false);
 if ack.applied is distinct from true or ack.data is distinct from payload or ack.revision is distinct from 1::bigint then raise exception 'hub-save';end if;
 return jsonb_build_object('hubId',hub_id,'reference',p_ref,'amountCents',total);
end$body$;
revoke all on function public.hlgb_settle_faction_week(text,date,uuid,date,text,jsonb,bigint) from public,anon;
grant execute on function public.hlgb_settle_faction_week(text,date,uuid,date,text,jsonb,bigint) to authenticated;
