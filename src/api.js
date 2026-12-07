/* API handlers for myonlinehome: recipes and the room storage tracker.
 *
 *   GET  /api/recipes                      public
 *   GET  /api/recipes/deleted              public
 *   POST /admin/api/recipes                signed in
 *   DEL  /admin/api/recipes/:id            signed in
 *   GET  /admin/api/storage-rooms          signed in
 *   POST /admin/api/storage-rooms          signed in
 *   DEL  /admin/api/storage-rooms/:id      signed in
 *   GET  /admin/api/storage-readings       signed in
 *   POST /admin/api/storage-readings       signed in
 *   DEL  /admin/api/storage-readings/:id   signed in
 *
 * The router (src/index.js) checks the site's own sign-in (src/auth.js) for
 * everything under /admin/api/; each handler here checks it again with
 * authed(), so a routing mistake can't open one up.
 */

export const json = (data, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });

const noDb = () =>
  json({ error: "No database bound. See db/SETUP.md." }, 503);

/* Requests the router has already checked against the /admin/ sign-in
 * (src/auth.js). A WeakSet rather than a header, so it can't be faked. */
export const signedInRequests = new WeakSet();

/* The only way to be authorised is the site's own sign-in, checked by the
 * router. */
export const authed = (request) => signedInRequests.has(request);

/* ---------- recipes ----------
 *
 * The recipes in public/recipes/recipes.json stay there as a seed: they
 * are committed reference content, and the recipe book caches them for offline use.
 * The database holds the overlay — recipes Ben adds, edits to seeded ones, and
 * deletions. The client merges the two, database winning by id.
 *
 * ingredients and steps are stored as JSON strings because D1 is SQLite.
 *
 * Photos live in the `image` column so no migration is needed: a JSON array
 * of {src, caption} objects (the first is the main photo, used as the
 * thumbnail), or — for rows written before multiple photos existed — a single
 * URL. NULL means "no photos of its own", so a seeded recipe keeps the photos
 * from the file; "[]" means its photos were deliberately removed.
 *
 * course and protein (December 2026) say which heading a recipe sits under
 * and what its main ingredient is — see public/assets/recipe-kinds.js. The
 * Worker adds the two columns itself the first time it touches the table, so
 * no manual migration is needed. NULL means "not set": the page falls back to
 * the copy in recipes.json, then to the recipe's section.
 */

const COURSES = ["brunch", "small-plates", "handheld", "main", "side", "dip", "bread", "sweet", "drink"];
const PROTEINS = ["beef", "pork", "chicken", "fish", "veg", "none"];

let recipeColumnsReady = false;
async function ensureRecipeColumns(env) {
  if (recipeColumnsReady) return;
  const { results } = await env.DB.prepare(`PRAGMA table_info(recipes)`).all();
  const have = new Set((results || []).map((c) => c.name));
  for (const col of ["course", "protein"]) {
    if (!have.has(col)) {
      try { await env.DB.prepare(`ALTER TABLE recipes ADD COLUMN ${col} TEXT`).run(); } catch { /* added by another request */ }
    }
  }
  recipeColumnsReady = true;
}

const parsePhotos = (raw) => {
  if (raw == null || raw === "") return null;
  if (raw.trim().startsWith("[")) {
    try {
      const v = JSON.parse(raw);
      if (Array.isArray(v)) return v.filter((p) => p && typeof p.src === "string" && p.src);
    } catch {
      /* not JSON after all — treat it as a plain URL */
    }
  }
  return [{ src: raw }];
};

const serialisePhotos = (r) => {
  if (!Array.isArray(r.photos)) return r.image ?? null;
  const clean = r.photos
    .filter((p) => p && typeof p.src === "string" && p.src.trim())
    .slice(0, 24)
    .map((p) => (p.caption ? { src: p.src.trim(), caption: String(p.caption) } : { src: p.src.trim() }));
  return JSON.stringify(clean);
};

const parseJsonColumn = (raw, fallback) => {
  if (raw == null) return fallback;
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
};

const parseJsonObjectColumn = (raw, fallback) => {
  if (raw == null) return fallback;
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" && !Array.isArray(v) ? v : fallback;
  } catch {
    return fallback;
  }
};

