/* Worker entry point for myonlinehome.co.uk
 *
 * Static files in /public are matched first by the assets binding. Anything
 * that isn't a file — the API paths below — lands here. Anything this router
 * doesn't recognise is handed back to the asset binding so 404 handling and
 * directory index files behave normally.
 *
 * The one exception is /admin/: wrangler.toml sends it here first
 * (run_worker_first), so its pages are only served to a signed-in browser and
 * everyone else is sent to /signin/. /admin/api/ mirrors every /private/api/
 * write, checked against that sign-in instead of Cloudflare Access.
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
import { shareRecipe } from "./recipe-share.js";

/* The old /private/ pages moved to /admin/. The site map is /admin/sitemap/ (signed in only). */
const MOVED = {
  "/private": "/admin/",
  "/private/messages": "/admin/messages/",
  "/private/cookbook": "/admin/cookbook/",
  "/private/sitemap": "/admin/sitemap/",
  "/recipes/benicity": "/admin/benicity/", // moved behind the sign-in, October 2026
  "/dashboard": "/admin/",                 // moved behind the sign-in, November 2026; merged into /admin/, December 2026
  "/admin/dashboard": "/admin/",           // merged into the Dashboard at /admin/, December 2026
  "/admin/dashboard/index.html": "/admin/",
  "/recipes/jodie": "/admin/jodie/",       // moved behind the sign-in, November 2026
  "/wyfood": "/markets/",                  // WY Farmer's Markets became UK Food Markets, November 2026
  "/wyfood/index.html": "/markets/",
};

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
  {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, "") || "/";
    const method = request.method.toUpperCase();

    if (MOVED[path]) return Response.redirect(new URL(MOVED[path], url).toString(), 301);

    // ---- the owner's area: pages ----
    if ((path === "/admin" || path.startsWith("/admin/")) && !path.startsWith("/admin/api/")) {
      if (!(await isSignedIn(request, env))) return signInRedirect(url);
      const res = await env.ASSETS.fetch(request);
      const out = new Response(res.body, res);
      out.headers.set("cache-control", "private, no-store");
      out.headers.set("x-robots-tag", "noindex");
      return out;
    }

    // The old Cloudflare Access write API. Retired: nothing uses it, and it
    // trusted an unverified header. /admin/api/ replaces it.
    if (path === "/private/api" || path.startsWith("/private/api/")) {
      return json({ error: "This address has been retired. Writes go through /admin/api/ after signing in." }, 410);
    }

    // ---- shareable recipe links: preview page for crawlers, redirect for people ----
    if (path.startsWith("/recipes/r/")) {
      let id = "";
      try { id = decodeURIComponent(path.slice("/recipes/r/".length)); } catch { /* malformed: treated as unknown */ }
      return shareRecipe(request, env, id);
    }

    if (!path.startsWith("/api/") && !path.startsWith("/admin/api/")) {
      return env.ASSETS.fetch(request);
    }

    // ---- the owner's area: writes ----
    // /admin/api/X is /private/api/X with the site's sign-in in place of Access.
    let apiPath = path;
    if (path.startsWith("/admin/api/")) {
      if (!(await isSignedIn(request, env))) return json({ error: "Not signed in", signIn: "/signin/" }, 401);
      if (method !== "GET" && !sameOrigin(request)) return json({ error: "Cross-site request refused" }, 403);
      signedInRequests.add(request);
      apiPath = "/private/api/" + path.slice("/admin/api/".length);
    }

    try {
      // ---- sign-in ----
      if (path === "/api/signin") {
        if (method === "POST") return signIn(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/api/signout") {
        if (method === "POST") return signOut(request);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/api/session") {
        if (method === "GET") return sessionStatus(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- gallery ----
      if (path === "/api/gallery") {
        if (method === "GET") return listGallery(env);
        return json({ error: "Read-only. Write to /admin/api/gallery." }, 405);
      }
      if (path.startsWith("/api/gallery/image/")) {
        const id = decodeURIComponent(path.slice("/api/gallery/image/".length));
        if (method === "GET") return galleryImage(env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/gallery") {
        if (method === "POST") return uploadGalleryPhoto(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path.startsWith("/admin/api/gallery/")) {
        const rest = path.slice("/admin/api/gallery/".length);
        if (rest.endsWith("/restore")) {
          const id = decodeURIComponent(rest.slice(0, -"/restore".length));
          if (method === "POST") return restoreGalleryPhoto(request, env, id);
          return json({ error: `${method} not allowed here` }, 405);
        }
        const id = decodeURIComponent(rest);
        if (method === "DELETE") return removeGalleryPhoto(request, env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- shopping list: signed in, plus a key-only endpoint for voice shortcuts ----
      if (path === "/api/shopping/voice") {
        if (method === "POST" || method === "GET") return voiceShopping(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/shopping") {
        if (method === "GET") return listShopping(request, env);
        if (method === "POST") return saveShopping(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/shopping/add") {
        if (method === "POST") return addShopping(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/shopping/transcribe") {
        if (method === "POST") return transcribeShopping(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/shopping/categories") {
        if (method === "GET") return getCategories(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/shopping/key") {
        if (method === "GET") return getVoiceKey(request, env);
        if (method === "POST") return replaceVoiceKey(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- bin day (dashboard, signed in only) ----
      if (path === "/admin/api/bins") {
        if (method === "GET") return getBins(env, ctx);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/bins/addresses") {
        if (method === "GET") return findAddresses(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/admin/api/bins/address") {
        if (method === "POST") return saveAddress(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- cleaning list (signed in only) ----
      if (path === "/admin/api/cleaning") {
        if (method === "GET") return listCleaning(request, env);
        if (method === "POST") return saveCleaning(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- trip planning (signed in only) ----
      if (path === "/admin/api/trips") {
        if (method === "GET") return listTrips(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path.startsWith("/admin/api/trips/")) {
        let trip = "";
        try { trip = decodeURIComponent(path.slice("/admin/api/trips/".length)); } catch { /* malformed: rejected below */ }
        if (method === "GET") return getTrip(request, env, trip);
        if (method === "POST") return saveTrip(request, env, trip);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- bar stock: public read (the guest cocktail menu), signed-in write ----
      if (path === "/api/bar-stock") {
        if (method === "GET") return getBarStock(env);
        return json({ error: "Read-only. Write to /admin/api/bar-stock." }, 405);
      }
      if (path === "/admin/api/bar-stock") {
        if (method === "GET") return getBarStock(env);
        if (method === "POST") return saveBarStock(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }

      // ---- public reads ----
      if (path === "/api/recipes") {
        if (method === "GET") return listRecipes(env);
        return json({ error: "Read-only. Write to /admin/api/recipes." }, 405);
      }
      if (path === "/api/recipes/deleted") {
        if (method === "GET") return listDeletedRecipes(env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/api/storage-rooms") {
        if (method === "GET") return listStorageRooms(env);
        return json({ error: "Read-only. Write to /admin/api/storage-rooms." }, 405);
      }
      if (path === "/api/inspiration") {
        if (method === "GET") return getInspiration(request, ctx);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/api/contact") {
        if (method === "POST") return createContactMessage(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (path === "/api/storage-readings") {
        if (method === "GET") return listStorageReadings(env);
        return json({ error: "Read-only. Write to /admin/api/storage-readings." }, 405);
      }

      // ---- writes, behind Cloudflare Access (/private/api/) or the sign-in (/admin/api/) ----
      if (apiPath === "/private/api/recipes") {
        if (method === "POST") return saveRecipes(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath.startsWith("/private/api/recipes/")) {
        const id = decodeURIComponent(apiPath.slice("/private/api/recipes/".length));
        if (method === "DELETE") return deleteRecipe(request, env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath === "/private/api/storage-rooms") {
        if (method === "POST") return createStorageRooms(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath.startsWith("/private/api/storage-rooms/")) {
        const id = decodeURIComponent(apiPath.slice("/private/api/storage-rooms/".length));
        if (method === "DELETE") return deleteStorageRoom(request, env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath === "/private/api/storage-readings") {
        if (method === "POST") return createStorageReadings(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath.startsWith("/private/api/storage-readings/")) {
        const id = decodeURIComponent(apiPath.slice("/private/api/storage-readings/".length));
        if (method === "DELETE") return deleteStorageReading(request, env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }

      if (apiPath === "/private/api/contact") {
        if (method === "GET") return listContactMessages(request, env);
        return json({ error: `${method} not allowed here` }, 405);
      }
      if (apiPath.startsWith("/private/api/contact/")) {
        const id = decodeURIComponent(apiPath.slice("/private/api/contact/".length));
        if (method === "DELETE") return deleteContactMessage(request, env, id);
        return json({ error: `${method} not allowed here` }, 405);
      }

      return json({ error: "No such endpoint", path }, 404);
    } catch (err) {
      console.error("API error", path, err);
      // The detail goes to the Worker's log, not to whoever made the request.
      return json({ error: "Something went wrong on the server." }, 500);
    }
  }
}
