"use strict";

const CURRENT_CATALOG_ID = "rojo";
const globalCatalogLoader = window.DroidDeskGlobalSearch.createCatalogLoader();

const state = {
  catalog: [], featured: null, type: "all", category: "all", query: "",
  categoryByType: { all: "all", pelicula: "all", series: "all" },
  externalCatalogs: [], externalLoadPromise: null, externalLoadFailed: false, returnTo: null, activeDetailId: null
};
const playbackReturn = window.DroidDeskPlaybackReturn.createPlaybackReturn(CURRENT_CATALOG_ID, window.sessionStorage);
const $ = (selector, root = document) => root.querySelector(selector);
const elements = {
  grid: $("#catalog-grid"),
  count: $("#result-count"),
  search: $("#search"),
  filters: $("#category-filters"),
  empty: $("#empty-state"),
  emptyTitle: $("#empty-state h3"),
  emptyDescription: $("#empty-state p"),
  dialog: $("#detail-dialog"),
  detail: $("#detail-content"),
  error: $("#load-error"),
  heroTitle: $("#hero-title"),
  heroDescription: $("#hero-description"),
  heroType: $("#hero-type"),
  heroRating: $("#hero-rating"),
  heroYear: $("#hero-year"),
  heroImage: $(".hero-image"),
  heroDetails: $("#hero-details"),
  heroSource: $("#hero-source")
};

const typeLabels = {
  pelicula: "Película",
  serie: "Serie",
  anime: "Anime",
  serie_animada: "Serie animada"
};
const typeClasses = {
  pelicula: "movie",
  serie: "series",
  anime: "anime",
  serie_animada: "animation"
};

function text(tag, className, value) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.textContent = String(value ?? "");
  return node;
}

function localAssetPath(path, catalogId = CURRENT_CATALOG_ID) {
  if (typeof path !== "string" || !/^images\/[A-Za-z0-9._/-]+$/i.test(path) || path.includes("\\") || path.split("/").includes("..")) return null;
  const catalog = window.DroidDeskGlobalSearch.getCatalog(catalogId);
  if (!catalog) return null;
  const base = catalogId === CURRENT_CATALOG_ID ? new URL(".", window.location.href) : new URL(catalog.baseUrl);
  const url = new URL(path, base);
  if (url.origin !== base.origin || !url.pathname.startsWith(base.pathname)) return null;
  if (!/\.(?:svg|png|jpe?g|webp)$/i.test(url.pathname)) return null;
  return url.href;
}

function safeSourceUrl(value) {
  try {
    const url = new URL(value);
    if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) return null;
    return url.href;
  } catch {
    return null;
  }
}

function posterNode(item, className = "poster-image", catalogId = CURRENT_CATALOG_ID) {
  const src = localAssetPath(item.poster, catalogId);
  if (!src) {
    const fallback = document.createElement("span");
    fallback.className = "poster-fallback";
    fallback.append(text("span", "", item.title));
    return fallback;
  }
  const image = document.createElement("img");
  image.className = className;
  image.alt = `Portada de ${item.title}`;
  image.loading = "lazy";
  image.src = src;
  image.addEventListener("error", () => {
    const fallback = document.createElement("span");
    fallback.className = "poster-fallback";
    fallback.append(text("span", "", item.title));
    image.replaceWith(fallback);
  }, { once: true });
  return image;
}

function renderFilters() {
  elements.filters.replaceChildren();
  const categories = window.DroidDeskCategoryFilters.getCategoriesForType(state.catalog, state.type);
  const addChip = (label, value) => {
    const button = text("button", `filter-chip${state.category === value ? " is-active" : ""}`, label);
    button.type = "button";
    button.setAttribute("aria-pressed", String(state.category === value));
    button.addEventListener("click", () => {
      state.category = value;
      state.categoryByType[state.type] = value;
      renderFilters();
      renderCatalog();
    });
    elements.filters.append(button);
  };
  addChip("Todas las categorías", "all");
  categories.forEach(category => addChip(category, category));
}

