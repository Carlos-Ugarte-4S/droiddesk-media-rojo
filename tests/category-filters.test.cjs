"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { getCategoriesForType, filterMedia } = require("../category-filters.js");

const syntheticMedia = [
  { id: "film-1", title: "Sintética Uno", type: "pelicula", categories: ["Superhéroes", "Terror"] },
  { id: "film-2", title: "Sintética Dos", type: "pelicula", categories: ["Anime"] },
  { id: "series-1", title: "Serie Sintética Uno", type: "serie", categories: ["Anime", "Series animadas"] },
  { id: "series-2", title: "Animada Sintética", type: "serie_animada", categories: ["Series animadas"] },
  { id: "series-3", title: "Anime Sintético", type: "anime", categories: ["Acción"] }
];

test("películas sólo muestran categorías usadas por películas y permiten varias", () => {
  assert.deepEqual(getCategoriesForType(syntheticMedia, "pelicula"), ["Anime", "Superhéroes", "Terror"]);
});

test("series reúnen serie, serie animada y anime, sin categorías exclusivas de películas", () => {
  assert.deepEqual(getCategoriesForType(syntheticMedia, "series"), ["Acción", "Anime", "Series animadas"]);
});

test("las categorías compartidas aparecen en ambos tipos y se deduplican", () => {
  assert.ok(getCategoriesForType(syntheticMedia, "pelicula").includes("Anime"));
  assert.ok(getCategoriesForType(syntheticMedia, "series").includes("Anime"));
  assert.equal(getCategoriesForType(syntheticMedia, "series").filter(value => value === "Anime").length, 1);
});

test("Inicio conserva la lista global incluso con categorías huérfanas en la definición", () => {
  const media = [...syntheticMedia, { id: "legacy", type: "pelicula", categories: ["Legado"] }];
  assert.deepEqual(getCategoriesForType(media, "all"), ["Acción", "Anime", "Legado", "Series animadas", "Superhéroes", "Terror"]);
});

test("al desaparecer el último contenido de una categoría, ésta desaparece sólo de ese tipo", () => {
  const withoutLastSeriesUse = syntheticMedia.map(item => item.id === "series-1"
    ? { ...item, categories: ["Anime"] }
    : item).filter(item => item.id !== "series-2");
  assert.ok(!getCategoriesForType(withoutLastSeriesUse, "series").includes("Series animadas"));
  assert.ok(!getCategoriesForType(withoutLastSeriesUse, "pelicula").includes("Series animadas"));
  assert.ok(getCategoriesForType(withoutLastSeriesUse, "pelicula").includes("Anime"));
});

test("datos incompletos no producen categorías inválidas", () => {
  assert.deepEqual(getCategoriesForType([null, {}, { type: "pelicula", categories: ["Drama", 2, null] }], "pelicula"), ["Drama"]);
  assert.deepEqual(getCategoriesForType(null, "series"), []);
});

test("búsqueda y filtros combinados mantienen el acceso por cualquiera de varias categorías", () => {
  const result = filterMedia(syntheticMedia, { type: "pelicula", category: "Terror", query: "sintética" });
  assert.deepEqual(result.map(item => item.id), ["film-1"]);
  assert.deepEqual(filterMedia(syntheticMedia, { type: "series", category: "Anime", query: "serie sintética" }).map(item => item.id), ["series-1"]);
  assert.deepEqual(filterMedia(syntheticMedia, { type: "pelicula", category: "Anime" }).map(item => item.id), ["film-2"]);
  assert.deepEqual(filterMedia(syntheticMedia, { type: "series", category: "Superhéroes" }), []);
});
