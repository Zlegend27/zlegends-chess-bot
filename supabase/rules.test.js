/* Builds the site's database locally (PGlite, a small Postgres) from the
   same SQL files run in the Supabase dashboard, then checks who can do
   what: as a signed-out visitor (role anon) and as signed-in players (role
   authenticated). This is how a rule change gets tested before it's run
   for real.

   What's stood in for Supabase: the two roles, auth.uid() (read from the
   same setting Supabase's API sets), auth.users, storage.objects, the
   realtime schema (its messages table and realtime.topic()), and
   Supabase's habit of granting both roles access to everything in the
   public schema, leaving row level security as the gate. */
import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, test } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { TIME_CONTROLS } from "../src/utils/lobby.js";

const FILES = [
  "../supabase_setup.sql", "001_link_accounts.sql", "002_ios_sign_in_handoff.sql", "003_rank_bot_detail.sql",
  "004_delete_account.sql", "005_events.sql", "006_leaderboard_safety.sql", "007_private_data.sql", "008_lobby_access.sql",
  "009_tactica_leaderboard.sql", "010_run_leaderboard.sql", "012_abuse_limits.sql", "013_blind_training.sql",
  "014_puzzle_rank.sql", "015_kinnda_play.sql", "016_profiles.sql", "017_wall_of_fame.sql", "018_chess_progress.sql",
  "019_fair_1v1.sql",
];
const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";

let db;
/** Runs `fn` as a visitor (`uid` null) or a signed-in player. */
async function as(uid, fn) {
  await db.exec(`set role ${uid ? "authenticated" : "anon"}; select set_config('request.jwt.claim.sub', '${uid ?? ""}', false);`);
  try { return await fn(); } finally { await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);"); }
}
const rows = async (sql, params) => (await db.query(sql, params)).rows;
const game = (client, user = null, label = "1000 Elo") =>
  db.query("insert into games (client_id, user_id, difficulty_label, player_color, winner, result_reason, pgn) values ($1, $2, $3, 1, 1, 'Checkmate', '1. e4')", [client, user, label]);

