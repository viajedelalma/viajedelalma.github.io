// node --test tests/*.test.cjs — sin paquetes ni red.
// Los 14 artículos nuevos de la Biblioteca (20-dic-2026, para volver a pedir AdSense)
// y los enlaces que los unen al resto de la web (propuesta 47).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const articulos = [
  'rueda-del-ano', 'imbolc', 'ostara', 'beltane', 'litha', 'lughnasadh', 'mabon',
  'luna-nueva', 'luna-llena', 'tarot-el-loco', 'tarot-el-carro', 'tarot-la-luna', 'lavanda', 'amatista', 'tarot-si-o-no',
];
const pagina = slug => read(`rituales/${slug}/index.html`);

test('cada artículo es indexable, con canónica, una h1, descripción y portada que existe', () => {
  for (const slug of articulos) {
    const html = pagina(slug);
    assert.doesNotMatch(html, /noindex/, slug);
    assert.ok(html.includes(`<link rel="canonical" href="https://viajedelalma.app/rituales/${slug}/">`), slug);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, slug);
    const d = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(d.length >= 110 && d.length <= 160, `${slug}: descripción de ${d.length}`);
    const img = html.match(/<meta property="og:image" content="https:\/\/viajedelalma\.app([^"]+)"/)[1];
    assert.ok(fs.existsSync(path.join(root, img)), `${slug}: ${img}`);
  }
});

test('datos estructurados: Article y migas, y sin FAQPage', () => {
  for (const slug of articulos) {
    const html = pagina(slug);
    const bloques = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map(m => JSON.parse(m[1]));
    const tipos = bloques.flat().map(b => b['@type']);
    assert.ok(tipos.includes('Article'), slug);
    assert.ok(tipos.includes('BreadcrumbList'), slug);
    assert.doesNotMatch(html, /FAQPage/, slug);
  }
});

test('reglas de la casa: fuentes citadas, sin nombre propio, sin tijeras y sin promesas de curar', () => {
  for (const slug of articulos) {
    const html = pagina(slug);
    assert.match(html, /Fuentes y lecturas/, slug);
    assert.doesNotMatch(html, /Gemma|tijera|inteligencia artificial/i, slug);
    assert.doesNotMatch(html, /\bcura(r|n|s)?\b|medicinal/i, slug);
  }
});

test('todos los enlaces a /rituales/ de la web llevan a una página que existe', () => {
  const { execSync } = require('node:child_process');
  const files = execSync('git ls-files "*.html"', { cwd: root }).toString().split('\n').filter(Boolean)
    .concat(articulos.map(s => `rituales/${s}/index.html`));
  for (const f of new Set(files)) {
    for (const [, href] of read(f).matchAll(/href="(\/rituales\/[^"#?]*)"/g)) {
      const destino = href.endsWith('/') ? path.join(root, href, 'index.html') : path.join(root, href);
      assert.ok(fs.existsSync(destino), `${f} → ${href}`);
    }
  }
});

test('los 14 están en el sitemap, en llms.txt y en la Biblioteca', () => {
  const sm = read('sitemap.xml');
  const llms = read('llms.txt');
  const biblio = read('rituales/index.html');
  for (const slug of articulos) {
    assert.match(sm, new RegExp(`<loc>https://viajedelalma.app/rituales/${slug}/</loc>\\s*<lastmod>\\d{4}-\\d{2}-\\d{2}</lastmod>`), slug);
    assert.ok(llms.includes(`https://viajedelalma.app/rituales/${slug}/`), slug);
    assert.ok(biblio.includes(`href="/rituales/${slug}/"`), slug);
  }
  assert.doesNotMatch(biblio, /Iremos sumando/i);
});

test('propuesta 47: Imbolc enlazado desde la portada, Yule, Samhain y el calendario', () => {
  for (const f of ['index.html', 'rituales/yule/index.html', 'rituales/samhain/index.html', 'calendario-2027/index.html']) {
    assert.ok(read(f).includes('href="/rituales/imbolc/"'), f);
  }
  const portada = read('index.html');
  const novedades = portada.match(/<section[^>]*id="novedades"[\s\S]*?<\/section>/)[0];
  assert.ok(novedades.includes('href="/rituales/imbolc/"'));
  assert.match(novedades, /href="\/rituales\/yule\/" data-hasta="2026-12-23T00:00:00\+01:00"/);
});

test('la caducidad de la tarjeta de Yule también se aplica con la pestaña abierta', () => {
  const portada = read('index.html');
  assert.match(portada, /visibilitychange/);
  assert.match(portada, /setTimeout\(aplica/);
  assert.match(portada, /a\.hidden = !!nov\[a\.getAttribute\('href'\)\]/);
});

test('lavanda: sin carbón dentro de casa y vela con su versión LED', () => {
  const html = pagina('lavanda');
  assert.doesNotMatch(html, /sobre un carbón/i);
  assert.match(html, /vela LED o una lámpara/);
});
