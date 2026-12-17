"use strict";

(function exposePlaybackReturn(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DroidDeskPlaybackReturn = api;
})(typeof globalThis === "undefined" ? this : globalThis, function createPlaybackReturnApi() {
  const catalogIds = new Set(["verde", "rojo", "azul"]);
  const contentTypes = new Set(["all", "pelicula", "series"]);
  const categoryTypes = ["all", "pelicula", "series"];

  function normalizeSnapshot(value, catalogId, mediaIds = null) {
    if (!value || typeof value !== "object" || value.catalogId !== catalogId || !catalogIds.has(catalogId)) return null;
    const mediaId = String(value.mediaId ?? "");
    if (!mediaId || mediaId.length > 200 || (mediaIds && !mediaIds.has(mediaId))) return null;
    const query = typeof value.query === "string" ? value.query.slice(0, 300) : "";
    const type = contentTypes.has(value.type) ? value.type : "all";
    const category = typeof value.category === "string" ? value.category.slice(0, 160) : "all";
    const genre = typeof value.genre === "string" ? value.genre.slice(0, 160) : "all";
    const scrollY = Number.isFinite(Number(value.scrollY)) ? Math.max(0, Math.min(1000000, Number(value.scrollY))) : 0;
    const categoryByType = {};
    for (const key of categoryTypes) {
      const candidate = value.categoryByType?.[key];
      categoryByType[key] = typeof candidate === "string" ? candidate.slice(0, 160) : "all";
    }
    return { catalogId, mediaId, query, type, category, genre, categoryByType, scrollY };
  }

  function createPlaybackReturn(catalogId, storage) {
    if (!catalogIds.has(catalogId)) throw new TypeError("invalid_catalog_id");
    const key = `droiddesk:playback-return:v1:${catalogId}`;

    function clear() {
      try { storage?.removeItem(key); } catch { /* storage may be unavailable */ }
    }

    function capture(value) {
      const snapshot = normalizeSnapshot({ ...value, catalogId }, catalogId);
      if (!snapshot) return false;
      try {
        if (!storage) return false;
        storage.setItem(key, JSON.stringify(snapshot));
        return true;
      } catch {
        return false;
      }
    }

    function consume(media) {
      let raw = null;
      try {
        if (!storage) return null;
        raw = storage.getItem(key);
        storage.removeItem(key);
      } catch {
        return null;
      }
      if (!raw) return null;
      try {
        const mediaIds = new Set((Array.isArray(media) ? media : []).map(item => String(item?.id ?? "")));
        return normalizeSnapshot(JSON.parse(raw), catalogId, mediaIds);
      } catch {
        return null;
      }
    }

    return Object.freeze({ capture, consume, clear });
  }

  return Object.freeze({ createPlaybackReturn });
});
