-- The whole site in one answer: paste this into the Supabase SQL Editor,
-- run it, and copy the single cell it returns (it only reads). Covers the
-- last 30 days unless a section says otherwise. Visits are counted by
-- client_id, which is made up fresh for every visit (see stats.sql).
with ev as (
  select * from public.events where created_at > now() - interval '30 days'
),
visit as (
  select client_id,
    min(created_at) as started,
    max(created_at) - min(created_at) as length,
    count(*) filter (where name = 'page') as pages,
    bool_or(name in ('puzzle', 'text_puzzle', 'review_run', 'lesson_open', 'trainer_open', 'tactica_mode', 'pvp_end', 'blind_drill_start', 'rankbot_feel', 'game_start')) as did_something,
    min(detail->>'view') filter (where name = 'app_open') as landed_on,
    min(detail->>'referrer') filter (where name = 'app_open') as referrer,
    bool_or((detail->>'width')::int < 768) filter (where name = 'app_open') as phone,
    bool_or((detail->>'installed')::boolean) filter (where name = 'app_open') as installed
  from ev where client_id is not null group by 1
)
select jsonb_pretty(jsonb_build_object(
  /* Every visit since events were first recorded, and per month: the
     "how many visitors has the site had" answer. A visit is one app_open. */
  'all_time', (select jsonb_build_object(
      'first_event', min(created_at)::date,
      'visits', count(distinct client_id) filter (where name = 'app_open'),
      'pages_opened', count(*) filter (where name = 'page'),
      'puzzles_tried', count(*) filter (where name = 'puzzle'),
      'games_started', count(*) filter (where name = 'game_start'),
      'reviews_run', count(*) filter (where name = 'review_run')
    ) from public.events),
  'visits_by_month', (select jsonb_agg(m order by m.month desc) from (
    select to_char(date_trunc('month', created_at), 'YYYY-MM') as month,
      count(distinct client_id) filter (where name = 'app_open') as visits,
      count(distinct client_id) filter (where name = 'app_open' and coalesce(detail->>'referrer', '') ~* 'google|bing|duckduckgo|yahoo|ecosia|yandex') as from_search
    from public.events group by 1) m),
  'days', (select jsonb_agg(d order by d.day desc) from (
    select created_at::date as day,
      count(distinct client_id) filter (where name = 'app_open') as visits,
      count(*) filter (where name = 'page') as pages,
      count(*) filter (where name = 'sign_in') as sign_ins,
      count(*) filter (where name = 'error') as crashes
    from ev group by 1) d),
  'event_counts', (select jsonb_object_agg(name, n) from (select name, count(*) as n from ev group by 1) e),
  'visits', (select jsonb_build_object(
      'total', count(*),
      'phone_pct', round(100.0 * count(*) filter (where phone) / nullif(count(*), 0)),
      'installed_app', count(*) filter (where installed),
      'one_page_only_pct', round(100.0 * count(*) filter (where pages <= 1 and not coalesce(did_something, false)) / nullif(count(*), 0)),
      'did_something_pct', round(100.0 * count(*) filter (where did_something) / nullif(count(*), 0)),
      'median_minutes', round((percentile_cont(0.5) within group (order by extract(epoch from length)) / 60)::numeric, 1),
      'p75_minutes', round((percentile_cont(0.75) within group (order by extract(epoch from length)) / 60)::numeric, 1)
    ) from visit),
  'landing_pages', (select jsonb_agg(l order by l.visits desc) from (
    select landed_on, count(*) as visits,
      round(100.0 * count(*) filter (where did_something) / count(*)) as did_something_pct,
      round(100.0 * count(*) filter (where pages <= 1 and not coalesce(did_something, false)) / count(*)) as left_at_once_pct
    from visit group by 1 having count(*) >= 3) l),
  'referrers', (select jsonb_agg(r order by r.visits desc) from (
    select coalesce(referrer, '(none)') as referrer, count(*) as visits from visit group by 1 order by 2 desc limit 15) r),
  'pages_used', (select jsonb_agg(p order by p.times desc) from (
    select detail->>'view' as page, count(*) as times, count(distinct client_id) as visits
    from ev where name = 'page' group by 1) p),
  'features', (select jsonb_agg(f order by f.times desc) from (
    select name, coalesce(detail->>'mode', detail->>'kind', detail->>'lesson', detail->>'stage') as which, count(*) as times, count(distinct client_id) as visits
    from ev where name in ('tactica_mode', 'lesson_open', 'trainer_open', 'review_run', 'blind_drill_start', 'blind_drill_done', 'tactica_memory_start', 'tactica_memory_done', 'share', 'pvp_end')
    group by 1, 2) f),
  'puzzles', (select jsonb_agg(p) from (
    select detail->>'kind' as kind,
      count(*) filter (where (detail->>'solved')::boolean) as solved,
      count(*) filter (where not (detail->>'solved')::boolean) as failed
    from ev where name in ('puzzle', 'text_puzzle') group by 1) p),
  'tactica_runs', (select jsonb_agg(t) from (
    select name, count(*) as runs, count(distinct client_id) as visits,
      round(avg((detail->>'score')::numeric), 1) as avg_score, max((detail->>'score')::int) as best,
      round(avg((detail->>'floor')::numeric), 1) as avg_floor_reached
    from ev where name in ('tactica_blitz_end', 'tactica_run_end') group by 1) t),
  'tactica_floors', (select jsonb_agg(f order by f.floor) from (
    select (detail->>'floor')::int as floor,
      count(*) filter (where detail->>'how' = 'cleared') as cleared,
      count(*) filter (where detail->>'how' <> 'cleared') as ended_here,
      count(*) filter (where detail->>'how' in ('lost', 'ended')) as lost_here,
      count(*) filter (where detail->>'how' = 'quit') as quit_here,
      count(*) filter (where detail->>'how' = 'left') as left_here,
      round(avg((detail->>'seconds')::numeric)) as secs,
      round(avg((detail->>'wrong')::numeric), 2) as wrong,
      round(avg((detail->>'healthBefore')::numeric - (detail->>'healthAfter')::numeric), 1) as health_lost
    from ev where name = 'tactica_floor' group by 1) f),
  'tactica_run_endings', (select jsonb_agg(t order by t.runs desc) from (
    select coalesce(detail->>'how', '(none)') as how, count(*) as runs, round(avg((detail->>'floor')::numeric), 1) as avg_floor
    from ev where name = 'tactica_run_end' group by 1) t),
  'bot_games', (select jsonb_agg(g order by g.started desc) from (
    select coalesce(detail->>'bot', '?') as bot,
      count(*) filter (where name = 'game_start') as started,
      count(*) filter (where name = 'game_end' and detail->>'reason' <> 'Left') as finished,
      count(*) filter (where name = 'game_end' and detail->>'reason' = 'Left') as left_mid_game,
      count(*) filter (where name = 'game_end' and (detail->>'won')::boolean) as player_won,
      round(avg((detail->>'plies')::numeric) filter (where name = 'game_end'), 1) as avg_plies
    from ev where name in ('game_start', 'game_end') group by 1) g),
  'tactica_errors', (select jsonb_agg(t order by t.times desc) from (
    select left(coalesce(detail->>'message', detail::text), 160) as message, count(*) as times
    from ev where name = 'tactica_error' group by 1 order by 2 desc limit 10) t),
  'rankbot_feel', (select jsonb_agg(r order by r.answers desc) from (
    select detail->>'feel' as felt, detail->>'result' as result, count(*) as answers
    from ev where name = 'rankbot_feel' group by 1, 2) r),
  /* Rank Bot, all time, by design version (v3 since 2026-11-15). "lead" is
     his eval before each move (centipawns, his side); the player "was
     winning" if it ever read 150+ their way. A comeback is a game like that
     he still won: the ragebait moment. engine_first_pct is how often he
     played the engine's top move (v2 was 72%: "feels like a computer"). */
  'rank_bot', (select jsonb_agg(s order by s.version) from (
    select version, count(*) as games,
      count(*) filter (where result_reason = 'Abandoned') as abandoned,
      count(*) filter (where winner = player_color) as player_wins,
      count(*) filter (where winner is not null and winner <> player_color) as bot_wins,
      count(*) filter (where winner is null and result_reason <> 'Abandoned') as draws,
      count(*) filter (where player_peak >= 150) as player_was_winning,
      count(*) filter (where player_peak >= 150 and winner is not null and winner <> player_color) as comebacks,
      count(*) filter (where player_peak between 1 and 149) as player_slightly_ahead,
      round(avg(bot_moves)) as avg_bot_moves,
      round(100.0 * sum(engine_first) / nullif(sum(bot_moves), 0)) as engine_first_pct,
      round(100.0 * sum(human) / nullif(sum(bot_moves), 0)) as human_pct,
      round(percentile_cont(0.5) within group (order by median_lead)) as median_lead_cp,
      round(percentile_cont(0.5) within group (order by max_lead)) as median_biggest_lead_cp
    from (
      select m.game_uid, m.detail->>'v' as version, g.winner, g.player_color, g.result_reason,
        count(*) as bot_moves,
        count(*) filter (where m.detail->>'rank' = '1') as engine_first,
        count(*) filter (where (m.detail->>'human')::boolean) as human,
        -min((m.detail->>'lead')::numeric) as player_peak,
        max((m.detail->>'lead')::numeric) as max_lead,
        percentile_cont(0.5) within group (order by (m.detail->>'lead')::numeric) as median_lead
      from public.rank_bot_moves m join public.games g using (game_uid)
      where m.detail is not null
      group by 1, 2, 3, 4, 5) per_game
    group by version) s),
  'crashes', (select jsonb_agg(c order by c.times desc) from (
    select left(detail->>'message', 160) as message, detail->>'view' as page, detail->>'where' as source,
      count(*) as times, count(distinct client_id) as visits, max(app_version) as newest_version
    from ev where name = 'error' and created_at > now() - interval '14 days'
    group by 1, 2, 3 order by 4 desc limit 20) c),
  /* The slowest tap of each visit that took over 200 ms (Google's line),
     by the page it happened on and what was tapped (recorded since
     2026-12-10; older visits only have the page they started on). */
  'slow_taps', (select jsonb_agg(t order by t.times desc) from (
    select coalesce(detail->>'inp_view', '(started on ' || (detail->>'path') || ')') as page,
      detail->>'inp_on' as tapped,
      count(*) as times,
      round(percentile_cont(0.5) within group (order by (detail->>'inp')::int)) as median_ms,
      max((detail->>'inp')::int) as worst_ms
    from ev where name = 'vitals' and (detail->>'inp')::int > 200
    group by 1, 2 order by 3 desc limit 15) t),
  'speed', (select jsonb_agg(s order by s.visits desc) from (
    select detail->>'path' as page,
      case when (detail->>'width')::int < 768 then 'phone' else 'computer' end as device,
      count(*) as visits,
      round(percentile_cont(0.75) within group (order by (detail->>'lcp')::numeric)) as lcp_p75_ms,
      round(percentile_cont(0.75) within group (order by (detail->>'inp')::numeric)) as inp_p75_ms,
      round((percentile_cont(0.75) within group (order by (detail->>'cls')::numeric))::numeric, 3) as cls_p75,
      round(percentile_cont(0.75) within group (order by (detail->>'ttfb')::numeric)) as ttfb_p75_ms
    from ev where name = 'vitals' group by 1, 2 having count(*) >= 3) s),
  'feedback', (select jsonb_agg(f order by f.created_at desc) from (
    select created_at, detail->>'kind' as kind, left(detail->>'text', 300) as text, detail->>'view' as page, (detail->>'width')::int as width
    from public.events where name = 'feedback' order by created_at desc limit 25) f),
  'games', (select jsonb_build_object(
      'last_30_days', count(*) filter (where created_at > now() - interval '30 days'),
      'all_time', count(*),
      'by_end', (select jsonb_object_agg(coalesce(result_reason, '(none)'), n) from (
        select result_reason, count(*) as n from public.games where created_at > now() - interval '30 days' group by 1) r)
    ) from public.games),
  'players', (select count(*) from public.players)
)) as report;
