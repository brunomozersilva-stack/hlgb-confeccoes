create table public.hlgb_faction_return_notes (
 id uuid primary key, note_number bigint generated always as identity unique,
 faction_id text not null, faction_name text not null,
 direction text not null check(direction in ('carry','pickup')),
 items jsonb not null check(jsonb_typeof(items)='array' and jsonb_array_length(items) between 1 and 100),
 reason text not null check(length(btrim(reason)) between 1 and 1000),
 planned_date date, status text not null default 'pending' check(status in ('pending','completed','cancelled')),
 created_at timestamptz not null default now(), created_by uuid not null default auth.uid(),
 closed_at timestamptz, closed_by uuid,
 check((status='pending' and closed_at is null and closed_by is null) or (status<>'pending' and closed_at is not null and closed_by is not null))
);
create index hlgb_faction_return_notes_pending_idx on public.hlgb_faction_return_notes(faction_id,note_number) where status='pending';
alter table public.hlgb_faction_return_notes enable row level security;
revoke all on public.hlgb_faction_return_notes from public, anon, authenticated;
grant select on public.hlgb_faction_return_notes to authenticated;
grant insert(id,faction_id,faction_name,direction,items,reason,planned_date) on public.hlgb_faction_return_notes to authenticated;
grant update(status) on public.hlgb_faction_return_notes to authenticated;
grant usage,select on sequence public.hlgb_faction_return_notes_note_number_seq to authenticated;
create policy return_notes_read on public.hlgb_faction_return_notes for select to authenticated using (auth.uid() is not null and (public.hlgb_pode_ler_modulo('factions') or public.hlgb_pode_ler_modulo('routePlans')));
create policy return_notes_create on public.hlgb_faction_return_notes for insert to authenticated with check (auth.uid() is not null and created_by=auth.uid() and public.hlgb_pode_escrever_modulo('factions'));
create policy return_notes_transition on public.hlgb_faction_return_notes for update to authenticated using (auth.uid() is not null and public.hlgb_pode_escrever_modulo('factions')) with check (auth.uid() is not null and public.hlgb_pode_escrever_modulo('factions'));
create function public.hlgb_validate_faction_return_note_v9985() returns trigger language plpgsql security invoker set search_path='' as $$
declare x jsonb; f jsonb;
begin
 if auth.uid() is null then raise exception 'authenticated session required'; end if;
 if tg_op='UPDATE' then
  if old.status <> 'pending' or new.status not in ('completed','cancelled') then raise exception 'return already closed or invalid transition'; end if;
  new.closed_at=now();new.closed_by=auth.uid();return new;
 end if;
 select data into f from public.hlgb_records where module='factionMasters' and entity_id=new.faction_id and deleted_at is null and coalesce(data->>'active','true')<>'false';
 if f is null or nullif(btrim(f->>'name'),'') is null then raise exception 'active faction not found'; end if;
 new.faction_name=f->>'name';
 if jsonb_typeof(new.items)<>'array' or jsonb_array_length(new.items) not between 1 and 100 then raise exception 'invalid items'; end if;
 for x in select value from jsonb_array_elements(new.items) loop
  if jsonb_typeof(x)<>'object' or jsonb_typeof(x->'model') is distinct from 'string' or length(btrim(x->>'model')) not between 1 and 240 or jsonb_typeof(x->'quantity') is distinct from 'number' or (x->>'quantity') !~ '^[0-9]{1,7}$' or (x->>'quantity')::bigint<1
   or (x ? 'color' and (jsonb_typeof(x->'color')<>'string' or length(x->>'color')>100))
   or (x ? 'size' and (jsonb_typeof(x->'size')<>'string' or length(x->>'size')>100))
   or (x ? 'order' and (jsonb_typeof(x->'order')<>'string' or length(x->>'order')>100)) then raise exception 'invalid return line'; end if;
 end loop;
 return new;
end $$;
revoke all on function public.hlgb_validate_faction_return_note_v9985() from public,anon,authenticated;
create trigger validate_faction_return_note before insert or update on public.hlgb_faction_return_notes for each row execute function public.hlgb_validate_faction_return_note_v9985();
create function public.hlgb_create_faction_return_note_v9985(p_id uuid,p_faction_id text,p_direction text,p_items jsonb,p_reason text,p_planned_date date)
returns setof public.hlgb_faction_return_notes language plpgsql security invoker set search_path='' as $$
declare v public.hlgb_faction_return_notes%rowtype;
begin
 if auth.uid() is null or not public.hlgb_pode_escrever_modulo('factions') then raise exception 'permission denied'; end if;
 select * into v from public.hlgb_faction_return_notes where id=p_id;
 if not found then
  insert into public.hlgb_faction_return_notes(id,faction_id,faction_name,direction,items,reason,planned_date) values(p_id,p_faction_id,'',p_direction,p_items,btrim(p_reason),p_planned_date) on conflict(id) do nothing;
  select * into v from public.hlgb_faction_return_notes where id=p_id;
 end if;
 if v.id is null or v.created_by<>auth.uid() or v.faction_id is distinct from p_faction_id or v.direction is distinct from p_direction or v.items is distinct from p_items or v.reason is distinct from btrim(p_reason) or v.planned_date is distinct from p_planned_date then raise exception 'return note identity conflict'; end if;
 return next v;
end $$;
revoke all on function public.hlgb_create_faction_return_note_v9985(uuid,text,text,jsonb,text,date) from public,anon;
grant execute on function public.hlgb_create_faction_return_note_v9985(uuid,text,text,jsonb,text,date) to authenticated;
create function public.hlgb_close_faction_return_note_v9985(p_id uuid,p_status text)
returns setof public.hlgb_faction_return_notes language plpgsql security invoker set search_path='' as $$
declare v public.hlgb_faction_return_notes%rowtype;
begin
 if auth.uid() is null or not public.hlgb_pode_escrever_modulo('factions') then raise exception 'permission denied'; end if;
 if p_status not in ('completed','cancelled') then raise exception 'invalid close status'; end if;
 select * into v from public.hlgb_faction_return_notes where id=p_id for update;
 if not found then raise exception 'return note not found'; end if;
 if v.status=p_status then return next v;return;end if;
 if v.status<>'pending' then raise exception 'return note already closed';end if;
 update public.hlgb_faction_return_notes set status=p_status where id=p_id and status='pending' returning * into v;
 return next v;
end $$;
revoke all on function public.hlgb_close_faction_return_note_v9985(uuid,text) from public,anon;
grant execute on function public.hlgb_close_faction_return_note_v9985(uuid,text) to authenticated;
notify pgrst,'reload schema';