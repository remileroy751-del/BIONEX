-- BIONEX GLOBAL STOCKS — correctif ciblé des permissions de lecture du profil
-- À exécuter une seule fois dans Supabase > SQL Editor avec le rôle postgres.
-- Ce correctif ne désactive PAS RLS et ne rend PAS les profils publics.

begin;

-- Autorise le rôle authentifié à accéder au schéma et à exécuter SELECT sur la table.
grant usage on schema public to authenticated;
grant select on table public.profiles to authenticated;

-- RLS reste activé. Chaque utilisateur lit son propre profil.
-- Les comptes admin/Super Admin peuvent lire les profils nécessaires à la gestion.
alter table public.profiles enable row level security;
drop policy if exists "profiles self or management read" on public.profiles;
create policy "profiles self or management read"
  on public.profiles
  for select
  to authenticated
  using (id = (select auth.uid()) or public.is_management());

commit;

-- Contrôle côté administrateur SQL : vérifier que le profil du Super Admin existe.
select id, email, role, is_active
from public.profiles
where lower(email) = lower('bionexglobalburkina@gmail.com');

-- Note : cette dernière requête vérifie l'existence du profil depuis SQL Editor.
-- Elle ne simule pas à elle seule les droits du client authentifié.
