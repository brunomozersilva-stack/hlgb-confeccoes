create schema if not exists hlgb_cut_date_private;
revoke all on schema hlgb_cut_date_private from public,anon,authenticated;
grant usage on schema hlgb_cut_date_private to authenticated;
create function hlgb_cut_date_private.order_registration_dates_v9985(p_ids text[])
returns table(order_id text,registered_date date)
language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not public.hlgb_pode_ler_modulo('orders') or not public.hlgb_pode_ler_modulo('cuts') then raise exception 'permission denied'; end if;
 if p_ids is null or cardinality(p_ids)>500 or cardinality(p_ids)<1 or exists(select 1 from unnest(p_ids) x where x is null or length(x) not between 1 and 120) then raise exception 'invalid order IDs'; end if;
 return query
 with active as (select r.entity_id,r.revision,r.updated_at from public.hlgb_records r where r.module='orders' and r.deleted_at is null and r.entity_id=any(p_ids)),
 evidence as (select a.entity_id,a.updated_at from active a where a.revision=1
 union all select h.entity_id,h.updated_at from public.hlgb_record_history h join active a on a.entity_id=h.entity_id where h.module='orders' and h.revision=1 and h.deleted_at is null)
 select e.entity_id,(min(e.updated_at) at time zone 'America/Sao_Paulo')::date from evidence e group by e.entity_id having count(distinct e.updated_at)=1;
end $$;
revoke all on function hlgb_cut_date_private.order_registration_dates_v9985(text[]) from public,anon;
grant execute on function hlgb_cut_date_private.order_registration_dates_v9985(text[]) to authenticated;
create function public.hlgb_cut_order_registration_dates_v9985(p_ids text[]) returns table(order_id text,registered_date date)
language sql stable security invoker set search_path='' as $$ select * from hlgb_cut_date_private.order_registration_dates_v9985(p_ids) $$;
revoke all on function public.hlgb_cut_order_registration_dates_v9985(text[]) from public,anon;
grant execute on function public.hlgb_cut_order_registration_dates_v9985(text[]) to authenticated;
notify pgrst,'reload schema';