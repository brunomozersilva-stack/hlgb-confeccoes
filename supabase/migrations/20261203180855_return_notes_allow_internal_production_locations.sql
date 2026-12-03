CREATE OR REPLACE FUNCTION public.hlgb_validate_faction_return_note_v9985()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare x jsonb; f jsonb; destination_count bigint;
begin
 if auth.uid() is null then raise exception 'authenticated session required'; end if;
 if tg_op='UPDATE' then
  if old.status <> 'pending' or new.status not in ('completed','cancelled') then raise exception 'return already closed or invalid transition'; end if;
  new.closed_at=now();new.closed_by=auth.uid();return new;
 end if;
 select count(*) into destination_count from public.hlgb_records where module in ('factionMasters','productionLocations') and entity_id=new.faction_id and deleted_at is null;
 if destination_count<>1 then raise exception 'destination missing or ambiguous'; end if;
 select data into f from public.hlgb_records where module in ('factionMasters','productionLocations') and entity_id=new.faction_id and deleted_at is null and coalesce(data->>'active','true')<>'false';
 if f is null or nullif(btrim(f->>'name'),'') is null then raise exception 'active destination not found'; end if;
 new.faction_name=f->>'name';
 if jsonb_typeof(new.items)<>'array' or jsonb_array_length(new.items) not between 1 and 100 then raise exception 'invalid items'; end if;
 for x in select value from jsonb_array_elements(new.items) loop
  if jsonb_typeof(x)<>'object' or jsonb_typeof(x->'model') is distinct from 'string' or length(btrim(x->>'model')) not between 1 and 240 or jsonb_typeof(x->'quantity') is distinct from 'number' or (x->>'quantity') !~ '^[0-9]{1,7}$' or (x->>'quantity')::bigint<1
   or (x ? 'color' and (jsonb_typeof(x->'color')<>'string' or length(x->>'color')>100))
   or (x ? 'size' and (jsonb_typeof(x->'size')<>'string' or length(x->>'size')>100))
   or (x ? 'order' and (jsonb_typeof(x->'order')<>'string' or length(x->>'order')>100)) then raise exception 'invalid return line'; end if;
 end loop;
 return new;
end $function$;
