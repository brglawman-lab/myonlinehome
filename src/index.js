/* Worker entry point for myonlinehome.co.uk
 *
 * Only the paths listed in run_worker_first (wrangler.toml) reach this Worker;
 * everything else is served straight from /public. Of those:
 *
 * - Old addresses in MOVED are redirected.
 * - /admin/ pages are served only to a signed-in browser; everyone else is
 *   sent to /signin/.
 * - /api/ is public (reads, the contact form, sign-in, the voice shortcut).
 * - /admin/api/ needs the sign-in (src/auth.js), and writes must come from
 *   this site.
 * - Anything else is handed back to the asset binding, so 404 handling and
 *   directory index files behave normally.
 */

import {
  json,
  signedInRequests,
  listRecipes,
  listDeletedRecipes,
  saveRecipes,
  deleteRecipe,
  listStorageRooms,
  createStorageRooms,
  deleteStorageRoom,
  listStorageReadings,
  createStorageReadings,
  deleteStorageReading,
} from "./api.js";
import { createContactMessage, listContactMessages, deleteContactMessage } from "./contact.js";
import { getInspiration } from "./inspiration.js";
import { isSignedIn, sameOrigin, signIn, signOut, sessionStatus } from "./auth.js";
import { listShopping, saveShopping, addShopping, getVoiceKey, replaceVoiceKey, voiceShopping, transcribeShopping, getCategories } from "./shopping.js";
import { listGallery, galleryImage, uploadGalleryPhoto, removeGalleryPhoto, restoreGalleryPhoto } from "./gallery.js";
import { getBarStock, saveBarStock } from "./barstock.js";
import { getBins, findAddresses, saveAddress } from "./bins.js";
import { listCleaning, saveCleaning } from "./cleaning.js";
import { listTrips, getTrip, saveTrip } from "./trips.js";
import { listMoles, saveMoles, eraseMoles, uploadMolePhoto, getMolePhoto, deleteMolePhoto } from "./moles.js";
import { shareRecipe } from "./recipe-share.js";
import { pinewood } from "./pinewood.js";

/* The old /private/ pages moved to /admin/. The site map is /admin/sitemap/ (signed in only). */
const MOVED = {
  "/private": "/admin/",
  "/private/messages": "/admin/messages/",
  "/private/cookbook": "/admin/cookbook/",
  "/cookbook": "/admin/cookbook/",         // public for a few hours in December 2026; signed in only
  "/private/sitemap": "/admin/sitemap/",
  "/recipes/benicity": "/admin/benicity/", // moved behind the sign-in, October 2026
  "/dashboard": "/admin/",                 // moved behind the sign-in, November 2026; merged into /admin/, December 2026
  "/admin/dashboard": "/admin/",           // merged into the Dashboard at /admin/, December 2026
  "/admin/dashboard/index.html": "/admin/",
  "/recipes/jodie": "/admin/jodie/",       // moved behind the sign-in, November 2026
  "/recipes/inspiration": "/admin/inspiration/", // these three moved behind the sign-in, December 2026
  "/recipes/storage": "/admin/food-storage/",
  "/recipes/bar-stock": "/admin/bar-stock/",
  "/gallery/home": "/admin/home-gallery/", // moved behind the sign-in, December 2026
  "/wyfood": "/markets/",                  // WY Farmer's Markets became UK Food Markets, November 2026
  "/wyfood/index.html": "/markets/",
  "/food": "/admin/",                      // the old food dashboard; the page there was a redirect until December 2026
  "/food/index.html": "/admin/",
  "/photos": "/gallery/",                  // the old photography hub, December 2026: Photos goes straight to the gallery
  "/photos/index.html": "/gallery/",
};

/* Paths that used to answer and no longer do. */
const RETIRED = {
  // The old Cloudflare Access write API. It trusted an unverified header.
  "/private/api": "This address has been retired. Writes go through /admin/api/ after signing in.",
  // Room storage readings became signed-in only, December 2026.
  "/api/storage-rooms": "This address has been retired. Storage rooms are at /admin/api/storage-rooms after signing in.",
  "/api/storage-readings": "This address has been retired. Storage readings are at /admin/api/storage-readings after signing in.",
};

/* The rest of the path after `prefix`, URL-decoded. A malformed escape (such
 * as %E0) gives null, so the caller can answer 404 rather than throw. */
function tail(path, prefix) {
  try { return decodeURIComponent(path.slice(prefix.length)); } catch { return null; }
}

const notAllowed = (method) => json({ error: `${method} not allowed here` }, 405);
const notFound = (path) => json({ error: "No such endpoint", path }, 404);

const signInRedirect = (url) =>
  Response.redirect(new URL("/signin/?next=" + encodeURIComponent(url.pathname + url.search), url).toString(), 302);

/* Sent on everything the Worker answers. public/_headers sends the same set on
 * static files — keep the two in step. */
