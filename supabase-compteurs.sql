-- Compteurs partagés du blog : visites et kudos des articles
-- (à lancer une fois dans Supabase → SQL Editor → Run, en plus de supabase.sql).
-- Tout le monde peut lire les compteurs ; on ne peut les changer que de +1 ou -1
-- à la fois, via la fonction compter() : pas d'accès direct à la table.

create table if not exists public.compteurs (
  cle text primary key check (cle = 'visites' or cle ~ '^kudos-[a-z0-9-]{1,80}$'),
  n bigint not null default 0 check (n >= 0)
);

alter table public.compteurs enable row level security;
drop policy if exists "lecture publique" on public.compteurs;
create policy "lecture publique" on public.compteurs for select to anon, authenticated using (true);
revoke insert, update, delete on public.compteurs from anon, authenticated;
grant select on public.compteurs to anon, authenticated;

-- +1 visite, ou +1 / -1 kudos ; renvoie la nouvelle valeur
create or replace function public.compter(p_cle text, p_delta int)
returns bigint language plpgsql security definer set search_path = '' as $$
declare v bigint;
begin
  if p_delta not in (1, -1) or (p_cle = 'visites' and p_delta <> 1) then return null; end if;
  insert into public.compteurs (cle, n) values (p_cle, greatest(p_delta, 0))
  on conflict (cle) do update set n = greatest(public.compteurs.n + p_delta, 0)
  returning n into v;
  return v;
end $$;

revoke all on function public.compter(text, int) from public;
grant execute on function public.compter(text, int) to anon, authenticated;
