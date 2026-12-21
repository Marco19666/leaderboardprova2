// LeaderboardOnline server v1.1.0 - trial limits + full mode
const VERSION = "1.2.1";
const TRIAL_TOP_LIMIT = 5;
const TRIAL_EXPIRY_SECONDS = 30 * 24 * 60 * 60;

async function ensureSchema(env) {
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS scores (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    game_id TEXT NOT NULL,
    player TEXT NOT NULL,
    score INTEGER NOT NULL,
    created_at INTEGER NOT NULL
  )`).run();
  await env.DB.prepare(`CREATE INDEX IF NOT EXISTS idx_scores_game_score ON scores(game_id, score DESC)`).run();
  await env.DB.prepare(`UPDATE scores SET game_id = LOWER(game_id) WHERE game_id != LOWER(game_id)`).run();
  await env.DB.prepare(`CREATE TABLE IF NOT EXISTS trial_installs (
    install_id TEXT PRIMARY KEY,
    game_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`).run();
  const cutoff = Math.floor(Date.now() / 1000) - TRIAL_EXPIRY_SECONDS;
  await env.DB.prepare(`DELETE FROM scores WHERE game_id LIKE 'trial:%' AND created_at < ?`).bind(cutoff).run();
}

function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json" } });
}

async function trialGameId(env, request, gameId) {
  // Returns the effective game_id for trial mode, or null if this install
  // already used its one trial game with a different GameId.
  const installId = (request.headers.get("x-install-id") || "unknown").slice(0, 64);
  const row = await env.DB.prepare("SELECT game_id FROM trial_installs WHERE install_id = ?").bind(installId).first();
  if (row) {
    return row.game_id === gameId ? "trial:" + gameId : null;
  }
  await env.DB.prepare("INSERT INTO trial_installs (install_id, game_id, created_at) VALUES (?, ?, ?)")
    .bind(installId, gameId, Math.floor(Date.now() / 1000)).run();
  return "trial:" + gameId;
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const trial = request.headers.get("x-trial") === "1";
    try {
      await ensureSchema(env);
      if (url.pathname === "/health") {
        return json({ ok: true, version: VERSION, db: env.DB ? "connected" : "missing DB binding", api_key: env.API_KEY ? "set" : "missing" });
      }
      if (!trial && !env.API_KEY) {
        return json({ ok: false, error: "API_KEY secret is not set on this server" }, 503);
      }
      if (!trial && request.headers.get("x-api-key") !== env.API_KEY) {
        return json({ ok: false, error: "Wrong ApiKey" }, 401);
      }
      if (url.pathname === "/submit" && request.method === "POST") {
        const body = await request.json();
        let gameId = String(body.gameId || "").trim().toLowerCase();
        const player = String(body.player || "Player").trim().slice(0, 24) || "Player";
        const score = Math.floor(Number(body.score));
        if (!gameId) return json({ ok: false, error: "Missing GameId" }, 400);
        if (!Number.isFinite(score)) return json({ ok: false, error: "Invalid score" }, 400);
        if (trial) {
          gameId = await trialGameId(env, request, gameId);
          if (!gameId) return json({ ok: false, error: "Trial mode allows 1 game only" }, 403);
        }
        const now = Math.floor(Date.now() / 1000);
        const res = await env.DB.prepare(
          "INSERT INTO scores (game_id, player, score, created_at) VALUES (?, ?, ?, ?)"
        ).bind(gameId, player, score, now).run();
        const rankRow = await env.DB.prepare(
          "SELECT COUNT(*) AS c FROM scores WHERE game_id = ? AND score > ?"
        ).bind(gameId, score).first();
        return json({ ok: true, rank: (rankRow.c || 0) + 1, id: res.meta.last_row_id, trial: trial });
      }
      if (url.pathname === "/top") {
        let gameId = (url.searchParams.get("gameId") || "").trim().toLowerCase();
        let limit = parseInt(url.searchParams.get("limit") || "10", 10);
        if (!gameId) return json({ ok: false, error: "Missing GameId" }, 400);
        if (!Number.isFinite(limit) || limit < 1) limit = 10;
        if (trial) {
          gameId = await trialGameId(env, request, gameId);
          if (!gameId) return json({ ok: false, error: "Trial mode allows 1 game only" }, 403);
          if (limit > TRIAL_TOP_LIMIT) limit = TRIAL_TOP_LIMIT;
        }
        if (limit > 100) limit = 100;
        const rows = await env.DB.prepare(
          "SELECT player, score, created_at FROM scores WHERE game_id = ? ORDER BY score DESC, created_at ASC LIMIT ?"
        ).bind(gameId, limit).all();
        return json({ ok: true, scores: rows.results, trial: trial });
      }
      return json({ ok: false, error: "Not found" }, 404);
    } catch (e) {
      return json({ ok: false, error: String(e && e.message || e) }, 500);
    }
  }
};
