/* Trip planning at /admin/trips/.
 *
 *   GET  /admin/api/trips          signed in — {trips: [{trip, title, done, total, updatedAt}]}
 *   GET  /admin/api/trips/:trip    signed in — {items: [...]} for one trip
 *   POST /admin/api/trips/:trip    signed in — save items (array of rows, newest change wins)
 *
 * Every trip is a set of rows in D1 `trip_items`, keyed by (trip, id). A row's
 * `kind` says what it is:
 *   title    the trip's name (one per trip; label is the name)
 *   section  a heading such as "Car hire" (label is the heading)
 *   task     a to-do: label, optional note, optional `who`, and `doneOn`
 *            (the UK date it was ticked, or null)
 *   info     a block of reference text in a section: label is its heading,
 *            note its body
 * Tasks and info blocks name their section in `section` (the section row's id).
 *
 * Nothing about any particular trip is written here or anywhere else in this
 * repository, because the repository is public: dates away from home and who
 * is going belong in the database only. A trip's starting list is loaded on
 * the page itself (its Import box, or an #import= link).
 *
 * Sync works like the cleaning list: each change carries the time it was made
 * and a save only overwrites a row if it is at least as new, so two devices
 * editing at once agree. Deletes are soft for the same reason.
 */

import { json, authed } from "./api.js";

const KINDS = ["title", "section", "task", "info"];
const SLUG = /^[a-z0-9][a-z0-9-]{0,39}$/;
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const noDb = () => json({ error: "No database bound. See db/SETUP.md." }, 503);
const clip = (s, n) => (typeof s === "string" ? s.trim().slice(0, n) : "");

let tableReady = false;
async function ensureTable(env) {
  if (tableReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS trip_items (
         trip        TEXT NOT NULL,
         id          TEXT NOT NULL,
         kind        TEXT NOT NULL,
         section     TEXT,
         label       TEXT NOT NULL,
         note        TEXT,
         who         TEXT,
         done_on     TEXT,
         sort        INTEGER NOT NULL DEFAULT 0,
         updated_at  TEXT NOT NULL,
         deleted_at  TEXT,
         PRIMARY KEY (trip, id)
       )`
    ),
  ]);
  tableReady = true;
}

async function liveItems(env, trip) {
  const { results } = await env.DB.prepare(
    `SELECT id, kind, section, label, note, who, done_on, sort, updated_at FROM trip_items
     WHERE trip = ?1 AND deleted_at IS NULL ORDER BY sort, label`
  ).bind(trip).all();
  return (results || []).map((r) => ({
    id: r.id, kind: r.kind, section: r.section, label: r.label, note: r.note, who: r.who,
    doneOn: r.done_on, sort: r.sort, updatedAt: r.updated_at,
  }));
}

export async function listTrips(request, env) {
  if (!authed(request)) return json({ error: "Not signed in" }, 401);
  if (!env.DB) return noDb();
  await ensureTable(env);
  const { results } = await env.DB.prepare(
    `SELECT trip,
            MAX(CASE WHEN kind = 'title' THEN label END) AS title,
            SUM(CASE WHEN kind = 'task' THEN 1 ELSE 0 END) AS total,
            SUM(CASE WHEN kind = 'task' AND done_on IS NOT NULL THEN 1 ELSE 0 END) AS done,
            MAX(updated_at) AS updated_at
     FROM trip_items WHERE deleted_at IS NULL GROUP BY trip ORDER BY MAX(updated_at) DESC`
  ).all();
  return json({
    trips: (results || []).map((r) => ({
      trip: r.trip, title: r.title || r.trip, total: r.total || 0, done: r.done || 0, updatedAt: r.updated_at,
    })),
  });
}

export async function getTrip(request, env, trip) {
  if (!authed(request)) return json({ error: "Not signed in" }, 401);
  if (!env.DB) return noDb();
  if (!SLUG.test(trip)) return json({ error: "No such trip" }, 404);
  await ensureTable(env);
  return json({ items: await liveItems(env, trip) });
}

export async function saveTrip(request, env, trip) {
  if (!authed(request)) return json({ error: "Not signed in" }, 401);
  if (!env.DB) return noDb();
  if (!SLUG.test(trip)) return json({ error: "A trip's address can only use a–z, 0–9 and hyphens" }, 400);
  let body;
  try { body = await request.json(); } catch { return json({ error: "Body must be JSON" }, 400); }
  const rows = Array.isArray(body) ? body : [body];
  if (rows.length > 300) return json({ error: "Too many items in one request" }, 413);

  await ensureTable(env);
  const now = new Date().toISOString();
  const stmt = env.DB.prepare(
    `INSERT INTO trip_items (trip, id, kind, section, label, note, who, done_on, sort, updated_at, deleted_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)
     ON CONFLICT(trip, id) DO UPDATE SET
       kind = excluded.kind, section = excluded.section, label = excluded.label, note = excluded.note,
       who = excluded.who, done_on = excluded.done_on, sort = excluded.sort,
       updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
     WHERE excluded.updated_at >= trip_items.updated_at`
  );
  const batch = [];
  for (const r of rows) {
    const id = r && typeof r.id === "string" ? r.id : "";
    const label = clip(r && r.label, 160);
    const kind = r && KINDS.includes(r.kind) ? r.kind : "";
    if (!ID.test(id) || !label || !kind) return json({ error: "Each item needs an id, a kind and a name" }, 400);
    const section = typeof r.section === "string" && ID.test(r.section) ? r.section : null;
    const note = clip(r.note, 2000) || null;
    const who = clip(r.who, 40) || null;
    const doneOn = kind === "task" && typeof r.doneOn === "string" && DAY.test(r.doneOn) ? r.doneOn : null;
    const sort = Number.isFinite(r.sort) ? Math.round(r.sort) : 0;
    // A clock that runs fast must not be able to lock a row against later changes.
    const updated = typeof r.updatedAt === "string" && r.updatedAt <= now ? r.updatedAt : now;
    batch.push(stmt.bind(trip, id, kind, section, label, note, who, doneOn, sort, updated, r.deleted ? updated : null));
  }
  if (batch.length) await env.DB.batch(batch);
  return json({ saved: batch.length, items: await liveItems(env, trip) });
}