function createCard(item, catalogId = CURRENT_CATALOG_ID, globalResult = false) {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "media-card";
  card.dataset.mediaKey = `${catalogId}:${String(item.id)}`;
  card.setAttribute("aria-label", `Ver detalles de ${item.title}`);

  const frame = document.createElement("span");
  frame.className = "poster-frame";
  frame.append(posterNode(item, "poster-image", catalogId));
  if (globalResult) frame.append(text("span", `catalog-origin-badge catalog-origin-badge--${catalogId}`, window.DroidDeskGlobalSearch.getCatalog(catalogId)?.label || "Catálogo"));
  const topline = document.createElement("span");
  topline.className = "card-topline";
  topline.append(text("span", `card-type ${typeClasses[item.type] || "series"}`, typeLabels[item.type] || "Contenido"));
  if (Number.isFinite(item.rating)) topline.append(text("span", "card-rating", `★ ${item.rating.toFixed(1)}`));
  const shade = document.createElement("span");
  shade.className = "poster-shade";
  frame.append(topline, shade);
  const copy = document.createElement("span");
  copy.className = "card-copy";
  copy.append(text("span", "card-title", item.title), text("span", "card-year", item.year));
  frame.append(copy);
  card.append(frame);

  const genres = document.createElement("span");
  genres.className = "card-genres";
  (item.genres || []).slice(0, 2).forEach(genre => genres.append(text("span", "genre-pill", genre)));
  card.append(genres);
  card.addEventListener("click", () => {
    if (catalogId === CURRENT_CATALOG_ID) openDetails(item);
    else {
      const url = window.DroidDeskGlobalSearch.makeMediaUrl(catalogId, item.id, CURRENT_CATALOG_ID, {
        query: state.query, type: state.type, category: state.category, genre: "all", scrollY: window.scrollY
      });
      if (url) window.location.assign(url);
    }
  });
  return card;
}

function filteredItems() {
  return window.DroidDeskCategoryFilters.filterMedia(state.catalog, {
    type: state.type,
    category: state.category,
    query: state.query
  });
}

function renderCatalog() {
  const global = Boolean(state.query.trim());
  const entries = [{ catalogId: CURRENT_CATALOG_ID, media: state.catalog }, ...state.externalCatalogs];
  const items = global
    ? window.DroidDeskGlobalSearch.collectResults(entries, media => window.DroidDeskCategoryFilters.filterMedia(media, { type: state.type, category: state.category, query: state.query }))
    : filteredItems().map(item => ({ catalogId: CURRENT_CATALOG_ID, item }));
  elements.grid.replaceChildren(...items.map(result => createCard(result.item, result.catalogId, global)));
  elements.count.textContent = `${items.length} ${items.length === 1 ? "título" : "títulos"}`;
  elements.empty.hidden = items.length > 0;
  if (!state.catalog.length) {
    elements.emptyTitle.textContent = "Catálogo vacío";
    elements.emptyDescription.textContent = "Aún no hay películas ni series para mostrar.";
  } else if (!items.length && global) {
    elements.emptyTitle.textContent = state.externalLoadFailed ? "Sin resultados disponibles" : "Sin resultados";
    elements.emptyDescription.textContent = state.externalLoadFailed
      ? "La búsqueda local no encontró coincidencias y uno o más catálogos no respondieron."
      : "No se encontraron coincidencias en los catálogos disponibles.";
  }
}

function loadGlobalCatalogs() {
  if (state.externalLoadPromise) return state.externalLoadPromise;
  state.externalLoadPromise = globalCatalogLoader.loadOthers(CURRENT_CATALOG_ID).then(result => {
    state.externalCatalogs = result.catalogs;
    state.externalLoadFailed = result.failedCatalogIds.length > 0;
    renderCatalog();
    return result;
  }).finally(() => { state.externalLoadPromise = null; });
  return state.externalLoadPromise;
}

function addTags(parent, values) {
  const tags = document.createElement("div");
  tags.className = "detail-tags";
  (Array.isArray(values) ? values : []).forEach(value => tags.append(text("span", "detail-tag", value)));
  if (!tags.childElementCount) tags.append(text("span", "detail-muted", "Sin datos disponibles"));
  parent.append(tags);
}

