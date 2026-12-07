-- Pseudo réservé + messages du propriétaire du blog.
-- À exécuter une fois dans Supabase > SQL Editor, après supabase.sql et supabase-reponses.sql.
--  * personne ne peut poster avec un pseudo qui contient « luvubadis » (majuscules, accents,
--    symboles et espaces ignorés) ;
--  * le propriétaire poste depuis l'admin avec repondre_proprio() et son mot de passe de modération :
--    ces messages ont proprio = true, et seuls eux affichent sa photo de profil.

create extension if not exists unaccent with schema extensions;

alter table public.comments add column if not exists proprio boolean not null default false;
-- les visiteurs ne peuvent toujours insérer que page, auteur, texte, parent (pas « proprio »)
revoke insert on public.comments from anon, authenticated;
grant insert (page, auteur, texte, parent) on public.comments to anon, authenticated;

create or replace function prive.nom_reserve(n text)
returns boolean language sql stable set search_path = '' as $$
  select regexp_replace(lower(extensions.unaccent(coalesce(n, ''))), '[^a-z0-9]', '', 'g') like '%luvubadis%'
$$;

create or replace function prive.verifier_commentaire()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if not new.proprio and prive.nom_reserve(new.auteur) then
    raise exception 'pseudo réservé' using errcode = 'P0001';
  end if;
  return new;
end $$;

drop trigger if exists comments_nom_reserve on public.comments;
create trigger comments_nom_reserve before insert or update on public.comments
  for each row execute function prive.verifier_commentaire();

create or replace function public.repondre_proprio(p_page text, p_auteur text, p_texte text, p_parent text, p_pass text)
returns bigint language plpgsql security definer set search_path = '' as $$
declare ok boolean; v bigint;
begin
  select m.hash = extensions.crypt(coalesce(p_pass, ''), m.hash) into ok from prive.moderation m where m.id = 1;
  if not coalesce(ok, false) then return null; end if;
  insert into public.comments (page, auteur, texte, parent, proprio)
  values (p_page, p_auteur, p_texte, nullif(p_parent, ''), true)
  returning id into v;
  return v;
end $$;

revoke all on function public.repondre_proprio(text, text, text, text, text) from public;
grant execute on function public.repondre_proprio(text, text, text, text, text) to anon, authenticated;
