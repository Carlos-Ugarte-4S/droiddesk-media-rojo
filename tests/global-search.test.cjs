'use strict';

const assert = require('node:assert/strict');
const GlobalSearch = require('../global-search.js');

async function run() {
  const baseState = { query: 'Spider-Man: Homecoming', type: 'pelicula', category: 'all', genre: 'all', scrollY: 740 };
  const ids = GlobalSearch.catalogIds;
  assert.deepEqual(ids, ['verde', 'rojo', 'azul']);

  for (const from of ids) {
    for (const to of ids.filter((id) => id !== from)) {
      const resultUrl = GlobalSearch.makeMediaUrl(to, 'shared-id', from, baseState);
      const parsed = GlobalSearch.readNavigation(resultUrl);
      const target = new URL(resultUrl);
      assert.equal(target.origin + target.pathname, new URL(GlobalSearch.getCatalog(to).baseUrl).origin + new URL(GlobalSearch.getCatalog(to).baseUrl).pathname);
      assert.equal(parsed.mediaId, 'shared-id');
      assert.equal(parsed.returnTo, GlobalSearch.makeContextUrl(from, baseState));
      assert.deepEqual(GlobalSearch.readNavigation(parsed.returnTo).state, baseState);
    }
  }

  const unsafe = 'https://evil.example/?globalState=%7B%7D';
  assert.equal(GlobalSearch.validateReturnUrl(unsafe), null);
  assert.equal(GlobalSearch.validateReturnUrl('https://carlos-ugarte-4s.github.io/unrelated/?globalState=%7B%7D'), null);
  assert.equal(GlobalSearch.makeMediaUrl('rojo', 'x', 'verde', { query: 'x'.repeat(500), scrollY: -2 }).includes('returnTo='), true);

  const collisionEntries = [
    { catalogId: 'verde', media: [{ id: 'same', title: 'Verde A' }, { id: 'same', title: 'Duplicado local' }] },
    { catalogId: 'rojo', media: [{ id: 'same', title: 'Rojo A' }] },
    { catalogId: 'azul', media: [{ id: 'blue', title: 'Azul A' }] },
  ];
  const collected = GlobalSearch.collectResults(collisionEntries);
  assert.equal(collected.length, 3, 'de-duplica solo dentro del mismo catálogo');
  assert.deepEqual(collected.map((item) => item.key), ['verde:same', 'rojo:same', 'azul:blue']);

  let now = 100;
  const calls = [];
  const loader = GlobalSearch.createCatalogLoader({
    now: () => now,
    cacheTtlMs: 500,
    timeoutMs: 50,
    fetchImpl: async (url) => {
      calls.push(url);
      if (url.includes('/droiddesk-media-azul/')) return { ok: false, json: async () => ({}) };
      return { ok: true, json: async () => ({ schemaVersion: 1, media: [{ id: 'red-1', title: 'Rojo' }] }) };
    },
  });
  const first = await loader.loadOthers('verde');
  assert.deepEqual(calls.map((url) => new URL(url).pathname), ['/droiddesk-media-rojo/catalog.json', '/droiddesk-media-azul/catalog.json']);
  assert.equal(first.catalogs.length, 1);
  assert.deepEqual(first.failedCatalogIds, ['azul']);
  const second = await loader.loadOthers('verde');
  assert.equal(calls.length, 2, 'la caché evita solicitudes repetidas');
  assert.equal(second.catalogs[0].media[0].title, 'Rojo');
  now += 501;
  await loader.loadOthers('verde');
  assert.equal(calls.length, 4, 'la caché se actualiza después de vencer el TTL');

  const staleLoader = GlobalSearch.createCatalogLoader({
    now: () => now,
    cacheTtlMs: 0,
    fetchImpl: async () => { throw new Error('offline'); },
  });
  const stale = await staleLoader.loadOthers('verde');
  assert.deepEqual(stale.catalogs, [], 'si falla una consulta no crea resultados falsos; el llamador conserva el catálogo local');
  console.log('global-search: 24 assertions passed');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
