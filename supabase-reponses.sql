-- Réponses aux commentaires (livre d'or + articles).
-- À exécuter une fois dans Supabase > SQL Editor, après supabase.sql.
-- "parent" désigne le commentaire auquel on répond :
--   "c123" = le commentaire en ligne n°123, "s0" = le 1er commentaire écrit dans js/data.js.

alter table public.comments add column if not exists parent text;
alter table public.comments drop constraint if exists comments_parent_check;
alter table public.comments add constraint comments_parent_check check (parent is null or parent ~ '^[cs][0-9]{1,12}$');

revoke insert on public.comments from anon, authenticated;
grant insert (page, auteur, texte, parent) on public.comments to anon, authenticated;

-- supprimer un commentaire supprime aussi ses réponses
create or replace function public.supprimer_commentaire(p_id bigint, p_pass text)
returns boolean language plpgsql security definer set search_path = '' as $$
declare ok boolean;
begin
  select m.hash = extensions.crypt(coalesce(p_pass, ''), m.hash) into ok from prive.moderation m where m.id = 1;
  if not coalesce(ok, false) then return false; end if;
  delete from public.comments where id = p_id or parent = 'c' || p_id::text;
  return true;
end $$;

revoke all on function public.supprimer_commentaire(bigint, text) from public;
grant execute on function public.supprimer_commentaire(bigint, text) to anon, authenticated;