const SECURITY_HEADERS = {
  "x-content-type-options": "nosniff",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-frame-options": "SAMEORIGIN",
  "content-security-policy": "frame-ancestors 'self'; base-uri 'self'; object-src 'none'; form-action 'self'",
  "permissions-policy": "camera=(), payment=(), usb=(), interest-cohort=(), geolocation=(self), microphone=(self)",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
};

const MOLES_CSP = [
  SECURITY_HEADERS["content-security-policy"],
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src https://fonts.gstatic.com",
  "img-src 'self' blob: data:",
  "connect-src 'self' blob:",
  "worker-src 'self'",
].join("; ");

function withSecurityHeaders(res) {
  const out = new Response(res.body, res); // copies, so redirect/asset responses become editable
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) if (!out.headers.has(k)) out.headers.set(k, v);
  return out;
}

export default {
  async fetch(request, env, ctx) {
    return withSecurityHeaders(await route(request, env, ctx));
  },
};

async function route(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method.toUpperCase();

  if (MOVED[path]) return Response.redirect(new URL(MOVED[path], url).toString(), 301);

  // ---- the owner's area: pages ----
  if ((path === "/admin" || path.startsWith("/admin/")) && !path.startsWith("/admin/api/")) {
    if (!(await isSignedIn(request, env))) return signInRedirect(url);
    // Seasonal and Foraging are tabs of the recipe book page, which reads the address to pick one.
    const asset = path === "/admin/seasonal" || path === "/admin/foraging" ? new Request(new URL("/recipes/", url), request) : request;
    const res = await env.ASSETS.fetch(asset);
    const out = new Response(res.body, res);
    out.headers.set("cache-control", "private, no-store");
    out.headers.set("x-robots-tag", "noindex");
    // Mole Check is the one page that may open the camera (for lining a new
    // photo up with the last one). It loads nothing from anywhere else but the
    // fonts, so photos can't be sent off the site.
    if (path === "/admin/moles" || path.startsWith("/admin/moles/")) {
      out.headers.set("permissions-policy", SECURITY_HEADERS["permissions-policy"].replace("camera=()", "camera=(self)"));
      out.headers.set("content-security-policy", MOLES_CSP);
      out.headers.set("referrer-policy", "no-referrer");
    }
    return out;
  }

  for (const [prefix, message] of Object.entries(RETIRED)) {
    if (path === prefix || path.startsWith(prefix + "/")) return json({ error: message }, 410);
  }

  // ---- shareable recipe links: preview page for crawlers, redirect for people ----
  if (path.startsWith("/recipes/r/")) {
    return shareRecipe(request, env, tail(path, "/recipes/r/") || "");
  }

  if (!path.startsWith("/api/") && !path.startsWith("/admin/api/")) {
    return env.ASSETS.fetch(request);
  }

  // ---- the owner's area: data ----
  if (path.startsWith("/admin/api/")) {
    if (!(await isSignedIn(request, env))) return json({ error: "Not signed in", signIn: "/signin/" }, 401);
    if (method !== "GET" && !sameOrigin(request)) return json({ error: "Cross-site request refused" }, 403);
    signedInRequests.add(request);
  }

  try {
    return await api(request, env, ctx, path, method);
  } catch (err) {
    console.error("API error", path, err);
    // The detail goes to the Worker's log, not to whoever made the request.
    return json({ error: "Something went wrong on the server." }, 500);
  }
}

