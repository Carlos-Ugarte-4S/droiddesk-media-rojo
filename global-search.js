"use strict";

(function exposeGlobalSearch(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DroidDeskGlobalSearch = api;
})(typeof globalThis === "undefined" ? this : globalThis, function createGlobalSearch() {
  const catalogs = Object.freeze({
    verde: Object.freeze({ id: "verde", label: "Verde", baseUrl: "https://carlos-ugarte-4s.github.io/droiddesk-media-catalog/" }),
    rojo: Object.freeze({ id: "rojo", label: "Rojo", baseUrl: "https://carlos-ugarte-4s.github.io/droiddesk-media-rojo/" }),
    azul: Object.freeze({ id: "azul", label: "Azul", baseUrl: "https://carlos-ugarte-4s.github.io/droiddesk-media-azul/" })
  });
  const catalogIds = Object.freeze(Object.keys(catalogs));
  const MEDIA_ID_MAX_LENGTH = 200;
  const STATE_QUERY_MAX_LENGTH = 300;

  function isCatalogId(id) {
    return Object.hasOwn(catalogs, id);
  }

  function getCatalog(id) {
    return isCatalogId(id) ? catalogs[id] : null;
  }

  function normalizeState(value) {
    if (!value || typeof value !== "object") return null;
    const query = typeof value.query === "string" ? value.query.slice(0, STATE_QUERY_MAX_LENGTH) : "";
    const type = ["all", "pelicula", "series"].includes(value.type) ? value.type : "all";
    const category = typeof value.category === "string" ? value.category.slice(0, 160) : "all";
    const genre = typeof value.genre === "string" ? value.genre.slice(0, 160) : "all";
    const scrollY = Number.isFinite(Number(value.scrollY)) ? Math.max(0, Math.min(1000000, Number(value.scrollY))) : 0;
    return { query, type, category, genre, scrollY };
  }

  function makeContextUrl(catalogId, value) {
    const catalog = getCatalog(catalogId);
    const state = normalizeState(value);
    if (!catalog || !state) return null;
    const url = new URL(catalog.baseUrl);
    url.searchParams.set("globalState", JSON.stringify(state));
    return url.href;
  }

  function validateReturnUrl(value) {
    if (typeof value !== "string" || value.length > 4096) return null;
    try {
      const url = new URL(value);
      const catalogId = catalogIds.find((id) => {
        const base = new URL(catalogs[id].baseUrl);
        return url.origin === base.origin && url.pathname === base.pathname;
      });
      if (!catalogId || url.hash || [...url.searchParams.keys()].some((key) => key !== "globalState")) return null;
      const rawState = url.searchParams.get("globalState");
      if (!rawState || rawState.length > 2048) return null;
      const state = normalizeState(JSON.parse(rawState));
      if (!state) return null;
      return makeContextUrl(catalogId, state);
    } catch {
      return null;
    }
  }

  function makeMediaUrl(catalogId, mediaId, returnCatalogId, returnState) {
    const target = getCatalog(catalogId);
    const safeId = String(mediaId ?? "");
    const returnTo = makeContextUrl(returnCatalogId, returnState);
    if (!target || !safeId || safeId.length > MEDIA_ID_MAX_LENGTH || !returnTo) return null;
    const url = new URL(target.baseUrl);
    url.searchParams.set("media", safeId);
    url.searchParams.set("returnTo", returnTo);
    return url.href;
  }

  function readNavigation(value) {
    try {
      const url = new URL(value, typeof location === "undefined" ? "https://invalid.local/" : location.href);
      const rawId = url.searchParams.get("media");
      const mediaId = rawId && rawId.length <= MEDIA_ID_MAX_LENGTH ? rawId : null;
      let state = null;
      const rawState = url.searchParams.get("globalState");
      if (rawState && rawState.length <= 2048) {
        try { state = normalizeState(JSON.parse(rawState)); } catch { state = null; }
      }
      return {
        mediaId,
        returnTo: validateReturnUrl(url.searchParams.get("returnTo")),
        state,
      };
    } catch {
      return { mediaId: null, returnTo: null, state: null };
    }
  }

  function uniqueMedia(media) {
    const seen = new Set();
    return (Array.isArray(media) ? media : []).filter((item) => {
      if (!item || typeof item !== "object" || (typeof item.id !== "string" && typeof item.id !== "number") || typeof item.title !== "string") return false;
      const id = String(item.id);
      if (!id || seen.has(id)) return false;
      seen.add(id);
      return true;
    });
  }

  function collectResults(entries, filterMedia) {
    const results = [];
    const seen = new Set();
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!entry || !isCatalogId(entry.catalogId)) continue;
      const input = uniqueMedia(entry.media);
      const filtered = typeof filterMedia === "function" ? filterMedia(input, entry) : input;
      for (const item of Array.isArray(filtered) ? filtered : []) {
        if (!item || item.id == null) continue;
        const key = `${entry.catalogId}:${String(item.id)}`;
        if (seen.has(key)) continue;
        seen.add(key);
        results.push({ key, catalogId: entry.catalogId, baseUrl: catalogs[entry.catalogId].baseUrl, item });
      }
    }
    return results;
  }

  function createCatalogLoader({ fetchImpl, now = () => Date.now(), cacheTtlMs = 300000, timeoutMs = 8000 } = {}) {
    const request = fetchImpl || (typeof fetch === "function" ? fetch.bind(globalThis) : null);
    const cache = new Map();
    const inFlight = new Map();

    function getCached(catalogId) {
      return cache.get(catalogId)?.entry || null;
    }

    async function loadOne(catalogId) {
      const catalog = getCatalog(catalogId);
      if (!catalog || typeof request !== "function") return null;
      const existing = cache.get(catalogId);
      if (existing && now() - existing.loadedAt < cacheTtlMs) return existing.entry;
      if (inFlight.has(catalogId)) return inFlight.get(catalogId);

      const promise = (async () => {
        const controller = typeof AbortController === "function" ? new AbortController() : null;
        let timer = null;
        try {
          const requestPromise = request(new URL("catalog.json", catalog.baseUrl).href, {
            cache: "no-store",
            ...(controller ? { signal: controller.signal } : {})
          });
          const timeoutPromise = new Promise((_, reject) => {
            timer = setTimeout(() => {
              if (controller) controller.abort();
              reject(new Error("catalog_timeout"));
            }, timeoutMs);
          });
          const response = await Promise.race([requestPromise, timeoutPromise]);
          if (!response || !response.ok) throw new Error("catalog_unavailable");
          const value = await response.json();
          if (!value || value.schemaVersion !== 1 || !Array.isArray(value.media)) throw new Error("catalog_invalid");
          const entry = { catalogId, baseUrl: catalog.baseUrl, media: uniqueMedia(value.media) };
          cache.set(catalogId, { entry, loadedAt: now() });
          return entry;
        } catch {
          if (!existing?.entry) cache.set(catalogId, { entry: null, loadedAt: now() });
          return existing?.entry || null;
        } finally {
          if (timer !== null) clearTimeout(timer);
          inFlight.delete(catalogId);
        }
      })();
      inFlight.set(catalogId, promise);
      return promise;
    }

    async function loadOthers(currentCatalogId) {
      const otherIds = catalogIds.filter((id) => id !== currentCatalogId);
      const loaded = await Promise.all(otherIds.map(loadOne));
      const entries = loaded.filter(Boolean);
      return { catalogs: entries, failedCatalogIds: otherIds.filter((id, index) => !loaded[index]) };
    }

    return Object.freeze({ loadOthers, getCached });
  }

  return Object.freeze({ catalogs, catalogIds, getCatalog, makeContextUrl, validateReturnUrl, makeMediaUrl, readNavigation, collectResults, createCatalogLoader });
});