function openDetails(item) {
  state.activeDetailId = String(item.id);
  elements.detail.replaceChildren();
  const hero = document.createElement("section");
  hero.className = "detail-hero";
  const backdrop = document.createElement("div");
  backdrop.className = "detail-backdrop";
  const backdropSrc = localAssetPath(item.backdrop);
  if (backdropSrc) {
    const image = document.createElement("img");
    image.src = backdropSrc;
    image.alt = "";
    image.addEventListener("error", () => image.remove(), { once: true });
    backdrop.append(image);
  }
  const close = text("button", "detail-close", "×");
  close.type = "button";
  close.setAttribute("aria-label", "Cerrar detalles");
  close.addEventListener("click", () => {
    if (state.returnTo) {
      state.activeDetailId = null;
      playbackReturn.clear();
      window.location.assign(state.returnTo);
    } else elements.dialog.close();
  });
  const heading = document.createElement("div");
  heading.className = "detail-heading";
  const poster = document.createElement("div");
  poster.className = "detail-poster";
  poster.append(posterNode(item));
  const copy = document.createElement("div");
  const meta = document.createElement("div");
  meta.className = "detail-meta";
  meta.append(text("span", `card-type ${typeClasses[item.type] || "series"}`, typeLabels[item.type] || "Contenido"));
  if (item.year) meta.append(text("span", "detail-muted", item.year));
  if (Number.isFinite(item.rating)) meta.append(text("span", "card-rating", `★ ${item.rating.toFixed(1)}`));
  const detailTitle = text("h2", "detail-title", item.title);
  detailTitle.id = "detail-title";
  copy.append(meta, detailTitle, text("p", "detail-description", item.description || "Sin descripción."));
  heading.append(poster, copy);
  hero.append(backdrop, close, heading);

  const body = document.createElement("div");
  body.className = "detail-body";
  const taxonomy = document.createElement("section");
  taxonomy.className = "detail-section";
  taxonomy.append(text("h3", "", "Categorías"));
  addTags(taxonomy, item.categories);
  taxonomy.append(text("h3", "", "Géneros"));
  addTags(taxonomy, item.genres);
  const sources = document.createElement("section");
  sources.className = "detail-section";
  sources.append(text("h3", "", "Fuentes disponibles"));
  const sourceList = document.createElement("div");
  sourceList.className = "source-list";
  const validSources = (Array.isArray(item.sources) ? item.sources : []).filter(source => safeSourceUrl(source.url));
  if (!validSources.length) sourceList.append(text("p", "detail-muted", "No hay fuentes disponibles para este título."));
  validSources.forEach(source => {
    const row = document.createElement("div");
    row.className = "source-row";
    const info = document.createElement("div");
    info.className = "source-info";
    info.append(text("strong", "", source.provider || "Fuente"));
    const metadata = [source.language, source.audioVariant, source.quality,
      Array.isArray(source.subtitles) && source.subtitles.length ? `Subtítulos: ${source.subtitles.join(", ")}` : null]
      .filter(Boolean).join(" · ");
    if (metadata) info.append(text("span", "detail-muted", metadata));
    const link = text("a", "source-link", "Abrir enlace ↗");
    link.href = safeSourceUrl(source.url);
    link.target = "_self";
    link.rel = "noopener noreferrer";
    link.referrerPolicy = "no-referrer";
    row.append(info, link);
    sourceList.append(row);
  });
  sources.append(sourceList);
  body.append(taxonomy, sources);
  elements.detail.append(hero, body);
  elements.dialog.showModal();
  close.focus();
}

function updateHero(item) {
  if (!item) return;
  elements.heroTitle.textContent = item.title;
  elements.heroDescription.textContent = item.description || "";
  elements.heroType.textContent = typeLabels[item.type] || "Contenido";
  elements.heroRating.hidden = !Number.isFinite(item.rating);
  if (Number.isFinite(item.rating)) elements.heroRating.textContent = `★ ${item.rating.toFixed(1)}`;
  elements.heroYear.textContent = item.year || "";
  const image = localAssetPath(item.backdrop);
  elements.heroImage.style.backgroundImage = image ? `linear-gradient(90deg, rgba(2,6,23,.35), rgba(2,6,23,.05)), url("${image}")` : "none";
  state.featured = item;
  const source = (item.sources || []).find(entry => safeSourceUrl(entry.url));
  if (source) {
    elements.heroSource.href = safeSourceUrl(source.url);
    elements.heroSource.target = "_self";
    elements.heroSource.rel = "noopener noreferrer";
    elements.heroSource.referrerPolicy = "no-referrer";
  } else {
    elements.heroSource.href = "#catalogo";
  }
}

function validateCatalog(value) {
  return Boolean(value && value.schemaVersion === 1 && Array.isArray(value.media) && value.media.every(item =>
    item && typeof item.id === "string" && typeof item.title === "string" && typeLabels[item.type] &&
    Array.isArray(item.sources) && Array.isArray(item.categories) && Array.isArray(item.genres)
  ));
}

