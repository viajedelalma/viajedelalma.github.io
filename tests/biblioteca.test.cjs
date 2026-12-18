// node --test tests/*.test.cjs — sin paquetes ni red.
// Biblioteca, Sobre y Contacto (18-dic-2026, tras el rechazo de AdSense por «contenido de poco valor»).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const nuevas = { 'rituales/index.html': '/rituales/', 'sobre/index.html': '/sobre/', 'contacto/index.html': '/contacto/' };

test('las tres páginas son indexables, con canónica, una sola h1, descripción y migas', () => {
  for (const [file, url] of Object.entries(nuevas)) {
    const html = read(file);
    assert.doesNotMatch(html, /noindex/, file);
    assert.ok(html.includes(`<link rel="canonical" href="https://viajedelalma.app${url}">`), file);
    assert.equal((html.match(/<h1>/g) || []).length, 1, file);
    const d = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(d.length >= 120 && d.length <= 160, `${file}: ${d.length}`);
    const data = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(data.at(-1)['@type'], 'BreadcrumbList', file);
    assert.doesNotMatch(html, /Gemma|NIF/, file);
  }
});

test('en el sitemap las tres nuevas; borrar-cuenta fuera del sitemap pero sigue publicada', () => {
  const sm = read('sitemap.xml');
  for (const url of Object.values(nuevas)) assert.match(sm, new RegExp(`<loc>https://viajedelalma.app${url}</loc>\\s*<lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`));
  assert.doesNotMatch(sm, /borrar-cuenta/);
  assert.ok(fs.existsSync(path.join(root, 'borrar-cuenta.html')));
});

test('las páginas indexables enlazan a la Biblioteca, Sobre y Contacto', () => {
  const sm = read('sitemap.xml');
  const urls = [...sm.matchAll(/<loc>https:\/\/viajedelalma.app([^<]*)<\/loc>/g)].map(m => m[1]);
  for (const u of urls) {
    const file = u === '/' ? 'index.html' : u.endsWith('/') ? u.slice(1) + 'index.html' : u.slice(1);
    const html = read(file);
    for (const destino of ['/rituales/', '/sobre/', '/contacto/']) {
      if (file === 'privacidad.html' || file === 'terminos.html') { if (destino !== '/contacto/') continue; }
      assert.ok(html.includes(`href="${destino}"`), `${file} → ${destino}`);
    }
  }
});

test('el menú de escritorio lleva la Biblioteca en todas las páginas que tienen menú', () => {
  const { execSync } = require('node:child_process');
  const files = execSync('git ls-files "*.html"', { cwd: root }).toString().split('\n').filter(Boolean).concat(Object.keys(nuevas));
  for (const f of new Set(files)) {
    const m = read(f).match(/<nav class="vda-desktop-nav"[\s\S]*?<\/nav>/);
    if (m) assert.ok(m[0].includes('href="/rituales/"'), f);
  }
});

test('la tabla de la Rueda 2027 enlaza solo artículos que existen', () => {
  const html = read('rituales/index.html');
  for (const [, href] of html.matchAll(/href="(\/rituales\/[^"#?]+)"/g)) {
    assert.ok(fs.existsSync(path.join(root, href, 'index.html')), href);
  }
});
