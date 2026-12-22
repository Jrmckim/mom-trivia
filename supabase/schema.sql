-- Santhi Trivia: tables and functions. Safe to run in any Supabase project; everything is prefixed mt_.
--
-- The questions themselves live in the code (content/questions.js). This holds only what
-- changes: Mom's answers, who joined, what they guessed, and where the game is up to.
-- Phones (the anon role) can only READ mt_games and mt_players. Mom's answers and everyone's
-- guesses are reachable only through the functions below, which check the TV's key or Mom's
-- key. That keeps curious siblings out of the answers until the reveal.

create table if not exists public.mt_games (
  code    text primary key,
  state   jsonb  not null default '{"phase":"lobby"}'::jsonb,
  updated bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint
);

create table if not exists public.mt_secrets (
  code      text primary key references public.mt_games(code) on delete cascade,
  host_key  text  not null,
  mom_key   text  not null,
  prep      jsonb not null default '{}'::jsonb,
  removed   jsonb not null default '[]'::jsonb  -- ids of players removed from the TV; they stay out until a reset
);
alter table public.mt_secrets add column if not exists removed jsonb not null default '[]'::jsonb;

create table if not exists public.mt_players (
  game   text   not null references public.mt_games(code) on delete cascade,
  id     text   not null,
  name   text   not null,
  emoji  text   not null default '🙂',
  photo  text,  -- a small selfie as a data: URL; emoji then holds its short code
  joined bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  primary key (game, id)
);

create table if not exists public.mt_answers (
  game  text   not null references public.mt_games(code) on delete cascade,
  qid   text   not null,
  pid   text   not null,
  value jsonb  not null,
  at    bigint not null default (extract(epoch from clock_timestamp()) * 1000)::bigint,
  primary key (game, qid, pid)
);

alter table public.mt_games   enable row level security;
alter table public.mt_secrets enable row level security;
alter table public.mt_players enable row level security;
alter table public.mt_answers enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mt_games' and policyname = 'anyone can read games') then
    create policy "anyone can read games" on public.mt_games for select to anon, authenticated using (true);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'mt_players' and policyname = 'anyone can read players') then
    create policy "anyone can read players" on public.mt_players for select to anon, authenticated using (true);
  end if;
end $$;
-- mt_secrets and mt_answers have no policies on purpose: no direct access at all.

create or replace function public.mt_now() returns bigint
language sql volatile set search_path = '' as $$
  select (extract(epoch from clock_timestamp()) * 1000)::bigint;
$$;

create or replace function public.mt_role(p_code text, p_key text) returns text
language sql stable security definer set search_path = '' as $$
  select case when s.host_key = p_key then 'host' when s.mom_key = p_key then 'mom' end
  from public.mt_secrets s where s.code = p_code;
$$;

