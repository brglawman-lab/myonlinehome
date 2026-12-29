/* Mole Check at /admin/moles/.
 *
 *   GET  /admin/api/moles               signed in — {records, used, limit}
 *   POST /admin/api/moles               signed in — save records (newest change wins)
 *   DEL  /admin/api/moles               signed in — erase everything ({confirm: "ERASE"})
 *   POST /admin/api/moles/photos        signed in — multipart: id, full, thumb
 *   GET  /admin/api/moles/photos/:id    signed in — the photo (?size=thumb for the small one)
 *   DEL  /admin/api/moles/photos/:id    signed in — erase the photo's image data
 *
 * These are medical photographs. Every route needs the sign-in, nothing here
 * is public, images are sent with no-store-style caching (the browser must ask
 * again each time, so signing out really does lock them), and deleting a photo
 * erases its bytes rather than hiding them. No analysis happens here: the page
 * does it on the device (public/admin/moles/vision.js) and no photo is sent to
 * any other service.
 *
 * mole_records holds everything that isn't an image, one row per thing, as
 * JSON: kind 'photo', 'mole', 'check' (a comparison) or 'settings'. Like the
 * trips and cleaning lists, each change carries the time it was made and a
 * save only overwrites a row if it is at least as new. A deleted row keeps its
 * id and time but its contents are wiped.
 *
 * mole_images holds the pictures, in pieces if need be, because one D1 row
 * can't be more than 2 MB (the page keeps them under 1.4 MB, so usually one). The tables are created on first use.
 */

import { json, authed } from "./api.js";

const KINDS = ["photo", "mole", "check", "settings"];
const ID = /^[a-z0-9][a-z0-9-]{0,59}$/;
const PIECE = 1_400_000;
const MAX_PHOTO = 3_000_000;
const MAX_RECORD = 400_000;
/* The site shares one database with everything else, and Cloudflare's free plan
 * stops at 500 MB. Stop well short of that so photos can't take the site down. */
const LIMIT = 380_000_000;

const noDb = () => json({ error: "No database bound. See db/SETUP.md." }, 503);

let tableReady = false;
async function ensureTables(env) {
  if (tableReady) return;
  await env.DB.batch([
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS mole_records (
         kind        TEXT NOT NULL,
         id          TEXT NOT NULL,
         data        TEXT,
         updated_at  TEXT NOT NULL,
         deleted_at  TEXT,
         PRIMARY KEY (kind, id)
       )`
    ),
    env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS mole_images (
         photo  TEXT NOT NULL,
         size   TEXT NOT NULL,
         piece  INTEGER NOT NULL,
         mime   TEXT NOT NULL,
         bytes  INTEGER NOT NULL,
         data   BLOB NOT NULL,
         PRIMARY KEY (photo, size, piece)
       )`
    ),
  ]);
  tableReady = true;
}

const usedBytes = async (env) =>
  (await env.DB.prepare(`SELECT COALESCE(SUM(bytes), 0) AS n FROM mole_images`).first()).n;

async function ready(request, env) {
  if (!authed(request)) return json({ error: "Not signed in" }, 401);
  if (!env.DB) return noDb();
  await ensureTables(env);
  return null;
}

export async function listMoles(request, env) {
  const stop = await ready(request, env);
  if (stop) return stop;
  const { results } = await env.DB.prepare(
    `SELECT kind, id, data, updated_at FROM mole_records WHERE deleted_at IS NULL ORDER BY updated_at`
  ).all();
  const records = [];
  for (const r of results || []) {
    try { records.push({ kind: r.kind, id: r.id, updatedAt: r.updated_at, data: JSON.parse(r.data) }); } catch { /* skip a damaged row */ }
  }
  return json({ records, used: await usedBytes(env), limit: LIMIT });
}