export async function listRecipes(env) {
  if (!env.DB) return noDb();
  await ensureRecipeColumns(env);
  const { results } = await env.DB.prepare(
    `SELECT id, section, course, protein, title, category, serves, time, calories, description,
            ingredients, steps, notes, image, storage, updated_at
       FROM recipes
      WHERE deleted_at IS NULL
      ORDER BY updated_at DESC`
  ).all();

  return json(
    (results || []).map((r) => {
      const photos = parsePhotos(r.image);
      return {
        id: r.id,
        section: r.section,
        course: r.course ?? null,
        protein: r.protein ?? null,
        title: r.title,
        category: r.category,
        serves: r.serves,
        time: r.time,
        calories: r.calories,
        description: r.description,
        ingredients: parseJsonColumn(r.ingredients, []),
        steps: parseJsonColumn(r.steps, []),
        notes: r.notes,
        image: photos && photos.length ? photos[0].src : null,
        photos,
        storage: parseJsonObjectColumn(r.storage, null),
        updatedAt: r.updated_at,
      };
    })
  );
}

/* Ids of recipes deleted from the database. The client needs these so it can
 * drop a seeded recipe that Ben has since removed — otherwise the seed would
 * resurrect it on every load. */
export async function listDeletedRecipes(env) {
  if (!env.DB) return noDb();
  const { results } = await env.DB.prepare(
    `SELECT id FROM recipes WHERE deleted_at IS NOT NULL`
  ).all();
  return json((results || []).map((r) => r.id));
}

export async function saveRecipes(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }

  const rows = Array.isArray(body) ? body : [body];
  if (rows.length === 0) return json({ saved: 0, ids: [] });
  if (rows.length > 100) return json({ error: "Too many recipes in one request" }, 413);
  await ensureRecipeColumns(env);

  const stmt = env.DB.prepare(
    `INSERT INTO recipes
       (id, section, title, category, serves, time, calories, description,
        ingredients, steps, notes, image, storage, created_at, updated_at,
        course, protein)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       section     = excluded.section,
       course      = excluded.course,
       protein     = excluded.protein,
       title       = excluded.title,
       category    = excluded.category,
       serves      = excluded.serves,
       time        = excluded.time,
       calories    = excluded.calories,
       description = excluded.description,
       ingredients = excluded.ingredients,
       steps       = excluded.steps,
       notes       = excluded.notes,
       image       = excluded.image,
       storage     = excluded.storage,
       updated_at  = excluded.updated_at,
       deleted_at  = NULL`
  );

  const now = new Date().toISOString();
  const ids = [];
  const batch = [];

  for (const r of rows) {
    if (!r || !r.id || !r.title) {
      return json({ error: "Each recipe needs an id and a title" }, 400);
    }
    ids.push(r.id);
    batch.push(
      stmt.bind(
        r.id,
        r.section ?? "other",
        r.title,
        r.category ?? r.section ?? null,
        r.serves ?? null,
        r.time ?? null,
        r.calories ?? null,
        r.description ?? null,
        JSON.stringify(Array.isArray(r.ingredients) ? r.ingredients : []),
        JSON.stringify(Array.isArray(r.steps) ? r.steps : []),
        r.notes ?? null,
        serialisePhotos(r),
        r.storage && typeof r.storage === "object" ? JSON.stringify(r.storage) : null,
        r.createdAt || now,
        now,
        COURSES.includes(r.course) ? r.course : null,
        PROTEINS.includes(r.protein) ? r.protein : null
      )
    );
  }

  await env.DB.batch(batch);
  return json({ saved: ids.length, ids });
}

export async function deleteRecipe(request, env, id) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  if (!id) return json({ error: "Missing id" }, 400);

  const now = new Date().toISOString();

  /* A seeded recipe has no database row, so there is nothing to soft-delete.
   * Insert a tombstone instead, otherwise the seed puts it straight back. */
  await env.DB.prepare(
    `INSERT INTO recipes (id, section, title, created_at, updated_at, deleted_at)
     VALUES (?, 'deleted', '(deleted)', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET deleted_at = excluded.deleted_at, updated_at = excluded.updated_at`
  )
    .bind(id, now, now, now)
    .run();

  return json({ deleted: 1, id });
}

/* ---------- room storage tracker: rooms + readings ----------
 *
 * Rooms (e.g. "Pantry", "Garage store") are named places Ben takes readings
 * in. Readings are individual temperature/humidity measurements logged
 * against a room over time, used to build up a picture of how conditions
 * drift through the year in spaces that aren't climate-controlled.
 *
 * Both are signed in to read and to write. (They were public to read until
 * December 2026; /api/storage-rooms and /api/storage-readings now answer 410.)
 */

