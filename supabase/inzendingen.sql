-- =============================================================
--  Best Moment Of: inzendlink voor "Het beste moment van het jaar"
--  Vrienden sturen via een link een moment in (foto/video + verhaal).
--  Eén keer uitvoeren in Supabase Studio → SQL Editor → New query → Run.
--  Je mag dit later gerust nog een keer draaien; er gaat niets verloren.
-- =============================================================

-- 1. Tabellen. Niemand mag er direct bij (RLS aan, geen policies):
--    alles loopt via de functies hieronder.
create table if not exists public.bmo_edities (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique,                       -- staat in de link
  sleutel    uuid not null default gen_random_uuid(),    -- alleen de spelleider kent deze
  titel      text not null default 'Het beste moment',
  open       boolean not null default true,
  gemaakt_op timestamptz not null default now()
);

create table if not exists public.bmo_inzendingen (
  id         uuid primary key default gen_random_uuid(),
  editie_id  uuid not null references public.bmo_edities(id) on delete cascade,
  naam       text not null,
  titel      text not null,
  hoofdrol   text not null default '',
  waar       text not null default '',
  verhaal    text not null default '',
  pad        text,                                        -- bestand in de map bmo-momenten
  mtype      text,                                        -- image / video
  gemaakt_op timestamptz not null default now()
);
create index if not exists bmo_inzendingen_editie on public.bmo_inzendingen (editie_id, gemaakt_op);

alter table public.bmo_edities enable row level security;
alter table public.bmo_inzendingen enable row level security;
revoke all on public.bmo_edities, public.bmo_inzendingen from anon, authenticated;

-- 2. Functies

-- Nieuwe inzendlink maken (geeft code + geheime sleutel terug)
create or replace function public.bmo_maak_editie(p_titel text)
returns table (code text, sleutel uuid)
language plpgsql security definer set search_path = public as $$
declare c text; letters text := 'BCDFGHJKLMNPQRSTVWXZ23456789'; i int;
begin
  loop
    c := '';
    for i in 1..6 loop c := c || substr(letters, 1 + floor(random() * length(letters))::int, 1); end loop;
    exit when not exists (select 1 from bmo_edities e where e.code = c);
  end loop;
  return query insert into bmo_edities (code, titel) values (c, left(coalesce(nullif(trim(p_titel), ''), 'Het beste moment'), 120))
    returning bmo_edities.code, bmo_edities.sleutel;
end $$;

-- Info voor de inzendpagina
create or replace function public.bmo_editie_info(p_code text)
returns table (titel text, open boolean, aantal bigint)
language sql stable security definer set search_path = public as $$
  select e.titel, e.open, (select count(*) from bmo_inzendingen i where i.editie_id = e.id)
  from bmo_edities e where e.code = upper(p_code);
$$;

-- Wordt gebruikt door de upload-regel van de map
create or replace function public.bmo_editie_open(p_code text)
returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from bmo_edities e where e.code = p_code and e.open);
$$;

-- Een moment insturen
create or replace function public.bmo_insturen(p_code text, p_naam text, p_titel text, p_hoofdrol text,
  p_waar text, p_verhaal text, p_pad text, p_mtype text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare e bmo_edities; nid uuid;
begin
  select * into e from bmo_edities where code = upper(p_code);
  if e.id is null then raise exception 'Deze link bestaat niet'; end if;
  if not e.open then raise exception 'Insturen is gesloten'; end if;
  if coalesce(trim(p_naam), '') = '' or coalesce(trim(p_titel), '') = '' then raise exception 'Naam en titel zijn nodig'; end if;
  if p_pad is not null and p_pad not like e.code || '/%' then raise exception 'Verkeerd bestand'; end if;
  if (select count(*) from bmo_inzendingen where editie_id = e.id) >= 300 then raise exception 'Er zijn al genoeg momenten ingestuurd'; end if;
  insert into bmo_inzendingen (editie_id, naam, titel, hoofdrol, waar, verhaal, pad, mtype)
  values (e.id, left(trim(p_naam), 60), left(trim(p_titel), 120), left(trim(coalesce(p_hoofdrol, '')), 60),
          left(trim(coalesce(p_waar, '')), 80), left(trim(coalesce(p_verhaal, '')), 500), p_pad,
          case when p_mtype in ('image', 'video') then p_mtype end)
  returning id into nid;
  return nid;
end $$;

-- Alle inzendingen zien (alleen met de geheime sleutel)
create or replace function public.bmo_lijst(p_code text, p_sleutel uuid)
returns table (id uuid, naam text, titel text, hoofdrol text, waar text, verhaal text, pad text, mtype text,
  gemaakt_op timestamptz, editie_open boolean)
language sql stable security definer set search_path = public as $$
  select i.id, i.naam, i.titel, i.hoofdrol, i.waar, i.verhaal, i.pad, i.mtype, i.gemaakt_op, e.open
  from bmo_edities e left join bmo_inzendingen i on i.editie_id = e.id
  where e.code = upper(p_code) and e.sleutel = p_sleutel
  order by i.gemaakt_op;
$$;

-- Insturen open of dicht zetten
create or replace function public.bmo_zet_open(p_code text, p_sleutel uuid, p_open boolean)
returns boolean
language sql security definer set search_path = public as $$
  update bmo_edities set open = p_open where code = upper(p_code) and sleutel = p_sleutel returning open;
$$;

-- Een inzending weghalen
create or replace function public.bmo_verwijder(p_code text, p_sleutel uuid, p_id uuid)
returns boolean
language sql security definer set search_path = public as $$
  with d as (
    delete from bmo_inzendingen i using bmo_edities e
    where i.id = p_id and i.editie_id = e.id and e.code = upper(p_code) and e.sleutel = p_sleutel
    returning 1)
  select exists (select 1 from d);
$$;

revoke all on function public.bmo_maak_editie(text), public.bmo_editie_info(text), public.bmo_editie_open(text),
  public.bmo_insturen(text, text, text, text, text, text, text, text), public.bmo_lijst(text, uuid),
  public.bmo_zet_open(text, uuid, boolean), public.bmo_verwijder(text, uuid, uuid) from public;
grant execute on function public.bmo_maak_editie(text), public.bmo_editie_info(text), public.bmo_editie_open(text),
  public.bmo_insturen(text, text, text, text, text, text, text, text), public.bmo_lijst(text, uuid),
  public.bmo_zet_open(text, uuid, boolean), public.bmo_verwijder(text, uuid, uuid) to anon, authenticated;

-- 3. Map voor de foto's en video's: iedereen mag kijken (via de directe link),
--    uploaden mag alleen in de map van een link die open staat.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('bmo-momenten', 'bmo-momenten', true, 52428800,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'])
on conflict (id) do update set public = true, file_size_limit = 52428800,
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'video/mp4', 'video/quicktime', 'video/webm'];

drop policy if exists "bmo-momenten: insturen bij open link" on storage.objects;
create policy "bmo-momenten: insturen bij open link"
  on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'bmo-momenten' and public.bmo_editie_open((storage.foldername(name))[1]));
