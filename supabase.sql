-- Schema of the iq-test Supabase project. ALREADY APPLIED to your project;
-- keep it to re-create the database elsewhere (SQL Editor → paste → Run).
-- Tables are locked from the browser; only the server function (service role) uses them.

create table public.iq_attempts (
  id uuid primary key default gen_random_uuid(),
  player text not null,
  mode text not null check (mode in ('full','quick')),
  seed bigint not null,
  issued_at timestamptz not null default now(),
  finished_at timestamptz
);
create index iq_attempts_player_idx on public.iq_attempts (player, issued_at desc);
create index iq_attempts_issued_idx on public.iq_attempts (issued_at);

create table public.iq_results (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  mode text not null check (mode in ('full','quick')),
  form_version smallint not null default 1,
  raw smallint not null,
  total smallint not null,
  duration_sec integer not null check (duration_sec between 0 and 7200),
  age_band text not null check (age_band in ('u16','16-24','25-39','40+')),
  lang text not null check (lang in ('uz','ru')),
  player text not null,
  first_name text check (char_length(first_name) <= 40),
  show_name boolean not null default false,
  attempt_id uuid,
  constraint raw_in_range check (raw between 0 and total),
  constraint total_matches_mode check ((mode='full' and total=32) or (mode='quick' and total=16)),
  constraint one_result_per_player unique (mode, player),
  constraint no_minor_names check (age_band <> 'u16' or (show_name = false and first_name is null))
);
create index iq_results_rank_idx on public.iq_results (mode, form_version, raw desc, duration_sec);

alter table public.iq_attempts enable row level security;
alter table public.iq_results enable row level security;
revoke all on public.iq_attempts, public.iq_results from anon, authenticated;

create or replace function public.iq_start(p_player text, p_mode text, p_seed bigint)
returns uuid language plpgsql set search_path = public, pg_temp as $$
declare v_id uuid;
begin
  delete from public.iq_attempts where issued_at < now() - interval '2 days';
  if (select count(*) from public.iq_attempts
      where player = p_player and issued_at > now() - interval '1 day') >= 30 then
    return null;
  end if;
  insert into public.iq_attempts (player, mode, seed) values (p_player, p_mode, p_seed) returning id into v_id;
  return v_id;
end $$;

create or replace function public.iq_take(p_id uuid, p_player text)
returns table (mode text, seed bigint, duration_sec integer) language sql set search_path = public, pg_temp as $$
  update public.iq_attempts a set finished_at = now()
  where a.id = p_id and a.player = p_player and a.finished_at is null
  returning a.mode, a.seed, greatest(0, extract(epoch from now() - a.issued_at))::int;
$$;

create or replace function public.iq_save(
  p_mode text, p_form smallint, p_raw smallint, p_total smallint, p_dur integer,
  p_age text, p_lang text, p_player text, p_name text, p_show boolean, p_attempt uuid)
returns boolean language plpgsql set search_path = public, pg_temp as $$
begin
  insert into public.iq_results (mode, form_version, raw, total, duration_sec, age_band, lang, player, first_name, show_name, attempt_id)
  values (p_mode, p_form, p_raw, p_total, p_dur, p_age, p_lang, p_player,
          case when p_show and p_age <> 'u16' then p_name end, p_show and p_age <> 'u16', p_attempt)
  on conflict (mode, player) do nothing;
  return found;
end $$;

create or replace function public.iq_board(p_mode text, p_form smallint, p_player text)
returns jsonb language sql stable set search_path = public, pg_temp as $$
  with elig as (
    select player, first_name, show_name, raw, duration_sec from public.iq_results
    where mode = p_mode and form_version = p_form and age_band <> 'u16'
      and duration_sec >= case p_mode when 'full' then 240 else 120 end
  ),
  ranked as (select *, rank() over (order by raw desc, duration_sec asc) as rk from elig)
  select jsonb_build_object(
    'total', (select count(*) from elig),
    'hist', coalesce((select jsonb_agg(jsonb_build_object('raw', raw, 'n', n) order by raw)
                      from (select raw, count(*)::int n from elig group by raw) h), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('rank', rk, 'name', case when show_name then first_name end,
                       'raw', raw, 'sec', duration_sec, 'me', player = p_player) order by rk)
                     from (select * from ranked where show_name or player = p_player order by rk, duration_sec limit 50) t), '[]'::jsonb),
    'me', (select jsonb_build_object('rank', rk, 'raw', raw, 'sec', duration_sec, 'show', show_name) from ranked where player = p_player),
    'minor', exists (select 1 from public.iq_results r where r.mode = p_mode and r.player = p_player and r.age_band = 'u16')
  );
$$;

create or replace function public.iq_set_name(p_player text, p_show boolean, p_name text)
returns integer language sql set search_path = public, pg_temp as $$
  with u as (update public.iq_results set show_name = p_show, first_name = case when p_show then p_name end
             where player = p_player and age_band <> 'u16' returning 1)
  select count(*)::int from u;
$$;

revoke execute on function public.iq_start(text,text,bigint), public.iq_take(uuid,text),
  public.iq_save(text,smallint,smallint,smallint,integer,text,text,text,text,boolean,uuid),
  public.iq_board(text,smallint,text), public.iq_set_name(text,boolean,text) from public, anon, authenticated;
grant execute on function public.iq_start(text,text,bigint), public.iq_take(uuid,text),
  public.iq_save(text,smallint,smallint,smallint,integer,text,text,text,text,boolean,uuid),
  public.iq_board(text,smallint,text), public.iq_set_name(text,boolean,text) to service_role;
