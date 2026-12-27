-- Buhorro: datos de cada persona y alta solo con invitación. Se puede correr más de una vez.
create table if not exists public.docs (
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  list text not null check (list in ('movs','cats','creds','cfg','cards','inv','goals','saves')),
  id text not null check (length(id) between 1 and 64),
  doc jsonb not null check (jsonb_typeof(doc) = 'object' and length(doc::text) <= 20000),
  updated_at timestamptz not null default now(),
  primary key (user_id, list, id)
);
alter table public.docs enable row level security;
revoke all on public.docs from anon, authenticated;
grant select, insert, update, delete on public.docs to authenticated;
drop policy if exists "cada quien lo suyo" on public.docs;
create policy "cada quien lo suyo" on public.docs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- El esquema private no se expone por la API.
create schema if not exists private;
revoke all on schema private from anon, authenticated;
create table if not exists private.invite (one boolean primary key default true check (one), code text not null);
insert into private.invite (code) values (replace(gen_random_uuid()::text, '-', '')) on conflict do nothing;

-- Sin el código del enlace de invitación no se crea la cuenta.
create or replace function private.check_invite() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.raw_user_meta_data->>'invite' is distinct from (select code from private.invite) then
    raise exception 'invitacion invalida';
  end if;
  new.raw_user_meta_data := new.raw_user_meta_data - 'invite';
  return new;
end $$;
drop trigger if exists check_invite on auth.users;
create trigger check_invite before insert on auth.users for each row execute function private.check_invite();
revoke all on function private.check_invite() from public;

-- Cada persona puede borrar su propia cuenta, y con ella todos sus datos (docs cae en cascada).
-- Pide haber puesto la contraseña hace menos de 5 minutos: una sesión abierta no alcanza.
create or replace function public.delete_my_account() returns void language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  entered numeric;
begin
  select max((a->>'timestamp')::numeric) into entered
    from jsonb_array_elements(coalesce(auth.jwt()->'amr', '[]'::jsonb)) a where a->>'method' = 'password';
  if me is null or entered is null or entered < extract(epoch from now()) - 300 then
    raise exception 'falta la contraseña' using errcode = '42501';
  end if;
  delete from auth.users where id = me;
end $$;
revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Ver el código:      select code from private.invite;
-- Cambiarlo (anula los enlaces anteriores, no las cuentas):
--   update private.invite set code = replace(gen_random_uuid()::text, '-', '');
