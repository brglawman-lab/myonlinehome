/* Pinewood Therapy, the game at /pinewood/.
 *
 *   GET  /pinewood/                    public — the game, one page
 *   POST /api/pinewood/progress        public — a player who said yes, sharing how they're getting on
 *   GET  /admin/api/pinewood           signed in — everybody's progress, and when the game was last added
 *   POST /admin/api/pinewood/page      signed in — replaces the game
 *   DEL  /admin/api/pinewood/:id       signed in
 *
 * The game itself is not in this repository. It is kept in D1 as gzip in
 * base64, and added from the page at /admin/pinewood/ after signing in.
 *
 * Progress is only sent when the player has answered yes in the game, which
 * tells them who sees it. It is a player name, a day number and a few lines
 * such as "9 dives in the pond". Never anything they type in the game's
 * notebook. Saying no later deletes it. The id is random, made on the
 * player's own device, and is the only thing that lets them change or delete
 * a row. Rows are deleted 90 days after they were last updated.
 */

import { json, authed } from "./api.js";
import { sameOrigin } from "./auth.js";

const MAX_PAGE = 1_900_000; // base64 characters; a D1 value can't be over 2 MB
const KEEP_DAYS = 90;
const MAX_ROWS = 1000;
const NEW_PER_HOUR = 10;

const enc = new TextEncoder();
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const noDb = () => json({ error: "No database bound. See db/SETUP.md." }, 503);

function unbase64(text) {
  const raw = atob(text);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS game_page (
         id      INTEGER PRIMARY KEY CHECK (id = 1),
         version INTEGER NOT NULL,
         body    TEXT NOT NULL
       )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS game_progress (
         id          TEXT PRIMARY KEY,
         name        TEXT,
         day         INTEGER NOT NULL,
         lines       TEXT NOT NULL,
         sender_hash TEXT,
         created_at  TEXT NOT NULL,
         updated_at  TEXT NOT NULL
       )`
    ),
  ]);
  tablesReady = true;
}

/* ---------- the page ---------- */

export async function gamePage(request, env) {
  if (!env.DB) return new Response("Not found", { status: 404 });
  await ensureTables(env);
  const now = await env.DB.prepare(`SELECT version FROM game_page WHERE id = 1`).first();
  if (!now) return new Response("Not here yet", { status: 404, headers: { "cache-control": "no-store", "x-robots-tag": "noindex, nofollow" } });
  const headers = {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-cache",
    "x-robots-tag": "noindex, nofollow",
    etag: `W/"${now.version}"`,
  };
  if ((request.headers.get("if-none-match") || "").includes(`"${now.version}"`)) return new Response(null, { status: 304, headers });
  if (request.method === "HEAD") return new Response(null, { headers });
  const row = await env.DB.prepare(`SELECT version, body FROM game_page WHERE id = 1`).first();
  headers.etag = `W/"${row.version}"`;
  headers["content-encoding"] = "gzip";
  return new Response(unbase64(row.body), { headers, encodeBody: "manual" });
}

export async function saveGamePage(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  let page;
  try {
    ({ page } = await request.json());
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  if (typeof page !== "string" || !/^H4sI[A-Za-z0-9+/]+=*$/.test(page)) return json({ error: "That isn't a gzipped page" }, 400);
  if (page.length > MAX_PAGE) return json({ error: "That page is too big" }, 413);
  await ensureTables(env);
  const version = Date.now();
  await env.DB.prepare(
    `INSERT INTO game_page (id, version, body) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET version = excluded.version, body = excluded.body`
  ).bind(version, page).run();
  return json({ ok: true, version });
}

/* ---------- how players are getting on ---------- */

const clean = (v, max) => String(v ?? "").replace(/\s+/g, " ").trim().slice(0, max);

async function senderHash(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  const day = new Date().toISOString().slice(0, 10);
  return hex(await crypto.subtle.digest("SHA-256", enc.encode("pinewood|" + ip + "|" + day))).slice(0, 24);
}

const cutoff = () => new Date(Date.now() - KEEP_DAYS * 86400_000).toISOString();

export async function shareProgress(request, env) {
  if (!env.DB) return noDb();
  if (!sameOrigin(request)) return json({ error: "Cross-site request refused" }, 403);
  let body;
  try {
    const text = await request.text();
    if (text.length > 6000) return json({ error: "Too big" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  const id = String(body?.id ?? "");
  if (!/^[a-f0-9]{32}$/.test(id)) return json({ error: "Bad id" }, 400);
  await ensureTables(env);
  if (body.stop === true) {
    await env.DB.prepare(`DELETE FROM game_progress WHERE id = ?`).bind(id).run();
    return json({ ok: true });
  }
  const day = Number(body.day);
  if (!Number.isInteger(day) || day < 1 || day > 9999) return json({ error: "Bad day" }, 400);
  const name = clean(body.name, 40) || null;
  const lines = JSON.stringify((Array.isArray(body.lines) ? body.lines : []).slice(0, 12).map((l) => clean(l, 300)).filter(Boolean));
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(`UPDATE game_progress SET name = ?, day = ?, lines = ?, updated_at = ? WHERE id = ?`)
    .bind(name, day, lines, now, id).run();
  if (updated.meta.changes) return json({ ok: true });

  const hash = await senderHash(request);
  await env.DB.prepare(`DELETE FROM game_progress WHERE updated_at < ?`).bind(cutoff()).run();
  const count = await env.DB.prepare(`SELECT COUNT(*) AS n, SUM(sender_hash = ? AND created_at > ?) AS mine FROM game_progress`)
    .bind(hash, new Date(Date.now() - 3600_000).toISOString()).first();
  if (count.n >= MAX_ROWS || (count.mine || 0) >= NEW_PER_HOUR) return json({ error: "Too many new games just now" }, 429);
  await env.DB.prepare(
    `INSERT INTO game_progress (id, name, day, lines, sender_hash, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, day = excluded.day, lines = excluded.lines, updated_at = excluded.updated_at`
  ).bind(id, name, day, lines, hash, now, now).run();
  return json({ ok: true });
}

export async function listProgress(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  await ensureTables(env);
  await env.DB.prepare(`DELETE FROM game_progress WHERE updated_at < ?`).bind(cutoff()).run();
  const page = await env.DB.prepare(`SELECT version FROM game_page WHERE id = 1`).first();
  const { results } = await env.DB.prepare(`SELECT id, name, day, lines, created_at, updated_at FROM game_progress ORDER BY updated_at DESC`).all();
  return json({
    page: page ? page.version : null,
    games: (results || []).map((r) => ({ id: r.id, name: r.name, day: r.day, lines: JSON.parse(r.lines), startedAt: r.created_at, updatedAt: r.updated_at })),
  });
}

export async function deleteProgress(request, env, id) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  await ensureTables(env);
  await env.DB.prepare(`DELETE FROM game_progress WHERE id = ?`).bind(id).run();
  return json({ deleted: id });
}
