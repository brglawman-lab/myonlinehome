/* Pinewood Therapy, the game at /pinewood/: online backup of saved games.
 *
 *   POST /api/pinewood/save     public: {code?, rev?, data} -> {code, rev}
 *   POST /api/pinewood/open     public: {codes: [...]} or {mine: true} -> {found: [{code, rev, data}]}
 *   POST /api/pinewood/forget   public: {code}
 *
 * The game itself is static files in public/pinewood/. It is built somewhere
 * else, so don't edit those files here: see README.md.
 *
 * There are no accounts. Each player has one short code and it stands for all
 * of their games. Whoever has the code can open them, so codes are random,
 * only a hash of each one is stored, and wrong guesses are limited per
 * connection. `data` is gzipped JSON in base64 that only the game reads: the
 * games, the player's name in the game and anything typed in its notebook.
 *
 * `rev` goes up by one with every save. A save that isn't based on the latest
 * one is refused with 409 and gets the latest back, so the game can join the
 * two together and nothing is overwritten.
 *
 * A browser's codes are also kept in an HttpOnly cookie, because Safari empties
 * a page's own storage after a week without a visit. It is only sent to
 * /api/pinewood/. Games nobody has saved for 400 days are deleted, as the
 * privacy notice says.
 */

import { json } from "./api.js";
import { sameOrigin } from "./auth.js";

const LETTERS = "BCDFGHJKLMNPQRSTVWXZ23456789"; // no vowels so no words, and nothing that looks like something else
const CODE = /^[BCDFGHJKLMNPQRSTVWXZ2-9]{8}$/;
const COOKIE = "pinewood";
const MAX_CODES = 6;            // players on one phone
const MAX_DATA = 250_000;       // characters, for one player
const MAX_TOTAL = 60_000_000;   // characters, for everybody: the database is shared with the rest of the site
const NEW_PER_HOUR = 20;
const WRONG_PER_HOUR = 20;
const KEEP_DAYS = 400;

const enc = new TextEncoder();
const hex = (bytes) => [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, "0")).join("");
const sha = async (text) => hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
const ago = (ms) => new Date(Date.now() - ms).toISOString();
const HOUR = 3600_000;