beforeAll(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users (id uuid primary key);
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
    $$;
    create schema storage;
    create table storage.objects (bucket_id text);
    alter table storage.objects enable row level security;
    create schema realtime;
    create table realtime.messages (topic text, extension text);
    alter table realtime.messages enable row level security;
    create function realtime.topic() returns text language sql stable as $$
      select nullif(current_setting('realtime.topic', true), '')
    $$;
    create schema extensions;
    create type extensions.http_header as (field varchar, value varchar);
    create type extensions.http_request as (method varchar, uri varchar, headers extensions.http_header[], content_type varchar, content varchar);
    create type extensions.http_response as (status int, content_type varchar, headers extensions.http_header[], content varchar);
    create function extensions.http_header(f varchar, v varchar) returns extensions.http_header language sql as $$ select row(f, v)::extensions.http_header $$;
    create function extensions.http_set_curlopt(o varchar, v varchar) returns boolean language sql as $$ select true $$;
    create table public.fake_chesscom (uri text primary key, status int, body text);
    create function extensions.http(r extensions.http_request) returns extensions.http_response language sql security definer as $$
      select row(coalesce(f.status, 404), 'application/json', null, coalesce(f.body, '{}'))::extensions.http_response
      from (select 1) x left join public.fake_chesscom f on f.uri = (r).uri
    $$;
    grant usage on schema realtime to anon, authenticated;
    grant all on realtime.messages to anon, authenticated;
    grant usage on schema public, auth to anon, authenticated;
    alter default privileges in schema public grant all on tables to anon, authenticated;
    alter default privileges in schema public grant all on sequences to anon, authenticated;
    alter default privileges in schema public grant execute on functions to anon, authenticated;
    insert into auth.users (id) values ('${ALICE}'), ('${BOB}');
  `);
  for (const file of FILES) {
    /* PGlite has no http extension: 016's web request is stood in for below. */
    const sql = readFileSync(new URL(file, import.meta.url), "utf8").replace(/^create extension if not exists http.*$/m, "");
    try { await db.exec(sql); } catch (e) { throw new Error(`${file}: ${e.message}`); }
  }
}, 60000);

describe("saved games are private", () => {
  test("a visitor can save a game and read it back only with their own browser id", async () => {
    await as(null, async () => {
      await game("browser-a");
      expect(await rows("select * from my_games('browser-a')")).toHaveLength(1);
      expect(await rows("select * from my_games('browser-b')")).toHaveLength(0);
      /* The table itself shows nothing. */
      expect(await rows("select * from games")).toHaveLength(0);
    });
  });

  test("signing in claims this browser's games, and they follow the account to another device", async () => {
    await as(null, () => game("alice-phone"));
    await as(ALICE, async () => {
      await db.query("select claim_my_data('alice-phone')");
      expect(await rows("select * from my_games('alice-laptop')")).toHaveLength(1);
    });
    /* Nobody else gets them: not Bob, not a visitor on the same phone. */
    await as(BOB, async () => expect(await rows("select * from my_games('alice-phone')")).toHaveLength(0));
    await as(null, async () => expect(await rows("select * from my_games('alice-phone')")).toHaveLength(0));
  });

  test("a visitor can't claim, and a player can't save a game under someone else's account", async () => {
    await expect(as(null, () => db.query("select claim_my_data('browser-a')"))).rejects.toThrow();
    await expect(as(BOB, () => game("bob-pc", ALICE))).rejects.toThrow();
    await as(BOB, () => game("bob-pc", BOB));
  });

  test("the rating estimate reads only this browser's finished games against the rated bots", async () => {
    await as(null, async () => {
      await game("rated", null, "1500 Elo");
      await game("rated", null, "Rank Bot");
      await db.query("insert into games (client_id, difficulty_label, player_color, result_reason, pgn) values ('rated', '1500 Elo', 1, 'Abandoned', '1. e4')");
      expect(await rows("select * from my_rated_games('rated', array['1000 Elo','1500 Elo','2000 Elo'])")).toHaveLength(1);
      expect(await rows("select * from my_rated_games('someone-else', array['1500 Elo'])")).toHaveLength(0);
    });
  });

  test("nobody can change or delete a saved game, or read Rank Bot's move log, with the public key", async () => {
    await as(null, async () => {
      expect((await db.query("update games set winner = -1")).affectedRows).toBe(0);
      expect((await db.query("delete from games")).affectedRows).toBe(0);
      await db.query("insert into rank_bot_moves (client_id, game_uid, ply, loss, elo_before, elo_after) values ('browser-a', gen_random_uuid(), 2, 10, 1000, 1000)");
      expect(await rows("select * from rank_bot_moves")).toHaveLength(0);
    });
  });
});

describe("a player's rating row", () => {
  test("is saved and read back only through its own browser id", async () => {
    await as(null, async () => {
      await db.query("select sync_player('browser-a', 'Zed', 1200, 3)");
      await db.query("select sync_player('browser-a', 'Zed', 1250, 4)");
      expect(await rows("select * from my_player('browser-a')")).toEqual([{ rank_elo: 1250, rank_games: 4 }]);
      expect(await rows("select * from my_player('browser-b')")).toHaveLength(0);
      expect(await rows("select * from players")).toHaveLength(0);
    });
  });

  test("can't be overwritten directly any more", async () => {
    await as(null, async () => {
      expect((await db.query("update players set rank_elo = 3000")).affectedRows).toBe(0);
      await expect(db.query("insert into players (client_id, rank_elo) values ('fake', 3000)")).rejects.toThrow();
    });
    await as(BOB, async () => expect((await db.query("update players set rank_elo = 3000")).affectedRows).toBe(0));
  });

  test("once claimed by an account, only that account can change it", async () => {
    await as(null, () => db.query("select sync_player('alice-phone', 'Alice', 1400, 9)"));
    await as(ALICE, () => db.query("select claim_my_data('alice-phone')"));
    await as(null, () => db.query("select sync_player('alice-phone', 'Hacked', 100, 0)"));
    await as(BOB, () => db.query("select sync_player('alice-phone', 'Hacked', 100, 0)"));
    await as(ALICE, async () => {
      expect(await rows("select * from my_player('alice-phone')")).toEqual([{ rank_elo: 1400, rank_games: 9 }]);
      await db.query("select sync_player('alice-phone', 'Alice', 1450, 10)");
      expect(await rows("select * from my_player('alice-phone')")).toEqual([{ rank_elo: 1450, rank_games: 10 }]);
    });
  });
});

describe("the Rush leaderboard", () => {
  test("shows scores without anyone's browser id, and the table itself can't be read", async () => {
    await as(null, async () => {
      await db.query("insert into rush_scores (client_id, display_name, duration_seconds, solved) values ('browser-a', 'Zed', 180, 12)");
      const board = await rows("select * from rush_leaderboard where duration_seconds = 180");
      expect(board).toHaveLength(1);
      expect(Object.keys(board[0]).sort()).toEqual(["created_at", "display_name", "duration_seconds", "mode", "player_key", "solved"]);
      expect(board[0].player_key).not.toBe("browser-a");
      expect(await rows("select * from rush_scores")).toHaveLength(0);
    });
  });

  test("refuses impossible scores, odd durations and long names", async () => {
    const add = (duration, solved, name = "Zed") => as(null, () => db.query("insert into rush_scores (client_id, display_name, duration_seconds, solved) values ('cheat', $1, $2, $3)", [name, duration, solved]));
    await expect(add(60, 61)).rejects.toThrow();
    await expect(add(60, -1)).rejects.toThrow();
    await expect(add(45, 5)).rejects.toThrow();
    await expect(add(60, 5, "x".repeat(25))).rejects.toThrow();
    await add(60, 60);
  });

  test("keeps Puzzle Rush Tactica scores on their own board", async () => {
    await as(null, async () => {
      await db.query("insert into rush_scores (client_id, display_name, duration_seconds, solved, mode) values ('tactica-a', 'Tia', 180, 9, 'tactica')");
      expect(await rows("select display_name from rush_leaderboard where mode = 'tactica'")).toEqual([{ display_name: "Tia" }]);
      expect(await rows("select 1 from rush_leaderboard where mode = 'rush' and display_name = 'Tia'")).toHaveLength(0);
      /* Tactica is three minutes only, and there are just the two games. */
      await expect(db.query("insert into rush_scores (client_id, duration_seconds, solved, mode) values ('tactica-a', 60, 9, 'tactica')")).rejects.toThrow();
      await expect(db.query("insert into rush_scores (client_id, duration_seconds, solved, mode) values ('tactica-a', 180, 9, 'other')")).rejects.toThrow();
    });
  });

  test("stops a flood from one browser", async () => {
    await as(null, async () => {
      for (let i = 0; i < 40; i++) await db.query("insert into rush_scores (client_id, duration_seconds, solved) values ('flood', 60, 1)");
      await expect(db.query("insert into rush_scores (client_id, duration_seconds, solved) values ('flood', 60, 1)")).rejects.toThrow(/too many/);
      await db.query("insert into rush_scores (client_id, duration_seconds, solved) values ('someone-else', 60, 1)");
    });
  });
});

describe("the Chess Run leaderboard", () => {
  test("anyone can add a run; the board shows it without the browser's id; the table stays closed", async () => {
    await as(null, async () => {
      await db.query("insert into run_scores (client_id, display_name, score, floor) values ('runner-pc-1', 'Rae', 23, 17)");
      await expect(db.query("select * from run_scores")).rejects.toThrow(/permission denied/);
      const board = await rows("select * from run_leaderboard where display_name = 'Rae'");
      expect(board).toHaveLength(1);
      expect(board[0]).toMatchObject({ score: 23, floor: 17, won: false, hard: false });
      expect(board[0].client_id).toBeUndefined();
      expect(board[0].player_key).toMatch(/^[0-9a-f]{32}$/);
    });
  });

  test("impossible runs are refused", async () => {
    await as(null, async () => {
      for (const [score, floor, won] of [[101, 40, true], [-1, 1, false], [5, 41, false], [5, 0, false], [30, 20, true]]) {
        await expect(db.query("insert into run_scores (client_id, score, floor, won) values ('runner-pc-2', $1, $2, $3)", [score, floor, won])).rejects.toThrow();
      }
      await expect(db.query("insert into run_scores (client_id, display_name, score, floor) values ('runner-pc-2', $1, 1, 1)", ["x".repeat(25)])).rejects.toThrow();
    });
  });

  test("a signed-in player's run is theirs, and they can't post one as someone else", async () => {
    await as(ALICE, async () => {
      await db.query("insert into run_scores (client_id, score, floor, won) values ('alice-pc', 80, 40, true)");
      await expect(db.query("insert into run_scores (client_id, user_id, score, floor) values ('alice-pc', $1, 1, 1)", [BOB])).rejects.toThrow();
    });
    expect(await rows("select user_id from run_scores where client_id = 'alice-pc'")).toEqual([{ user_id: ALICE }]);
  });

  test("floods are refused", async () => {
    await as(null, async () => {
      for (let i = 0; i < 20; i++) await db.query("insert into run_scores (client_id, score, floor) values ('flood-runner', 1, 2)");
      await expect(db.query("insert into run_scores (client_id, score, floor) values ('flood-runner', 1, 2)")).rejects.toThrow(/too many/);
    });
  });
});

describe("the 1v1 lobby and matches (private channels)", () => {
  /* Supabase sets the topic being joined; realtime.topic() reads it. */
  const join = (uid, topic) => as(uid, async () => {
    await db.query("select set_config('realtime.topic', $1, false)", [topic]);
    await db.query("insert into realtime.messages (topic, extension) values ($1, 'presence')", [topic]);
    return (await rows("select * from realtime.messages where topic = $1", [topic])).length;
  });
  const aliceMatch = "match-t0-1794700000000-" + ALICE.slice(0, 8) + "-99999999";
  const tacticaMatch = "match-tc-t2-1794700000000-00000000-" + ALICE.slice(0, 8);

  test("a signed-in player can use both lobbies and their own matches", async () => {
    for (const topic of ["lobby-v1", "tactica-lobby-v1", aliceMatch, tacticaMatch]) expect(await join(ALICE, topic)).toBeGreaterThan(0);
  });

  test("a player can't join someone else's match, or any other channel", async () => {
    await expect(join(BOB, aliceMatch)).rejects.toThrow();
    await expect(join(ALICE, "some-other-room")).rejects.toThrow();
    /* Listening is refused too, not just sending. */
    await as(BOB, async () => {
      await db.query("select set_config('realtime.topic', $1, false)", [aliceMatch]);
      expect(await rows("select * from realtime.messages")).toHaveLength(0);
    });
  });

  test("a visitor who isn't signed in can't use the lobby or a match", async () => {
    await expect(join(null, "lobby-v1")).rejects.toThrow();
    await expect(join(null, aliceMatch)).rejects.toThrow();
  });

  /* 015: Kinnda's Play a grown-up. The tablet never signs in. */
  test("anyone can use a Kinnda play room, and only those", async () => {
    expect(await join(null, "kinnda-ABC234")).toBeGreaterThan(0);
    expect(await join(ALICE, "kinnda-ABC234")).toBeGreaterThan(0);
    await expect(join(null, "kinnda")).rejects.toThrow();
    await expect(join(null, "some-other-room")).rejects.toThrow();
  });
});

describe("usage events", () => {
  test("anyone can add one, nobody can read them with the public key, and a player can't sign someone else's", async () => {
    await as(null, async () => {
      await db.query("insert into events (name, detail, client_id) values ('page', '{\"view\":\"home\"}', 'browser-a')");
      await expect(db.query("select * from events")).rejects.toThrow(/permission denied/);
    });
    await as(BOB, async () => {
      await db.query("insert into events (name, client_id, user_id) values ('page', 'bob-pc', $1)", [BOB]);
      await expect(db.query("insert into events (name, client_id, user_id) values ('page', 'bob-pc', $1)", [ALICE])).rejects.toThrow();
    });
  });
});

describe("deleting an account", () => {
  test("a visitor can't call it", async () => {
    await expect(as(null, () => db.query("select delete_my_account()"))).rejects.toThrow();
  });

  test("removes that player's games, scores, rating, events and account, and nobody else's", async () => {
    await as(BOB, async () => {
      await db.query("insert into rush_scores (client_id, user_id, duration_seconds, solved) values ('bob-pc', $1, 60, 3)", [BOB]);
      await db.query("insert into run_scores (client_id, score, floor) values ('bob-browser', 12, 9)");
      await db.query("select delete_my_account()");
    });
    const left = async (table) => Number((await rows(`select count(*) as n from ${table} where user_id = $1`, [BOB]))[0].n);
    for (const table of ["games", "rush_scores", "players", "events", "run_scores"]) expect(await left(table)).toBe(0);
    expect(await rows("select 1 from auth.users where id = $1", [BOB])).toHaveLength(0);
    /* Alice is untouched. */
    expect(await rows("select 1 from auth.users where id = $1", [ALICE])).toHaveLength(1);
    expect(Number((await rows("select count(*) as n from games where user_id = $1", [ALICE]))[0].n)).toBeGreaterThan(0);
  });
});

describe("size limits and flood guard (012)", () => {
  const big = "x".repeat(20001);
  test("oversized rows are refused, normal ones still go in", async () => {
    await as(null, async () => {
      await expect(db.query("insert into games (client_id, pgn) values ('size-test', $1)", [big])).rejects.toThrow(/games_sane/);
      await expect(db.query("insert into games (client_id, pgn) values ($1, '1. e4')", ["c".repeat(65)])).rejects.toThrow(/games_sane/);
      await expect(db.query("insert into blind_utterances (client_id, text) values ('size-test', $1)", ["y".repeat(501)])).rejects.toThrow(/blind_utterances_sane/);
      await db.query("insert into blind_utterances (client_id, text) values ('size-test', 'knight to eff three')");
      await expect(db.query("insert into rank_bot_moves (client_id, game_uid, ply, loss, elo_before, elo_after, detail) values ('size-test', gen_random_uuid(), 1, 0, 1000, 1000, $1)", [JSON.stringify({ pad: "z".repeat(3000) })])).rejects.toThrow(/rank_bot_moves_sane/);
    });
    await game("size-test");
  });

  test("the guard can't be called directly", async () => {
    await expect(as(null, () => db.query("select flood_guard()"))).rejects.toThrow();
  });

  test("a table takes its cap of new rows a minute, then refuses more", async () => {
    const recent = Number((await rows("select count(*) as n from games where created_at > now() - interval '1 minute'"))[0].n);
    await as(null, async () => {
      for (let i = recent; i < 120; i++) await db.query("insert into games (client_id, pgn) values ('flood-test', '1. e4')");
      await expect(db.query("insert into games (client_id, pgn) values ('flood-test', '1. e4')")).rejects.toThrow(/Too many new rows/);
    });
    /* Other tables are unaffected. */
    await as(null, () => db.query("insert into events (name, client_id) values ('page', 'flood-test')"));
  });
});

describe("Blind Chess Trainer progress (013)", () => {
  const CAROL = "33333333-3333-4333-8333-333333333333";
  test("a player saves and reads their own progress; nobody else can see or change it", async () => {
    await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [CAROL]);
    await as(CAROL, async () => {
      await db.query("insert into blind_training (user_id, data) values ($1, $2)", [CAROL, JSON.stringify({ drills: { colors: { level: 3 } } })]);
      await db.query("update blind_training set data = $2 where user_id = $1", [CAROL, JSON.stringify({ drills: { colors: { level: 4 } } })]);
      expect((await rows("select data from blind_training"))[0].data.drills.colors.level).toBe(4);
    });
    await as(ALICE, async () => {
      expect(await rows("select * from blind_training")).toHaveLength(0);
      await db.query("update blind_training set data = '{}' where user_id = $1", [CAROL]);
      await expect(db.query("insert into blind_training (user_id, data) values ($1, '{}')", [CAROL])).rejects.toThrow();
    });
    expect((await rows("select data from blind_training where user_id = $1", [CAROL]))[0].data.drills.colors.level).toBe(4);
  });
  test("a visitor who isn't signed in can't use it at all", async () => {
    await as(null, async () => {
      await expect(db.query("select * from blind_training")).rejects.toThrow(/permission denied/);
      await expect(db.query("insert into blind_training (user_id, data) values ($1, '{}')", [ALICE])).rejects.toThrow();
    });
  });
  test("oversized progress is refused", async () => {
    await as(ALICE, async () => {
      await expect(db.query("insert into blind_training (user_id, data) values ($1, $2)", [ALICE, JSON.stringify({ pad: "x".repeat(9000) })])).rejects.toThrow();
    });
  });
  test("deleting the account deletes it", async () => {
    await as(CAROL, () => db.query("select delete_my_account()"));
    expect(await rows("select 1 from blind_training where user_id = $1", [CAROL])).toHaveLength(0);
  });
});

describe("Puzzle Rank (014)", () => {
  const DAVE = "44444444-4444-4444-8444-444444444444";
  test("a player saves and reads their own rating; nobody else can see or change it", async () => {
    await db.query("insert into auth.users (id) values ($1) on conflict do nothing", [DAVE]);
    await as(DAVE, async () => {
      await db.query("insert into puzzle_rank (user_id, rating, played, data) values ($1, 612, 4, $2)", [DAVE, JSON.stringify({ rating: 612 })]);
      await db.query("update puzzle_rank set rating = 640, played = 5 where user_id = $1", [DAVE]);
      expect((await rows("select rating from puzzle_rank"))[0].rating).toBe(640);
    });
    await as(ALICE, async () => {
      expect(await rows("select * from puzzle_rank")).toHaveLength(0);
      await db.query("update puzzle_rank set rating = 3000 where user_id = $1", [DAVE]);
      await expect(db.query("insert into puzzle_rank (user_id, rating, played, data) values ($1, 500, 0, '{}')", [DAVE])).rejects.toThrow();
    });
    expect((await rows("select rating from puzzle_rank where user_id = $1", [DAVE]))[0].rating).toBe(640);
  });
  test("a visitor who isn't signed in can't use it, and silly ratings are refused", async () => {
    await as(null, async () => {
      await expect(db.query("select * from puzzle_rank")).rejects.toThrow(/permission denied/);
    });
    await as(ALICE, async () => {
      await expect(db.query("insert into puzzle_rank (user_id, rating, played, data) values ($1, 99999, 1, '{}')", [ALICE])).rejects.toThrow();
    });
  });
  test("deleting the account deletes it", async () => {
    await as(DAVE, () => db.query("select delete_my_account()"));
    expect(await rows("select 1 from puzzle_rank where user_id = $1", [DAVE])).toHaveLength(0);
  });
});

describe("Saved reviews (016)", () => {
  const save = (uid, key) => db.query(`insert into saved_reviews (user_id, game_key, site, side, opponent, outcome, accuracy, mistakes, pgn, detail)
    values ($1, $2, 'chesscom', 1, 'Sam', 'win', 81, 2, '1. e4', '{}')`, [uid, key]);
  test("a player keeps their own; nobody else can see, change or add to them", async () => {
    await as(ALICE, () => save(ALICE, "g1"));
    await as(ALICE, async () => expect(await rows("select * from saved_reviews")).toHaveLength(1));
    await as(BOB, async () => {
      expect(await rows("select * from saved_reviews")).toHaveLength(0);
      await db.query("update saved_reviews set practiced = true");
      await db.query("delete from saved_reviews");
      await expect(save(ALICE, "g2")).rejects.toThrow(/row-level security/);
    });
    await as(null, async () => { await expect(db.query("select * from saved_reviews")).rejects.toThrow(/permission denied/); });
    expect(await rows("select practiced from saved_reviews")).toEqual([{ practiced: false }]);
  });
  test("the same game saves once, and only the newest 300 are kept", async () => {
    await as(ALICE, async () => { await expect(save(ALICE, "g1")).rejects.toThrow(/duplicate/); });
    await db.exec("alter table saved_reviews disable trigger saved_reviews_flood");
    await db.query(`insert into saved_reviews (user_id, game_key, site, side, opponent, pgn, detail, created_at)
      select $1, 'old' || n, 'lichess', -1, 'x', '1. e4', '{}', now() - interval '1 day' from generate_series(1, 305) n`, [ALICE]);
    await db.exec("alter table saved_reviews enable trigger saved_reviews_flood");
    expect(await rows("select 1 from saved_reviews")).toHaveLength(300);
    expect(await rows("select 1 from saved_reviews where game_key = 'g1'")).toHaveLength(1);
  });
});

describe("Proving a Chess.com account (016)", () => {
  const EVE = "55555555-5555-4555-8555-555555555555";
  const check = async (uid, name) => {
    await db.exec("delete from chesscom_checks");
    return as(uid, async () => (await rows("select verify_chesscom($1) as r", [name]))[0].r);
  };
  const profile = (name, body, status = 200) => db.query("insert into fake_chesscom values ($1, $2, $3) on conflict (uri) do update set status = $2, body = $3",
    [`https://api.chess.com/pub/player/${name.toLowerCase()}`, status, JSON.stringify({ username: name.toLowerCase(), ...body })]);
  const code = (uid) => as(uid, async () => (await rows("select my_chesscom_code() as c"))[0].c);

  beforeAll(() => db.query("insert into auth.users (id) values ($1) on conflict do nothing", [EVE]));

  test("a name isn't theirs until their own code is on that profile", async () => {
    await profile("Hikaru", { location: "Florida", avatar: "https://images.chesscomfiles.com/a.jpg" });
    expect(await check(EVE, "Hikaru")).toBe("no_code");
    await profile("Hikaru", { location: await code(BOB) });
    expect(await check(EVE, "Hikaru")).toBe("no_code");
    expect(await check(EVE, "nobody_here")).toBe("no_player");
    expect(await check(EVE, "../x")).toBe("no_player");
    await profile("busy_one", {}, 429);
    expect(await check(EVE, "busy_one")).toBe("unreachable");
    expect(await rows("select 1 from chesscom_links")).toHaveLength(0);
  });
  test("the right code proves it, and other players then get the picture", async () => {
    await profile("Eve_Plays", { location: `Ohio ${await code(EVE)}`, avatar: "https://images.chesscomfiles.com/e.jpg" });
    expect(await check(EVE, "Eve_Plays")).toBe("ok");
    await as(BOB, async () => {
      expect(await rows("select * from chesscom_pictures($1)", [[EVE, ALICE]])).toEqual([{ user_id: EVE, username: "Eve_Plays", avatar: "https://images.chesscomfiles.com/e.jpg" }]);
      expect(await rows("select * from chesscom_links")).toHaveLength(0);
      await expect(db.query("insert into chesscom_links (user_id, username) values ($1, 'Hikaru')", [BOB])).rejects.toThrow(/permission denied/);
    });
    await as(null, async () => { await expect(db.query("select * from chesscom_pictures($1)", [[EVE]])).rejects.toThrow(/permission denied/); });
  });
  test("a picture from anywhere but Chess.com is dropped, and checks can't be hammered", async () => {
    await profile("Eve_Plays", { location: await code(EVE), avatar: "https://evil.example/chess.com/x.jpg" });
    expect(await check(EVE, "Eve_Plays")).toBe("ok");
    expect((await rows("select avatar from chesscom_links"))[0].avatar).toBeNull();
    await as(EVE, async () => expect((await rows("select verify_chesscom('Eve_Plays') as r"))[0].r).toBe("wait"));
  });
  test("deleting the account deletes the proof", async () => {
    await as(EVE, () => db.query("select delete_my_account()"));
    expect(await rows("select 1 from chesscom_links")).toHaveLength(0);
  });
});