export async function listStorageRooms(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  const { results } = await env.DB.prepare(
    `SELECT id, name, notes, created_at
       FROM storage_rooms
      WHERE deleted_at IS NULL
      ORDER BY name`
  ).all();

  return json(
    (results || []).map((r) => ({
      id: r.id,
      name: r.name,
      notes: r.notes,
      createdAt: r.created_at,
    }))
  );
}

export async function createStorageRooms(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }

  const rows = Array.isArray(body) ? body : [body];
  if (rows.length === 0) return json({ saved: 0, ids: [] });
  if (rows.length > 100) return json({ error: "Too many rooms in one request" }, 413);

  const stmt = env.DB.prepare(
    `INSERT INTO storage_rooms (id, name, notes, created_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name       = excluded.name,
       notes      = excluded.notes,
       deleted_at = NULL`
  );

  const now = new Date().toISOString();
  const ids = [];
  const batch = [];

  for (const r of rows) {
    if (!r || !r.name) return json({ error: "Each room needs a name" }, 400);
    const id = r.id || `room-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    ids.push(id);
    batch.push(stmt.bind(id, r.name, r.notes ?? null, r.createdAt || now));
  }

  await env.DB.batch(batch);
  return json({ saved: ids.length, ids });
}

export async function deleteStorageRoom(request, env, id) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  if (!id) return json({ error: "Missing id" }, 400);

  const now = new Date().toISOString();

  // Soft-delete the room and quietly tidy up its readings the same way, so a
  // deleted room's history doesn't linger in /api/storage-readings.
  await env.DB.batch([
    env.DB.prepare(`UPDATE storage_rooms SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`).bind(now, id),
    env.DB.prepare(`UPDATE storage_readings SET deleted_at = ? WHERE room_id = ? AND deleted_at IS NULL`).bind(now, id),
  ]);

  return json({ deleted: 1, id });
}

export async function listStorageReadings(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  const { results } = await env.DB.prepare(
    `SELECT id, room_id, recorded_at, temp_c, humidity_pct, note, logged_at
       FROM storage_readings
      WHERE deleted_at IS NULL
      ORDER BY recorded_at ASC`
  ).all();

  return json(
    (results || []).map((r) => ({
      id: r.id,
      roomId: r.room_id,
      recordedAt: r.recorded_at,
      tempC: r.temp_c,
      humidityPct: r.humidity_pct,
      note: r.note,
      loggedAt: r.logged_at,
    }))
  );
}

export async function createStorageReadings(request, env) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Body must be JSON" }, 400);
  }

  const rows = Array.isArray(body) ? body : [body];
  if (rows.length === 0) return json({ saved: 0, ids: [] });
  if (rows.length > 500) return json({ error: "Too many readings in one request" }, 413);

  const stmt = env.DB.prepare(
    `INSERT INTO storage_readings
       (id, room_id, recorded_at, temp_c, humidity_pct, note, logged_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       room_id      = excluded.room_id,
       recorded_at  = excluded.recorded_at,
       temp_c       = excluded.temp_c,
       humidity_pct = excluded.humidity_pct,
       note         = excluded.note,
       deleted_at   = NULL`
  );

  const now = new Date().toISOString();
  const ids = [];
  const batch = [];

  for (const r of rows) {
    if (!r || !r.roomId || !r.recordedAt) {
      return json({ error: "Each reading needs roomId and recordedAt" }, 400);
    }
    if (r.tempC == null && r.humidityPct == null) {
      return json({ error: "Each reading needs a temperature, a humidity, or both" }, 400);
    }
    const id = r.id || `reading-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    ids.push(id);
    batch.push(
      stmt.bind(
        id,
        r.roomId,
        r.recordedAt,
        typeof r.tempC === "number" ? r.tempC : null,
        typeof r.humidityPct === "number" ? r.humidityPct : null,
        r.note ?? null,
        r.loggedAt || now
      )
    );
  }

  await env.DB.batch(batch);
  return json({ saved: ids.length, ids });
}

export async function deleteStorageReading(request, env, id) {
  if (!authed(request)) return json({ error: "Not authenticated" }, 401);
  if (!env.DB) return noDb();
  if (!id) return json({ error: "Missing id" }, 400);

  const res = await env.DB.prepare(
    `UPDATE storage_readings SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL`
  )
    .bind(new Date().toISOString(), id)
    .run();

  return json({ deleted: res.meta?.changes ?? 0, id });
}
