"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { createPlaybackReturn } = require("../playback-return.js");

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

const storage = memoryStorage();
const playback = createPlaybackReturn("verde", storage);
const snapshot = {
  mediaId: "movie-7", query: "Dune", type: "pelicula", category: "Ciencia ficción",
  genre: "all", categoryByType: { all: "all", pelicula: "Ciencia ficción", series: "all" }, scrollY: 920
};
assert.equal(playback.capture(snapshot), true);
assert.deepEqual(playback.consume([{ id: "movie-7" }]), { catalogId: "verde", ...snapshot });
assert.equal(playback.consume([{ id: "movie-7" }]), null, "restore state is one-shot");

assert.equal(playback.capture(snapshot), true);
assert.equal(playback.consume([{ id: "different-catalog-id" }]), null, "unknown local media is rejected");
assert.equal(playback.capture({ ...snapshot, mediaId: "" }), false);
assert.throws(() => createPlaybackReturn("unknown", storage), /invalid_catalog_id/);

const root = path.join(__dirname, "..");
const app = fs.readFileSync(path.join(root, "app.js"), "utf8");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert.match(html, /<script src="playback-return\.js" defer><\/script>/);
assert.match(app, /createPlaybackReturn\(CURRENT_CATALOG_ID/);
assert.match(app, /window\.addEventListener\("pagehide"/);
assert.match(app, /window\.addEventListener\("pageshow"/);
assert.match(app, /playbackReturn\.consume\(catalog\.media\)/);
assert.match(app, /link\.target = "_self"/);
assert.doesNotMatch(app, /link\.target = "_blank"/);
assert.doesNotMatch(app, /window\.open\s*\(/);
assert.match(app, /elements\.heroSource\.target = "_self"/);
assert.match(app, /state\.activeDetailId, query: state\.query, type: state\.type, category: state\.category/);
assert.match(app, /categoryByType: state\.categoryByType, scrollY: window\.scrollY/);

console.log("playback-return: 18 assertions passed");
