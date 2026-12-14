/*
 * PHASE-062 (W-220 — T-12, D-11; TB-02/DF-13): THE PWA SERVICE WORKER —
 * the installable shell's own worker. THE SHELL LAW (the phase doc's
 * own boundary): the PWA is the SHELL, never a second offline engine —
 *
 * 1. THE OFFLINE LANDING (the precache): /offline.html installs at
 *    'install' (one asset, never an app-wide precache — the deep
 *    offline story STAYS the sync clients, and the shell never
 *    pretends otherwise by serving stale business data).
 * 2. THE NAVIGATION FALLBACK: a document navigation that fails (the
 *    network-first attempt) answers the offline landing — the honest
 *    "you are offline" page, never a cached stale document.
 * 3. EVERYTHING ELSE PASSES THROUGH untouched (API calls, assets,
 *    data) — no runtime caching of business data (the server stays
 *    the enforcer; stale documents are a correctness hazard, not a
 *    feature).
 */
const OFFLINE_URL = "/offline.html";
const SHELL_CACHE = "erp-shell-v1";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(SHELL_CACHE)
      .then((cache) => cache.addAll([OFFLINE_URL]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== SHELL_CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  // Only top-level document navigations ride the offline fallback.
  if (request.mode !== "navigate") {
    return; // Pass through untouched (no business-data caching — ever).
  }
  event.respondWith(
    fetch(request).catch(() =>
      caches.match(OFFLINE_URL).then((cached) => {
        if (cached !== undefined) {
          return cached;
        }
        return new Response(
          "<!doctype html><html lang=\"ar\" dir=\"rtl\"><meta charset=\"utf-8\"><title>غير متصل — Offline</title><p>أنت غير متصل. — You are offline.</p>",
          { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } },
        );
      }),
    ),
  );
});