export async function saveMoles(request, env) {
  const stop = await ready(request, env);
  if (stop) return stop;
  let body;
  try { body = await request.json(); } catch { return json({ error: "Body must be JSON" }, 400); }
  const rows = Array.isArray(body) ? body : [body];
  if (rows.length > 100) return json({ error: "Too many changes in one request" }, 413);
  const now = new Date().toISOString();
  const stmt = env.DB.prepare(
    `INSERT INTO mole_records (kind, id, data, updated_at, deleted_at) VALUES (?1, ?2, ?3, ?4, ?5)
     ON CONFLICT(kind, id) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at, deleted_at = excluded.deleted_at
     WHERE excluded.updated_at >= mole_records.updated_at`
  );
  const batch = [];
  for (const r of rows) {
    if (!r || !KINDS.includes(r.kind) || typeof r.id !== "string" || !ID.test(r.id)) return json({ error: "Each change needs a kind and an id" }, 400);
    if (!r.deleted && (!r.data || typeof r.data !== "object" || Array.isArray(r.data))) return json({ error: "Each change needs its data" }, 400);
    const data = r.deleted ? null : JSON.stringify(r.data);
    if (data && data.length > MAX_RECORD) return json({ error: "That record is too large" }, 413);
    // A clock that runs fast must not be able to lock a row against later changes.
    const updated = typeof r.updatedAt === "string" && r.updatedAt <= now ? r.updatedAt : now;
    batch.push(stmt.bind(r.kind, r.id, data, updated, r.deleted ? updated : null));
  }
  if (batch.length) await env.DB.batch(batch);
  return json({ saved: batch.length });
}

export async function eraseMoles(request, env) {
  const stop = await ready(request, env);
  if (stop) return stop;
  let body = {};
  try { body = await request.json(); } catch { /* refused below */ }
  if (body.confirm !== "ERASE") return json({ error: 'Send {"confirm": "ERASE"} to erase every photo and record' }, 400);
  await env.DB.batch([env.DB.prepare(`DELETE FROM mole_images`), env.DB.prepare(`DELETE FROM mole_records`)]);
  return json({ erased: true });
}

export async function uploadMolePhoto(request, env) {
  const stop = await ready(request, env);
  if (stop) return stop;
  let form;
  try { form = await request.formData(); } catch { return json({ error: "Send the photo as multipart/form-data" }, 400); }
  const id = String(form.get("id") || "");
  if (!ID.test(id)) return json({ error: "The photo needs an id" }, 400);
  const files = [["full", form.get("full")], ["thumb", form.get("thumb")]];
  let total = 0;
  for (const [name, f] of files) {
    if (!f || typeof f === "string") return json({ error: `Missing the ${name} image` }, 400);
    if (!/^image\/(jpeg|webp|png)$/.test(f.type)) return json({ error: "The photo must be a JPEG, PNG or WebP" }, 415);
    total += f.size;
  }
  if (total > MAX_PHOTO) return json({ error: "That photo is too large to store" }, 413);
  if ((await usedBytes(env)) + total > LIMIT) {
    return json({ error: "Photo storage is full. Download a backup, then delete some older photos." }, 507);
  }
  const batch = [env.DB.prepare(`DELETE FROM mole_images WHERE photo = ?`).bind(id)];
  const put = env.DB.prepare(`INSERT INTO mole_images (photo, size, piece, mime, bytes, data) VALUES (?, ?, ?, ?, ?, ?)`);
  for (const [name, f] of files) {
    const buf = await f.arrayBuffer();
    for (let i = 0, n = 0; i < buf.byteLength; i += PIECE, n++) {
      const part = buf.slice(i, i + PIECE);
      batch.push(put.bind(id, name, n, f.type, part.byteLength, part));
    }
  }
  await env.DB.batch(batch);
  return json({ saved: 1, id, bytes: total });
}

export async function getMolePhoto(request, env, id) {
  const stop = await ready(request, env);
  if (stop) return stop;
  const size = new URL(request.url).searchParams.get("size") === "thumb" ? "thumb" : "full";
  const tag = `"${id}-${size}"`;
  const headers = { "cache-control": "private, no-cache", etag: tag, vary: "cookie" };
  const { results: parts } = await env.DB.prepare(
    `SELECT piece, mime FROM mole_images WHERE photo = ? AND size = ? ORDER BY piece`
  ).bind(id, size).all();
  if (!parts || !parts.length) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  // An id is never reused for a different picture, so the browser's copy is
  // good — but only once this request has shown it is still signed in.
  if (request.headers.get("if-none-match") === tag) return new Response(null, { status: 304, headers });
  const stmt = env.DB.prepare(`SELECT data FROM mole_images WHERE photo = ? AND size = ? AND piece = ?`);
  const bufs = [];
  for (const p of parts) {
    const row = await stmt.bind(id, size, p.piece).first();
    if (!row) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
    bufs.push(row.data instanceof ArrayBuffer ? row.data : new Uint8Array(row.data));
  }
  return new Response(new Blob(bufs), { headers: { ...headers, "content-type": parts[0].mime } });
}

export async function deleteMolePhoto(request, env, id) {
  const stop = await ready(request, env);
  if (stop) return stop;
  await env.DB.prepare(`DELETE FROM mole_images WHERE photo = ?`).bind(id).run();
  return json({ removed: 1, id });
}