describe("the Wall of Fame", () => {
  /* The flood tests above filled these. */
  beforeAll(() => db.exec("delete from games; delete from rank_bot_moves; delete from players;"));
  const MATE = ["f3", "e5", "g4", "Qh4#"];
  const win = async (client, { user = null, fair = true, moves = MATE, logged = 2, uid = crypto.randomUUID(), reason = "Checkmate", winner = -1 } = {}) => {
    await db.query("insert into games (client_id, user_id, difficulty_label, player_color, winner, result_reason, pgn, moves, game_uid, fair) values ($1, $2, 'Rank Bot', -1, $6, $5, '1. f3', $3, $4, $7)", [client, user, JSON.stringify(moves), uid, reason, winner, fair]);
    for (let ply = 0; ply < logged; ply++) await db.query("insert into rank_bot_moves (client_id, game_uid, ply, loss, elo_before, elo_after) values ($1, $2, $3, 0, 1000, 1000)", [client, uid, ply * 2]);
  };

  test("lists each winner once, by their typed name, without their private id", async () => {
    await as(null, async () => {
      await win("wall-one"); await win("wall-one");
      await db.query("select sync_player('wall-one', 'Ann', 1000, 2)");
      const wall = await rows("select * from rank_bot_wall");
      expect(wall).toHaveLength(1);
      expect(wall[0]).toMatchObject({ display_name: "Ann", player_color: -1, wins: 2, moves: MATE });
      expect(Object.keys(wall[0]).sort()).toEqual(["created_at", "display_name", "moves", "player_color", "wins"]);
    });
  });

  test("leaves out helped, unlogged, unfinished and lost games, and broken rows", async () => {
    await as(null, async () => {
      await win("wall-two", { fair: false });
      await win("wall-two", { fair: null });
      await win("wall-two", { logged: 0 });
      await win("wall-two", { reason: "Abandoned" });
      await win("wall-two", { winner: 1 });
      await win("wall-two", { moves: "not a list" });
      expect(await rows("select * from rank_bot_wall")).toHaveLength(1);
    });
  });

  test("nobody can write to it, and it shows signed-in players the same thing", async () => {
    await as(BOB, async () => {
      expect(await rows("select * from rank_bot_wall")).toHaveLength(1);
      await expect(db.query("delete from rank_bot_wall")).rejects.toThrow();
    });
  });
});

