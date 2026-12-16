"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const http = require("node:http");
const path = require("node:path");
const test = require("node:test");

const root = path.resolve(__dirname, "..");
const current = path.basename(root).includes("rojo") ? "rojo" : path.basename(root).includes("azul") ? "azul" : "verde";
const pagesPrefix = current === "rojo" ? "/droiddesk-media-rojo/" : "/droiddesk-media-catalog/";
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

test("selector ofrece los tres catálogos con enlaces activos e independientes", () => {
  const script = read("catalog-selector.js");
  assert.match(read("index.html"), new RegExp(`data-catalog-current="${current}"`));
  assert.match(script, /DroidDesk Media Verde/);
  assert.match(script, /DroidDesk Media Rojo/);
  assert.match(script, /DroidDesk Media Azul/);
  assert.ok(script.includes("https://carlos-ugarte-4s.github.io/droiddesk-media-catalog/"));
  assert.ok(script.includes("https://carlos-ugarte-4s.github.io/droiddesk-media-rojo/"));
  assert.ok(script.includes('azul: { label: "DroidDesk Media Azul", url: "https://carlos-ugarte-4s.github.io/droiddesk-media-azul/"'));
  assert.match(script, /aria-current/, "la opción actual se señala de forma accesible");
  assert.match(script, /DroidDesk Media Verde[\s\S]*DroidDesk Media Rojo[\s\S]*DroidDesk Media Azul/);
  assert.equal(script.includes('url: null'), false, "ningún catálogo aparece como próximamente");
  assert.equal(script.includes("window.open"), false);
  assert.equal(script.includes("target="), false);
});

test("el selector ofrece interacción semántica, teclado y cierre fuera del menú", () => {
  const html = read("index.html");
  const script = read("catalog-selector.js");
  const css = read("styles.css");
  assert.match(html, /<button class="catalog-selector-trigger"[^>]*aria-haspopup="menu"/);
  assert.match(html, /<span class="brand-copy"><strong>DroidDesk<\/strong><span>Media Rojo<\/span><\/span>/);
  assert.match(html, /id="catalog-selector-menu"[^>]*role="menu"[^>]*hidden/);
  assert.match(script, /ArrowDown/);
  assert.match(script, /ArrowUp/);
  assert.match(script, /event\.key === "Escape"/);
  assert.match(script, /pointerdown/);
  assert.match(css, /\.catalog-selector-menu/);
  assert.match(css, /@media \(max-width: 680px\)/);
});

test("GitHub Pages paths serve the page and its relative selector resources over local HTTP", async () => {
  const mime = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
  const server = http.createServer((request, response) => {
    const requestPath = new URL(request.url, "http://127.0.0.1").pathname;
    const relative = requestPath === pagesPrefix
      ? "index.html"
      : requestPath.startsWith(pagesPrefix) ? requestPath.slice(pagesPrefix.length) : "";
    const file = path.resolve(root, relative || "index.html");
    if (!file.startsWith(root + path.sep) && file !== path.join(root, "index.html")) {
      response.writeHead(403).end();
      return;
    }
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
      response.writeHead(404).end();
      return;
    }
    response.writeHead(200, { "content-type": mime[path.extname(file)] || "application/octet-stream" });
    fs.createReadStream(file).pipe(response);
  });

  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const base = `http://127.0.0.1:${server.address().port}${pagesPrefix}`;
    for (const file of ["", "catalog-selector.js", "styles.css", "app.js", "catalog.json"]) {
      const response = await fetch(new URL(file, base));
      assert.equal(response.status, 200, `recurso local no disponible: ${file || "index.html"}`);
    }
    const page = await (await fetch(base)).text();
    assert.ok(page.includes("catalog-selector.js"));
  } finally {
    await new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
  }
});