let tablesReady = false;
async function ensureTables(env) {
  if (tablesReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS pinewood_games (
         id         TEXT PRIMARY KEY,
         rev        INTEGER NOT NULL,
         data       TEXT NOT NULL,
         size       INTEGER NOT NULL,
         created_at TEXT NOT NULL,
         updated_at TEXT NOT NULL
       )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS pinewood_tries (
         sender_hash TEXT NOT NULL,
         kind        TEXT NOT NULL,
         created_at  TEXT NOT NULL
       )`
    ),
  ]);
  tablesReady = true;
}

/* ---------- counting tries, against a one-way code and never the address ---------- */

async function sender(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  return (await sha("pinewood|" + ip + "|" + new Date().toISOString().slice(0, 10))).slice(0, 24);
}
async function tries(env, who, kind) {
  const row = await env.DB.prepare(`SELECT COUNT(*) AS n FROM pinewood_tries WHERE sender_hash = ? AND kind = ? AND created_at > ?`)
    .bind(who, kind, ago(HOUR)).first();
  return row?.n || 0;
}
const countTry = (env, who, kind) => env.DB.batch([
  env.DB.prepare(`INSERT INTO pinewood_tries (sender_hash, kind, created_at) VALUES (?, ?, ?)`).bind(who, kind, new Date().toISOString()),
  env.DB.prepare(`DELETE FROM pinewood_tries WHERE created_at < ?`).bind(ago(HOUR)),
]);

/* ---------- the codes ---------- */

function newCode() {
  let code = "";
  while (code.length < 8) {
    for (const b of crypto.getRandomValues(new Uint8Array(16))) if (b < 252 && code.length < 8) code += LETTERS[b % 28]; // 252 is 9 x 28, so every letter is as likely
  }
  return code;
}
const idOf = (code) => sha("pinewood-code|" + code);

function cookieCodes(request) {
  const m = (request.headers.get("cookie") || "").match(new RegExp("(?:^|;\\s*)" + COOKIE + "=([^;]*)"));
  return m ? m[1].split(".").filter((c) => CODE.test(c)).slice(0, MAX_CODES) : [];
}
function remember(res, codes) {
  const list = [...new Set(codes)].slice(0, MAX_CODES);
  res.headers.append("set-cookie", `${COOKIE}=${list.join(".")}; Path=/api/pinewood/; HttpOnly; Secure; SameSite=Strict; Max-Age=${list.length ? KEEP_DAYS * 86400 : 0}`);
  return res;
}

/* ---------- requests ---------- */

export async function pinewood(request, env, what) {
  if (!env.DB) return json({ error: "No database bound. See db/SETUP.md." }, 503);
  if (!sameOrigin(request)) return json({ error: "Cross-site request refused" }, 403);
  let body;
  try {
    const text = await request.text();
    if (text.length > MAX_DATA + 1000) return json({ error: "Too big" }, 413);
    body = JSON.parse(text);
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }
  if (!body || typeof body !== "object") return json({ error: "Body must be JSON" }, 400);
  if (what === "save") return save(request, env, body);
  if (what === "open") return open(request, env, body);
  if (what === "forget") return forget(request, env, body);
  return json({ error: "No such endpoint" }, 404);
}

async function roomFor(env, more) {
  const row = await env.DB.prepare(`SELECT COALESCE(SUM(size), 0) AS n FROM pinewood_games`).first();
  return row.n + more <= MAX_TOTAL;
}

async function save(request, env, body) {
  const data = body.data;
  if (typeof data !== "string" || !/^H4sI[A-Za-z0-9+/]+=*$/.test(data)) return json({ error: "That isn't a saved game" }, 400);
  if (data.length > MAX_DATA) return json({ error: "Too big" }, 413);
  await ensureTables(env);
  const now = new Date().toISOString();

  if (!body.code) {
    const who = await sender(request);
    if ((await tries(env, who, "new")) >= NEW_PER_HOUR) return json({ error: "Too many new players just now" }, 429);
    await countTry(env, who, "new");
    await env.DB.prepare(`DELETE FROM pinewood_games WHERE updated_at < ?`).bind(ago(KEEP_DAYS * 24 * HOUR)).run();
    if (!(await roomFor(env, data.length))) return json({ error: "Full" }, 507);
    const code = newCode();
    await env.DB.prepare(`INSERT INTO pinewood_games (id, rev, data, size, created_at, updated_at) VALUES (?, 1, ?, ?, ?, ?)`)
      .bind(await idOf(code), data, data.length, now, now).run();
    return remember(json({ ok: true, code, rev: 1 }), [code, ...cookieCodes(request)]);
  }

  const code = String(body.code), rev = Number(body.rev);
  if (!CODE.test(code)) return json({ error: "Bad code" }, 400);
  const id = await idOf(code);
  const row = await env.DB.prepare(`SELECT rev, size FROM pinewood_games WHERE id = ?`).bind(id).first();
  if (!row) return missed(request, env);
  if (row.rev === rev) {
    if (data.length > row.size + 20_000 && !(await roomFor(env, data.length - row.size))) return json({ error: "Full" }, 507);
    const done = await env.DB.prepare(`UPDATE pinewood_games SET rev = rev + 1, data = ?, size = ?, updated_at = ? WHERE id = ? AND rev = ?`)
      .bind(data, data.length, now, id, rev).run();
    if (done.meta.changes) return remember(json({ ok: true, rev: rev + 1 }), [code, ...cookieCodes(request)]);
  }
  const latest = await env.DB.prepare(`SELECT rev, data FROM pinewood_games WHERE id = ?`).bind(id).first();
  return latest ? json({ error: "There's a later save", rev: latest.rev, data: latest.data }, 409) : json({ error: "No such code" }, 404);
}

async function missed(request, env) {
  const who = await sender(request);
  if ((await tries(env, who, "wrong")) >= WRONG_PER_HOUR) return json({ error: "Too many wrong codes. Try again in an hour." }, 429);
  await countTry(env, who, "wrong");
  return json({ error: "No such code" }, 404);
}

async function open(request, env, body) {
  const kept = cookieCodes(request);
  const codes = body.mine === true ? kept : (Array.isArray(body.codes) ? body.codes : []).map(String).filter((c) => CODE.test(c)).slice(0, MAX_CODES);
  if (!codes.length) return json({ ok: true, found: [] });
  await ensureTables(env);
  const who = await sender(request);
  if ((await tries(env, who, "wrong")) >= WRONG_PER_HOUR) return json({ error: "Too many wrong codes. Try again in an hour." }, 429);
  const found = [];
  for (const code of new Set(codes)) {
    const row = await env.DB.prepare(`SELECT rev, data FROM pinewood_games WHERE id = ?`).bind(await idOf(code)).first();
    if (row) found.push({ code, rev: row.rev, data: row.data });
    else await countTry(env, who, "wrong");
  }
  const res = json({ ok: true, found });
  return found.length ? remember(res, [...found.map((f) => f.code), ...kept]) : res;
}

async function forget(request, env, body) {
  const code = String(body.code || "");
  if (!CODE.test(code)) return json({ error: "Bad code" }, 400);
  await ensureTables(env);
  const done = await env.DB.prepare(`DELETE FROM pinewood_games WHERE id = ?`).bind(await idOf(code)).run();
  if (!done.meta.changes) return missed(request, env);
  return remember(json({ ok: true }), cookieCodes(request).filter((c) => c !== code));
}