describe("Chess progress (018)", () => {
  const save = (user, part, value) =>
    db.query(`insert into chess_progress (user_id, ${part}) values ($1, $2) on conflict (user_id) do update set ${part} = excluded.${part} returning updated_at`, [user, JSON.stringify(value)]);

  test("an account saves one part at a time, and only sees its own", async () => {
    await as(ALICE, async () => {
      await save(ALICE, "report", { v: 1 });
      const [first] = await rows("select updated_at from chess_progress");
      await save(ALICE, "misses", { list: [], solved: {} });
      const [row] = await rows("select * from chess_progress");
      expect(row).toMatchObject({ report: { v: 1 }, training: null, misses: { list: [], solved: {} } });
      expect(+row.updated_at).toBeGreaterThan(+first.updated_at);
    });
    await as(BOB, async () => {
      expect(await rows("select * from chess_progress")).toHaveLength(0);
      expect((await db.query("update chess_progress set report = null")).affectedRows).toBe(0);
      await expect(save(ALICE, "report", { v: 2 })).rejects.toThrow();
      await expect(db.query("delete from chess_progress")).rejects.toThrow();
    });
    await as(null, async () => { await expect(rows("select * from chess_progress")).rejects.toThrow(); });
  });

  test("room for the biggest report, but not for anything", async () => {
    /* Thirty 150-move games with twenty mistakes each. */
    const slip = { i: 100, k: "walked", t: "f", loss: 20, end: false, low: false, best: "Nbxd7+", only: true };
    const game = { id: "1".repeat(12), side: 1, plies: 300, outcome: "loss", how: "resignation", slips: Array(20).fill(slip), made: { end: 50, rest: 100 }, won: false, behind: false, moves: Array(300).fill("Nbxd7+").join(" "), opponent: "x".repeat(25), endedAt: 1766000000000, elo: 1200 };
    await as(ALICE, async () => {
      await save(ALICE, "report", { games: Array(30).fill(game) });
      await expect(save(ALICE, "report", { x: "y".repeat(300000) })).rejects.toThrow();
    });
  });

  test("goes when the account does", async () => {
    const CARA = "33333333-3333-4333-8333-333333333333";
    await db.query("insert into auth.users (id) values ($1)", [CARA]);
    await as(CARA, async () => { await save(CARA, "report", {}); await db.query("select delete_my_account()"); });
    expect(await rows("select * from chess_progress where user_id = $1", [CARA])).toHaveLength(0);
  });
});

