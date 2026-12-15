"use strict";

(function exposeCategoryFilters(root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.DroidDeskCategoryFilters = api;
})(typeof globalThis === "undefined" ? this : globalThis, function createCategoryFilters() {
  function getCategoriesForType(media, type) {
    const matchingMedia = (Array.isArray(media) ? media : []).filter(item => {
      if (!item || typeof item !== "object") return false;
      if (type === "pelicula") return item.type === "pelicula";
      if (type === "series") return item.type !== "pelicula";
      return true;
    });

    return [...new Set(matchingMedia.flatMap(item =>
      Array.isArray(item.categories) ? item.categories.filter(value => typeof value === "string") : []
    ))].sort((a, b) => a.localeCompare(b, "es"));
  }

  function filterMedia(media, { type = "all", category = "all", query = "" } = {}) {
    const normalizedQuery = String(query).trim().toLocaleLowerCase("es");
    return (Array.isArray(media) ? media : []).filter(item => {
      if (!item || typeof item !== "object") return false;
      const isMovie = item.type === "pelicula";
      const typeMatches = type === "all" || (type === "pelicula" ? isMovie : type === "series" ? !isMovie : false);
      const categories = Array.isArray(item.categories) ? item.categories : [];
      const categoryMatches = category === "all" || categories.includes(category);
      const searchText = `${item.title || ""} ${item.description || ""} ${(Array.isArray(item.genres) ? item.genres : []).join(" ")}`
        .toLocaleLowerCase("es");
      return typeMatches && categoryMatches && (!normalizedQuery || searchText.includes(normalizedQuery));
    });
  }

  return { getCategoriesForType, filterMedia };
});