async function api(request, env, ctx, path, method) {
  // ---- sign-in ----
  if (path === "/api/signin") {
    if (method === "POST") return signIn(request, env);
    return notAllowed(method);
  }
  if (path === "/api/signout") {
    if (method === "POST") return signOut(request);
    return notAllowed(method);
  }
  if (path === "/api/session") {
    if (method === "GET") return sessionStatus(request, env);
    return notAllowed(method);
  }

  // ---- gallery: public read, signed-in write ----
  if (path === "/api/gallery") {
    if (method === "GET") return listGallery(env);
    return json({ error: "Read-only. Write to /admin/api/gallery." }, 405);
  }
  if (path.startsWith("/api/gallery/image/")) {
    const id = tail(path, "/api/gallery/image/");
    if (id === null) return new Response("Not found", { status: 404 });
    if (method === "GET") return galleryImage(env, id);
    return notAllowed(method);
  }
  if (path === "/admin/api/gallery") {
    if (method === "POST") return uploadGalleryPhoto(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/gallery/")) {
    const rest = path.slice("/admin/api/gallery/".length);
    if (rest.endsWith("/restore")) {
      const id = tail(rest.slice(0, -"/restore".length), "");
      if (id === null) return notFound(path);
      if (method === "POST") return restoreGalleryPhoto(request, env, id);
      return notAllowed(method);
    }
    const id = tail(rest, "");
    if (id === null) return notFound(path);
    if (method === "DELETE") return removeGalleryPhoto(request, env, id);
    return notAllowed(method);
  }

  // ---- shopping list: signed in, plus a key-only endpoint for voice shortcuts ----
  if (path === "/api/shopping/voice") {
    if (method === "POST" || method === "GET") return voiceShopping(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/shopping") {
    if (method === "GET") return listShopping(request, env);
    if (method === "POST") return saveShopping(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/shopping/add") {
    if (method === "POST") return addShopping(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/shopping/transcribe") {
    if (method === "POST") return transcribeShopping(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/shopping/categories") {
    if (method === "GET") return getCategories(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/shopping/key") {
    if (method === "GET") return getVoiceKey(request, env);
    if (method === "POST") return replaceVoiceKey(request, env);
    return notAllowed(method);
  }

  // ---- bin day (signed in) ----
  if (path === "/admin/api/bins") {
    if (method === "GET") return getBins(request, env, ctx);
    return notAllowed(method);
  }
  if (path === "/admin/api/bins/addresses") {
    if (method === "GET") return findAddresses(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/bins/address") {
    if (method === "POST") return saveAddress(request, env);
    return notAllowed(method);
  }

  // ---- cleaning list (signed in) ----
  if (path === "/admin/api/cleaning") {
    if (method === "GET") return listCleaning(request, env);
    if (method === "POST") return saveCleaning(request, env);
    return notAllowed(method);
  }

  // ---- trip planning (signed in) ----
  if (path === "/admin/api/trips") {
    if (method === "GET") return listTrips(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/trips/")) {
    const trip = tail(path, "/admin/api/trips/") || ""; // malformed: rejected by the handler
    if (method === "GET") return getTrip(request, env, trip);
    if (method === "POST") return saveTrip(request, env, trip);
    return notAllowed(method);
  }

  // ---- Mole Check (signed in) ----
  if (path === "/admin/api/moles") {
    if (method === "GET") return listMoles(request, env);
    if (method === "POST") return saveMoles(request, env);
    if (method === "DELETE") return eraseMoles(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/moles/photos") {
    if (method === "POST") return uploadMolePhoto(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/moles/photos/")) {
    const id = tail(path, "/admin/api/moles/photos/");
    if (id === null) return notFound(path);
    if (method === "GET") return getMolePhoto(request, env, id);
    if (method === "DELETE") return deleteMolePhoto(request, env, id);
    return notAllowed(method);
  }

  // ---- bar stock: public read (the guest cocktail menu), signed-in write ----
  if (path === "/api/bar-stock") {
    if (method === "GET") return getBarStock(env);
    return json({ error: "Read-only. Write to /admin/api/bar-stock." }, 405);
  }
  if (path === "/admin/api/bar-stock") {
    if (method === "GET") return getBarStock(env);
    if (method === "POST") return saveBarStock(request, env);
    return notAllowed(method);
  }

  // ---- recipes: public read, signed-in write ----
  if (path === "/api/recipes") {
    if (method === "GET") return listRecipes(env);
    return json({ error: "Read-only. Write to /admin/api/recipes." }, 405);
  }
  if (path === "/api/recipes/deleted") {
    if (method === "GET") return listDeletedRecipes(env);
    return notAllowed(method);
  }
  if (path === "/admin/api/recipes") {
    if (method === "POST") return saveRecipes(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/recipes/")) {
    const id = tail(path, "/admin/api/recipes/");
    if (id === null) return notFound(path);
    if (method === "DELETE") return deleteRecipe(request, env, id);
    return notAllowed(method);
  }

  // ---- room storage tracker (signed in) ----
  if (path === "/admin/api/storage-rooms") {
    if (method === "GET") return listStorageRooms(request, env);
    if (method === "POST") return createStorageRooms(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/storage-rooms/")) {
    const id = tail(path, "/admin/api/storage-rooms/");
    if (id === null) return notFound(path);
    if (method === "DELETE") return deleteStorageRoom(request, env, id);
    return notAllowed(method);
  }
  if (path === "/admin/api/storage-readings") {
    if (method === "GET") return listStorageReadings(request, env);
    if (method === "POST") return createStorageReadings(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/storage-readings/")) {
    const id = tail(path, "/admin/api/storage-readings/");
    if (id === null) return notFound(path);
    if (method === "DELETE") return deleteStorageReading(request, env, id);
    return notAllowed(method);
  }

  // ---- inspiration (public, cached) ----
  if (path === "/api/inspiration") {
    if (method === "GET") return getInspiration(request, ctx);
    return notAllowed(method);
  }

  // ---- the game at /pinewood/: online backup of saved games ----
  if (path.startsWith("/api/pinewood/")) {
    if (method === "POST") return pinewood(request, env, path.slice("/api/pinewood/".length));
    return notAllowed(method);
  }

  // ---- contact form: public send, signed-in read ----
  if (path === "/api/contact") {
    if (method === "POST") return createContactMessage(request, env);
    return notAllowed(method);
  }
  if (path === "/admin/api/contact") {
    if (method === "GET") return listContactMessages(request, env);
    return notAllowed(method);
  }
  if (path.startsWith("/admin/api/contact/")) {
    const id = tail(path, "/admin/api/contact/");
    if (id === null) return notFound(path);
    if (method === "DELETE") return deleteContactMessage(request, env, id);
    return notAllowed(method);
  }

  return notFound(path);
}