function restorePlaybackState(catalog) {
  const snapshot = playbackReturn.consume(catalog.media);
  if (!snapshot) return null;
  state.type = snapshot.type;
  state.category = snapshot.category;
  state.categoryByType = snapshot.categoryByType;
  state.query = snapshot.query;
  if ("genre" in state) state.genre = snapshot.genre;
  elements.search.value = state.query;
  const activeType = $(`.main-nav [data-type="${state.type}"]`);
  if (activeType) { $(".main-nav .is-active")?.classList.remove("is-active"); activeType.classList.add("is-active"); }
  return snapshot;
}

async function start() {
  try {
    const response = await fetch("catalog.json", { cache: "no-store" });
    if (!response.ok) throw new Error("catalog_unavailable");
    const catalog = await response.json();
    if (!validateCatalog(catalog)) throw new Error("catalog_invalid");
    state.catalog = catalog.media;
    const playbackSnapshot = restorePlaybackState(catalog);
    const navigation = window.DroidDeskGlobalSearch.readNavigation(window.location.href);
    state.returnTo = navigation.returnTo;
    if (navigation.state && !playbackSnapshot) {
      state.type = navigation.state.type;
      state.category = navigation.state.category;
      state.query = navigation.state.query;
      elements.search.value = state.query;
      const activeType = $(`.main-nav [data-type="${state.type}"]`);
      if (activeType) { $(".main-nav .is-active")?.classList.remove("is-active"); activeType.classList.add("is-active"); }
    }
    renderFilters();
    renderCatalog();
    if (state.query.trim()) loadGlobalCatalogs();
    if (state.catalog.length) updateHero(state.catalog.find(item => item.id === catalog.featuredId) || state.catalog[0]);
    else $("#hero").hidden = true;
    const mediaIdToOpen = playbackSnapshot?.mediaId || navigation.mediaId;
    if (mediaIdToOpen) {
      const target = state.catalog.find(item => String(item.id) === mediaIdToOpen);
      if (target) openDetails(target);
    }
    const scrollToRestore = playbackSnapshot?.scrollY ?? navigation.state?.scrollY;
    if (scrollToRestore != null) {
      const restoreScroll = () => requestAnimationFrame(() => window.scrollTo(0, scrollToRestore));
      if (state.externalLoadPromise) state.externalLoadPromise.finally(restoreScroll);
      else restoreScroll();
    }
  } catch {
    elements.error.hidden = false;
    elements.heroTitle.textContent = "No se pudo cargar el catálogo";
    elements.grid.replaceChildren();
    elements.count.textContent = "0 títulos";
  }
}

$(".main-nav").addEventListener("click", event => {
  const button = event.target.closest("[data-type]");
  if (!button) return;
  state.type = button.dataset.type;
  state.category = state.categoryByType[state.type] || "all";
  const availableCategories = window.DroidDeskCategoryFilters.getCategoriesForType(state.catalog, state.type);
  if (state.category !== "all" && !availableCategories.includes(state.category)) {
    state.category = "all";
    state.categoryByType[state.type] = "all";
  }
  $(".main-nav .is-active")?.classList.remove("is-active");
  button.classList.add("is-active");
  renderFilters();
  renderCatalog();
});
elements.heroDetails.addEventListener("click", () => { if (state.featured) openDetails(state.featured); });
elements.search.addEventListener("input", () => {
  state.query = elements.search.value;
  renderCatalog();
  if (state.query.trim()) loadGlobalCatalogs();
});
$("#clear-filters").addEventListener("click", () => {
  state.query = "";
  state.category = "all";
  state.type = "all";
  state.categoryByType = { all: "all", pelicula: "all", series: "all" };
  elements.search.value = "";
  $(".main-nav .is-active")?.classList.remove("is-active");
  $(".main-nav [data-type='all']").classList.add("is-active");
  renderFilters();
  renderCatalog();
});
elements.dialog.addEventListener("click", event => {
  if (event.target === elements.dialog) elements.dialog.close();
});
elements.dialog.addEventListener("close", () => { state.activeDetailId = null; });
window.addEventListener("pagehide", () => {
  if (!elements.dialog.open || !state.activeDetailId) return;
  playbackReturn.capture({
    mediaId: state.activeDetailId, query: state.query, type: state.type, category: state.category,
    genre: typeof state.genre === "string" ? state.genre : "all", categoryByType: state.categoryByType, scrollY: window.scrollY
  });
});
window.addEventListener("pageshow", event => {
  if (event.persisted) playbackReturn.clear();
});
document.addEventListener("keydown", event => {
  if (event.key === "/" && !["INPUT", "TEXTAREA"].includes(document.activeElement.tagName)) {
    event.preventDefault();
    elements.search.focus();
  }
});
start();