create or replace function public.mt_load(p_code text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('role', public.mt_role(p_code, p_key), 'prep', s.prep)
  from public.mt_secrets s
  where s.code = p_code and public.mt_role(p_code, p_key) is not null;
$$;

create or replace function public.mt_save_prep(p_code text, p_key text, p_prep jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is null or pg_column_size(p_prep) > 100000 then return false; end if;
  update public.mt_secrets set prep = p_prep where code = p_code;
  return true;
end $$;

create or replace function public.mt_set_state(p_code text, p_key text, p_state jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' then return false; end if;
  update public.mt_games set state = p_state, updated = public.mt_now() where code = p_code;
  return true;
end $$;

alter table public.mt_players add column if not exists photo text;

-- A player's face is either a drawn one (p_emoji is its id) or a selfie (p_photo holds the
-- picture and p_emoji a short code for it).
drop function if exists public.mt_join(text, text, text, text);
create or replace function public.mt_join(p_code text, p_id text, p_name text, p_emoji text, p_photo text default null) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.mt_games where code = p_code) then return false; end if;
  if p_id = 'mom' or length(p_id) > 64 or length(trim(p_name)) = 0 then return false; end if;
  if exists (select 1 from public.mt_secrets where code = p_code and removed ? p_id) then return false; end if;
  if (select count(*) from public.mt_players where game = p_code) >= 40
     and not exists (select 1 from public.mt_players where game = p_code and id = p_id) then return false; end if;
  insert into public.mt_players (game, id, name, emoji, photo)
  values (p_code, p_id, left(trim(p_name), 24), left(coalesce(p_emoji, '🙂'), 8),
          case when p_photo like 'data:image/%' and length(p_photo) <= 60000 then p_photo end)
  on conflict (game, id) do update set name = excluded.name, emoji = excluded.emoji, photo = excluded.photo;
  return true;
end $$;

-- 'ok' = recorded, 'dup' = this player already answered, 'late' = the question is closed.
create or replace function public.mt_answer(p_code text, p_qid text, p_pid text, p_value jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  if pg_column_size(p_value) > 2000 then return 'late'; end if;
  if not exists (select 1 from public.mt_players where game = p_code and id = p_pid) then return 'late'; end if;
  if not exists (select 1 from public.mt_games where code = p_code
                 and state->>'phase' = 'question' and state->'q'->>'id' = p_qid) then return 'late'; end if;
  insert into public.mt_answers (game, qid, pid, value) values (p_code, p_qid, p_pid, p_value)
  on conflict do nothing;
  get diagnostics n = row_count;
  return case when n = 1 then 'ok' else 'dup' end;
end $$;

create or replace function public.mt_answers(p_code text, p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('qid', a.qid, 'pid', a.pid, 'value', a.value, 'at', a.at)), '[]'::jsonb)
  from public.mt_answers a
  where a.game = p_code and public.mt_role(p_code, p_key) = 'host';
$$;

create or replace function public.mt_mom_pick(p_code text, p_key text, p_qid text, p_value jsonb) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is null then return false; end if;
  insert into public.mt_answers (game, qid, pid, value) values (p_code, p_qid, 'mom', p_value)
  on conflict (game, qid, pid) do update set value = excluded.value, at = public.mt_now();
  return true;
end $$;

create or replace function public.mt_kick(p_code text, p_key text, p_pid text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' then return false; end if;
  delete from public.mt_players where game = p_code and id = p_pid;
  update public.mt_secrets set removed = removed || to_jsonb(p_pid)
  where code = p_code and not removed ? p_pid and jsonb_array_length(removed) < 200;
  return true;
end $$;

create or replace function public.mt_reset(p_code text, p_key text, p_wipe_prep boolean) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if public.mt_role(p_code, p_key) is distinct from 'host' then return false; end if;
  delete from public.mt_answers where game = p_code;
  delete from public.mt_players where game = p_code;
  update public.mt_games set state = '{"phase":"lobby"}'::jsonb, updated = public.mt_now() where code = p_code;
  update public.mt_secrets set removed = '[]'::jsonb where code = p_code;
  if p_wipe_prep then update public.mt_secrets set prep = '{}'::jsonb where code = p_code; end if;
  return true;
end $$;

revoke all on function public.mt_role(text, text) from public, anon, authenticated;
grant execute on function
  public.mt_now(), public.mt_load(text, text), public.mt_save_prep(text, text, jsonb),
  public.mt_set_state(text, text, jsonb), public.mt_join(text, text, text, text, text),
  public.mt_answer(text, text, text, jsonb), public.mt_answers(text, text),
  public.mt_mom_pick(text, text, text, jsonb), public.mt_kick(text, text, text),
  public.mt_reset(text, text, boolean)
to anon, authenticated;

-- Live updates for the two readable tables.
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mt_games') then
    alter publication supabase_realtime add table public.mt_games;
  end if;
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'mt_players') then
    alter publication supabase_realtime add table public.mt_players;
  end if;
end $$;