describe("1v1 results", () => {
  const CARL = "33333333-3333-4333-8333-333333333333";
  let id, n = 0;
  const call = async (uid, sql, params) => (await as(uid, () => rows(`select ${sql} as r`, params)))[0].r;
  const join = (uid, { white = ALICE, black = BOB, tc = "3+2", ranked = true } = {}) => call(uid, "pvp_join($1, $2, $3, $4, $5)", [id, white, black, tc, ranked]);
  const move = (uid, ply, san, { spent = 0, ending = null } = {}) => call(uid, "pvp_move($1, $2, $3, $4, $5)", [id, ply, san, spent, ending]);
  const act = (uid, what, ply = null) => call(uid, "pvp_act($1, $2, $3)", [id, what, ply]);
  /* Lets time pass for this game: everything in it moves back. `except`
     says who kept checking in meanwhile. */
  const pass = (seconds, ...here) => db.query(`update pvp_games set turn_at = turn_at - make_interval(secs => $2),
    white_since = white_since - make_interval(secs => $2), black_since = black_since - make_interval(secs => $2)
    ${here.includes(ALICE) ? "" : ", white_seen = white_seen - make_interval(secs => $2)"} ${here.includes(BOB) ? "" : ", black_seen = black_seen - make_interval(secs => $2)"}
    where id = $1`, [id, seconds]);
  const start = async (opts = {}) => {
    id = `${opts.tactica ? "tc-" : ""}tseek-abcdefghjk-1766600000000-11111111-22222222-r${++n}`;
    await join(ALICE, opts); await join(BOB, opts);
    if (opts.moves === false) return;
    await move(ALICE, 0, "e4"); await move(BOB, 1, "e5");
  };
  beforeAll(async () => { await db.query("insert into auth.users values ($1) on conflict do nothing", [CARL]); await db.exec("insert into auth.users values ('" + ALICE + "'), ('" + BOB + "') on conflict do nothing"); });

  test("the player who dropped gets the loss, however late, with the winner already gone", async () => {
    await start();
    await pass(70, BOB);
    expect(await act(BOB, "left")).toMatchObject({ winner: -1, reason: "Opponent left" });
    await pass(3000);
    expect(await act(ALICE, "look")).toMatchObject({ winner: -1, reason: "Opponent left" });
    expect(await act(ALICE, "left")).toMatchObject({ winner: -1, reason: "Opponent left" });
    expect(await move(ALICE, 2, "Nf3")).toMatchObject({ winner: -1, moves: ["e4", "e5"] });
  });

  test("nobody wins by leaving claims while the other is here, or just after coming back themselves", async () => {
    await start({ tc: "none" });
    await pass(70, ALICE, BOB);
    expect(await act(BOB, "left")).toMatchObject({ reason: null });
    await pass(200);
    expect(await act(ALICE, "left")).toMatchObject({ reason: null });
    await pass(60, ALICE);
    expect(await act(ALICE, "left")).toMatchObject({ winner: 1, reason: "Opponent left" });
  });

  test("time runs on the database's clock, and a late move doesn't beat it", async () => {
    await start();
    await pass(150);
    expect(await act(BOB, "look")).toMatchObject({ reason: null });
    await pass(40);
    expect(await move(ALICE, 2, "Nf3", { spent: 1000 })).toMatchObject({ winner: -1, reason: "Timeout", moves: ["e4", "e5"] });
    expect(await act(BOB, "look")).toMatchObject({ winner: -1, reason: "Timeout" });
  });

  test("a move costs the time the player counted, but no less than really passed, give or take the slack", async () => {
    await start();
    await pass(30);
    const g = await move(ALICE, 2, "Nf3", { spent: 1000 });
    expect(g.w).toBeGreaterThan(180_000 + 2 * 2000 - 30_000);
    expect(g.w).toBeLessThan(180_000 + 2 * 2000 - 27_000);
    await start({ tactica: true });
    await pass(9);
    expect((await move(ALICE, 2, "Nf3", { spent: 4000 })).w).toBe(180_000 + 2 * 2000 - 4000);
  });

  test("a flag is only for the side to move, on the same move", async () => {
    await start();
    expect(await act(BOB, "flag", 2)).toMatchObject({ reason: null });
    expect(await act(ALICE, "flag", 1)).toMatchObject({ reason: null });
    expect(await act(ALICE, "flag", 2)).toMatchObject({ winner: -1, reason: "Timeout" });
  });

  test("moves are taken in turn, once, and only from whose turn it is", async () => {
    await start();
    expect((await move(BOB, 2, "Nf6")).moves).toHaveLength(2);
    expect((await move(ALICE, 0, "d4")).moves).toEqual(["e4", "e5"]);
    expect((await move(ALICE, 4, "Nf3")).moves).toHaveLength(2);
    await move(ALICE, 2, "Nf3");
    expect((await move(ALICE, 2, "Nf3")).moves).toEqual(["e4", "e5", "Nf3"]);
    await expect(move(BOB, 3, "<script>")).rejects.toThrow();
    await expect(move(BOB, 3, "Nc6", { ending: "I win" })).rejects.toThrow();
  });

  test("a draw needs both players, and playing on turns it down", async () => {
    await start();
    expect(await act(ALICE, "draw")).toMatchObject({ offer: 1, reason: null });
    expect(await act(ALICE, "draw")).toMatchObject({ offer: 1, reason: null });
    expect(await act(BOB, "decline")).toMatchObject({ offer: null });
    await act(BOB, "draw");
    expect(await move(ALICE, 2, "Nf3")).toMatchObject({ offer: null });
    await act(BOB, "draw");
    expect(await act(ALICE, "draw")).toMatchObject({ winner: 0, reason: "Agreement" });
  });

  test("resigning, checkmate and calling it off", async () => {
    await start();
    expect(await act(BOB, "abort")).toMatchObject({ reason: null });
    expect(await act(BOB, "resign")).toMatchObject({ winner: 1, reason: "Resignation" });
    expect(await act(ALICE, "resign")).toMatchObject({ winner: 1, reason: "Resignation" });
    await start({ moves: false });
    await move(ALICE, 0, "e4");
    expect(await act(BOB, "abort")).toMatchObject({ winner: 0, reason: "Aborted" });
    await start();
    expect(await move(ALICE, 2, "Qh5#", { ending: "Checkmate" })).toMatchObject({ winner: 1, reason: "Checkmate" });
    await start();
    expect(await act(ALICE, "mated")).toMatchObject({ winner: -1, reason: "Checkmate" });
    await start();
    await move(ALICE, 2, "Qh5");
    await act(ALICE, "mated");
    expect(await act(BOB, "dispute")).toMatchObject({ winner: -1, reason: "Checkmate" });
  });

  test("a made-up ending is voided by the player it cheats, soon after, and by nobody else", async () => {
    await start();
    await move(ALICE, 2, "Qh5#", { ending: "Checkmate" });
    expect(await act(ALICE, "dispute")).toMatchObject({ winner: 1 });
    expect(await act(BOB, "dispute")).toMatchObject({ winner: 0, reason: "No result" });
    await start();
    await move(ALICE, 2, "Qh5#", { ending: "Checkmate" });
    await db.query("update pvp_games set ended_at = ended_at - interval '2 minutes' where id = $1", [id]);
    expect(await act(BOB, "dispute")).toMatchObject({ winner: 1, reason: "Checkmate" });
    await start();
    await act(BOB, "resign");
    expect(await act(ALICE, "dispute")).toMatchObject({ winner: 1, reason: "Resignation" });
  });

  test("the clock waits until both have joined, and they must agree on the game", async () => {
    id = `t1-1766600000000-11111111-22222222-x${++n}`;
    expect(await join(ALICE)).toMatchObject({ both: false, age: null });
    expect((await move(ALICE, 0, "e4")).moves).toEqual([]);
    expect(await join(BOB, { white: BOB, black: ALICE })).toBeNull();
    expect(await join(BOB, { ranked: false })).toBeNull();
    expect(await join(BOB)).toMatchObject({ both: true, moves: [], w: 180_000 });
  });

  test("other people can't join, read or end the game, and nobody touches the table", async () => {
    await start();
    expect(await join(CARL)).toBeNull();
    expect(await act(CARL, "resign")).toBeNull();
    expect(await move(CARL, 2, "Nf3")).toBeNull();
    await expect(call(null, "pvp_act($1, 'look')", [id])).rejects.toThrow();
    for (const who of [null, CARL, ALICE]) {
      await as(who, async () => {
        await expect(db.query("select * from pvp_games")).rejects.toThrow();
        await expect(db.query("update pvp_games set winner = 1")).rejects.toThrow();
        await expect(db.query("select pvp_enter($1)", [id])).rejects.toThrow();
      });
    }
    expect(await act(ALICE, "look")).toMatchObject({ reason: null });
  });

  test("the clocks are the lobby's", async () => {
    for (const { id: tc, baseMs, incMs } of TIME_CONTROLS) {
      expect((await rows("select * from pvp_clock($1)", [tc]))[0]).toEqual({ base_ms: baseMs, inc_ms: incMs });
    }
    expect(TIME_CONTROLS).toHaveLength(4);
  });

  test("old games are cleared out", async () => {
    await start();
    const old = id;
    await db.query("update pvp_games set created_at = now() - interval '31 days' where id = $1", [old]);
    await start();
    expect(await rows("select 1 from pvp_games where id = $1", [old])).toHaveLength(0);
  });
});
