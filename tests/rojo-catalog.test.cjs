"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { getCategoriesForType, filterMedia } = require("../category-filters.js");

const root = path.resolve(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("Rojo inicia con contrato válido y taxonomías/contenido independientes vacíos", () => {
  const catalog = JSON.parse(read("catalog.json"));
  assert.equal(catalog.schemaVersion, 1);
  assert.equal(catalog.title, "DroidDesk Media Rojo");
  assert.deepEqual(catalog.categories, []);
  assert.deepEqual(catalog.genres, []);
  assert.deepEqual(catalog.media, []);
  assert.deepEqual(getCategoriesForType(catalog.media, "pelicula"), []);
  assert.deepEqual(getCategoriesForType(catalog.media, "series"), []);
  assert.deepEqual(filterMedia(catalog.media, { type: "all" }), []);
  assert.deepEqual(filterMedia(catalog.media, { query: "Spider-Man" }), []);
});

test("la página sólo referencia recursos relativos existentes dentro del proyecto", () => {
  const html = read("index.html");
  const references = [...html.matchAll(/(?:src|href)=[\"']([^\"']+)[\"']/g)]
    .map((match) => match[1])
    .filter((value) => !value.startsWith("#"));
  assert.ok(references.length > 0);
  for (const reference of references) {
    assert.doesNotMatch(reference, /^(?:[a-z]+:|\/|\\\\)/i);
    assert.ok(fs.existsSync(path.join(root, reference)), `recurso inexistente: ${reference}`);
  }
  assert.match(read("app.js"), /fetch\([\"']catalog\.json[\"']/);
});

test("los selectores HTML requeridos por app.js están presentes", () => {
  const html = read("index.html");
  const app = read("app.js");
  const ids = new Set([...html.matchAll(/\bid=[\"']([^\"']+)[\"']/g)].map((match) => match[1]));
  const selectors = [...app.matchAll(/\$\([\"'](#[A-Za-z0-9_-]+)/g)].map((match) => match[1].slice(1));
  assert.ok(selectors.length > 0);
  for (const id of selectors) assert.ok(ids.has(id), `selector sin elemento HTML: #${id}`);
});

test("la app no contiene destinos ni assets del catálogo Verde", () => {
  for (const file of ["index.html", "app.js", "category-filters.js", "styles.css", "catalog.json"]) {
    const content = read(file);
    assert.doesNotMatch(content, /droiddesk-media-catalog|carlos-ugarte-4s\.github\.io\/droiddesk-media-catalog/i);
  }
  const catalog = JSON.parse(read("catalog.json"));
  for (const item of catalog.media) {
    for (const image of [item.poster, item.backdrop].filter(Boolean)) {
      assert.match(image, /^images\//);
      assert.ok(fs.existsSync(path.join(root, image)));
    }
  }
  assert.equal(fs.readdirSync(path.join(root, "images")).filter((name) => name.startsWith("asset-")).length, 0);
});

test("rutas relativas resuelven bajo el prefijo de Pages de Rojo", () => {
  const base = new URL("https://example.github.io/droiddesk-media-rojo/");
  assert.equal(new URL("catalog.json", base).pathname, "/droiddesk-media-rojo/catalog.json");
  assert.equal(new URL("app.js", base).pathname, "/droiddesk-media-rojo/app.js");
  assert.equal(new URL("styles.css", base).pathname, "/droiddesk-media-rojo/styles.css");
  assert.equal(new URL("images/favicon.svg", base).pathname, "/droiddesk-media-rojo/images/favicon.svg");
});
