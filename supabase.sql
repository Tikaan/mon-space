-- Commentaires partagés du blog (à lancer une fois dans Supabase → SQL Editor → Run).
-- Tout le monde peut lire et ajouter un commentaire ; personne ne peut en modifier ou en supprimer,
-- sauf via la fonction supprimer_commentaire, protégée par le mot de passe de modération
-- que tu choisis dans l'admin du blog (onglet « Commentaires »).

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.comments (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  page text not null check (page ~ '^[a-z0-9-]{1,80}$'),            -- "livre-dor" ou l'adresse d'un article
  auteur text not null check (char_length(btrim(auteur)) between 1 and 30),
  texte text not null check (char_length(btrim(texte)) between 1 and 600)
);
create index if not exists comments_page_idx on public.comments (page, created_at);

alter table public.comments enable row level security;
drop policy if exists "lecture publique" on public.comments;
create policy "lecture publique" on public.comments for select to anon, authenticated using (true);
drop policy if exists "ajout public" on public.comments;
create policy "ajout public" on public.comments for insert to anon, authenticated with check (true);
-- la date est toujours mise par le serveur
revoke insert on public.comments from anon, authenticated;
grant insert (page, auteur, texte) on public.comments to anon, authenticated;
grant select on public.comments to anon, authenticated;

-- mot de passe de modération (stocké chiffré, invisible depuis le site)
create schema if not exists prive;
revoke all on schema prive from public, anon, authenticated;
create table if not exists prive.moderation (
  id int primary key default 1 check (id = 1),
  hash text not null
);

-- à appeler une seule fois depuis l'admin : définit le mot de passe s'il n'existe pas encore
create or replace function public.definir_moderation(p_pass text)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  if char_length(coalesce(p_pass, '')) < 8 then return false; end if;
  insert into prive.moderation (id, hash) values (1, extensions.crypt(p_pass, extensions.gen_salt('bf')))
  on conflict (id) do nothing;
  return found;
end $$;

-- supprime un commentaire si le mot de passe de modération est bon
create or replace function public.supprimer_commentaire(p_id bigint, p_pass text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  select m.hash = extensions.crypt(coalesce(p_pass, ''), m.hash) into ok from prive.moderation m where m.id = 1;
  if not coalesce(ok, false) then return false; end if;
  delete from public.comments where id = p_id;
  return true;
end $$;

revoke all on function public.definir_moderation(text) from public;
revoke all on function public.supprimer_commentaire(bigint, text) from public;
grant execute on function public.definir_moderation(text) to anon, authenticated;
grant execute on function public.supprimer_commentaire(bigint, text) to anon, authenticated;
