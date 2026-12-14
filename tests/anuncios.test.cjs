// node --test tests/anuncios.test.cjs — sin red ni paquetes externos.
// Publicidad de AdSense en la web (paso 2, 14-dic-2026): anuncios.js y el
// puente de meta.js con el aviso certificado de Google (TCF).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const lee = f => fs.readFileSync(path.join(raiz, f), 'utf8');
const ANUNCIOS = lee('anuncios.js');
const META = lee('meta.js');
const espera = ms => new Promise(r => setTimeout(r, ms));

// Versiones del código con el interruptor encendido y esperas cortas, solo para probar.
const anunciosEncendido = ANUNCIOS
  .replace("var BLOQUE = '';", "var BLOQUE = '1234567890';")
  .replace('var ESPERA_AVISO_MS = 4000;', 'var ESPERA_AVISO_MS = 60;');
const metaEncendido = META
  .replace('const CON_ANUNCIOS = false;', 'const CON_ANUNCIOS = true;')
  .replace('const ESPERA_AVISO_MS = 4000;', 'const ESPERA_AVISO_MS = 60;');
const VERSION_ANUNCIOS = (/var VERSION_COOKIES = '([^']+)'/.exec(ANUNCIOS) || [])[1];

/* Un DOM mínimo: lo justo para los dos archivos. */
function navegador({ ruta = '/rituales/yule/', guardado = {}, hueco = true, tcf = null } = {}) {
  const almacen = new Map(Object.entries(guardado));
  const nodos = new Map(), scripts = [], oyentes = {};
  function el(tag = 'div') {
    const e = {
      tagName: tag.toUpperCase(), style: { cssText: '', removeProperty() {}, setProperty() {} },
      children: [], attrs: {}, hidden: false, className: '', textContent: '', _html: '',
      classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
      addEventListener() {}, getBoundingClientRect() { return { height: 90 }; },
      appendChild(c) { this.children.push(c); c.parentNode = this; if (c.id) nodos.set(c.id, c); if (c.src) scripts.push(c.src); return c; },
      insertBefore(c) { return this.appendChild(c); }, remove() { nodos.delete(this.id); },
      querySelector(s) { return (this._botones ||= {})[s] ||= el('button'); },
      set innerHTML(v) { this._html = v; if (v === '') this.children = []; }, get innerHTML() { return this._html; }
    };
    return e;
  }
  const huecos = hueco ? [Object.assign(el('aside'), { hidden: true, className: 'vda-publi' })] : [];
  const document = {
    readyState: 'interactive',
    head: el('head'), body: el('body'), documentElement: el('html'),
    createElement: el, getElementById: id => nodos.get(id),
    getElementsByTagName: () => [{ parentNode: { insertBefore() {} } }],
    querySelectorAll: s => (s === 'aside.vda-publi' ? huecos : []),
    querySelector: s => (s === 'aside.vda-publi' ? huecos[0] || null : null),
    addEventListener(n, fn) { (oyentes[n] ||= []).push(fn); },
    dispatchEvent(ev) { (oyentes[ev.type] || []).forEach(fn => fn(ev)); return true; },
    fonts: { ready: Promise.resolve() }, cookie: ''
  };
  const ctx = {
    document, location: new URL('https://viajedelalma.app' + ruta), URL, TextEncoder, Map, Set, Uint8Array, Date,
    setTimeout, clearTimeout, crypto: require('node:crypto').webcrypto,
    CustomEvent: class { constructor(type, o) { this.type = type; this.detail = o && o.detail; } },
    localStorage: { getItem: k => almacen.get(k) ?? null, setItem: (k, v) => almacen.set(k, String(v)), removeItem: k => almacen.delete(k) },
    addEventListener() {}, ResizeObserver: class { observe() {} disconnect() {} },
    IntersectionObserver: class { constructor(fn) { this.fn = fn; } observe() {} }
  };
  ctx.window = ctx;
  if (tcf) {
    ctx.__tcfapi = (cmd, v, cb) => { if (cmd === 'addEventListener') tcf.forEach(d => cb(d, true)); };
  }
  return { ctx, almacen, huecos, scripts, nodos,
    corre(fuente) { vm.runInNewContext(fuente, ctx); return this; } };
}

const datosTCF = ({ estado = 'useractioncomplete', fines = [1, 7], google = true, meta = true, aplica = true } = {}) => ({
  gdprApplies: aplica, eventStatus: estado, cmpId: 300,
  purpose: { consents: Object.fromEntries(fines.map(n => [n, true])) },
  vendor: { consents: google ? { 755: true } : {} },
  addtlConsent: meta ? '2~1.89.100~dv.5' : '2~1.100~dv.5'
});

/* ── anuncios.js ─────────────────────────────────────────────────────── */

test('apagado (BLOQUE vacío): no carga nada de Google y el hueco sigue oculto', () => {
  const b = navegador().corre(ANUNCIOS);
  assert.equal(b.ctx.vdaAnuncios.activo, false);
  assert.equal(b.ctx.vdaAnuncios.estado, 'apagado');
  assert.equal(b.scripts.length, 0);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle, undefined);
});

test('encendido en una página prohibida (pedido): no hace nada', () => {
  for (const ruta of ['/carta/pedido.html', '/gracias.html', '/regalo/canjear/', '/regalo/vale/', '/mi-espacio/',
    '/resumen/ajustes/', '/voluntarias/', '/r/instagram/', '/fb/carta/play/', '/calendario-2027/descarga-norte-4728d25be4/',
    '/samhain/gracias-df60abcc43/', '/borrar-cuenta.html', '/web/', '/tania/']) {
    const b = navegador({ ruta }).corre(anunciosEncendido);
    assert.equal(b.ctx.vdaAnuncios.estado, 'pagina-sin-publicidad', ruta);
    assert.equal(b.scripts.length, 0, ruta);
  }
});

test('fuera de Europa y sin «Aceptar»: carga la librería en pausa y no pide anuncios', async () => {
  const b = navegador().corre(anunciosEncendido);
  assert.equal(b.scripts.length, 2);
  assert.match(b.scripts[0], /^https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-5060097908715345$/);
  assert.equal(b.scripts[1], '/meta.js', 'sin meta.js en la página, se carga para que la barra pueda preguntar');
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 1);
  await espera(120);
  assert.equal(b.ctx.vdaAnuncios.estado, 'sin-permiso');
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.length, 0);
});

test('fuera de Europa con «Aceptar» guardado: un anuncio no personalizado, rotulado «Publicidad»', async () => {
  const b = navegador({ guardado: { vda_cookies: 'si', vda_cookies_version: VERSION_ANUNCIOS } }).corre(anunciosEncendido);
  await espera(120);
  const h = b.huecos[0];
  assert.equal(h.hidden, false);
  assert.equal(h.children[0].textContent, 'Publicidad');
  const ins = h.children[1];
  assert.equal(ins.className, 'adsbygoogle');
  assert.equal(ins.attrs['data-ad-slot'], '1234567890');
  assert.equal(ins.attrs['data-ad-client'], 'ca-pub-5060097908715345');
  assert.equal(b.ctx.adsbygoogle.length, 1);
  assert.equal(b.ctx.adsbygoogle.requestNonPersonalizedAds, 1);
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 0);
});

test('si la página ya tiene meta.js, no lo carga otra vez', () => {
  const b = navegador();
  b.ctx.vdaMeta = {};
  b.corre(anunciosEncendido);
  assert.equal(b.scripts.filter(s => s === '/meta.js').length, 0);
});

test('un permiso de la versión anterior (sin publicidad) no basta', async () => {
  const b = navegador({ guardado: { vda_cookies: 'si', vda_cookies_version: 'meta-google-20261110' } }).corre(anunciosEncendido);
  await espera(120);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.length, 0);
});

test('fuera de Europa: si acepta en la barra durante la visita, se piden los anuncios', async () => {
  const b = navegador().corre(anunciosEncendido);
  await espera(120);
  b.almacen.set('vda_cookies', 'si'); b.almacen.set('vda_cookies_version', VERSION_ANUNCIOS);
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: 'si' }));
  assert.equal(b.huecos[0].hidden, false);
  assert.equal(b.ctx.adsbygoogle.length, 1);
});

test('Europa: espera a la respuesta al aviso de Google y entonces pide, sin forzar no personalizados', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'cmpuishown' })] }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.vdaAnuncios.estado, 'esperando-respuesta-al-aviso');
  const c = navegador({ tcf: [datosTCF({ estado: 'cmpuishown' }), datosTCF({ google: false, meta: false, fines: [] })] }).corre(anunciosEncendido);
  // Aunque diga que no, Google decide (anuncios limitados): se pide, sin requestNonPersonalizedAds.
  assert.equal(c.huecos[0].hidden, false);
  assert.equal(c.ctx.adsbygoogle.length, 1);
  assert.equal(c.ctx.adsbygoogle.requestNonPersonalizedAds, undefined);
});

test('una sola petición aunque el aviso avise varias veces', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'tcloaded' }), datosTCF(), datosTCF()] }).corre(anunciosEncendido);
  assert.equal(b.ctx.adsbygoogle.length, 1);
});

test('sin hueco en la página no carga nada', () => {
  const b = navegador({ hueco: false }).corre(anunciosEncendido);
  assert.equal(b.ctx.vdaAnuncios.estado, 'sin-hueco');
  assert.equal(b.scripts.length, 0);
});

/* ── meta.js con publicidad ──────────────────────────────────────────── */

test('meta.js en Europa: el aviso de Google sustituye a nuestra barra y da los dos permisos', () => {
  const b = navegador({ tcf: [datosTCF()] }).corre(metaEncendido);
  assert.equal(b.nodos.has('vda-cookies'), false);
  assert.equal(b.almacen.get('vda_cookies'), 'si');
  assert.equal(b.almacen.get('vda_cookies_version'), VERSION_ANUNCIOS);
  assert.ok(typeof b.ctx.fbq === 'function');
  assert.ok(b.scripts.some(s => s.includes('googletagmanager.com/gtag/js')));
  assert.equal(b.ctx.vdaMeta.consentimiento(), 'si');
});

test('meta.js en Europa: solo Meta, solo Google o ninguno', () => {
  const soloMeta = navegador({ tcf: [datosTCF({ google: false })] }).corre(metaEncendido);
  assert.equal(soloMeta.almacen.get('vda_cookies'), 'meta');
  assert.ok(typeof soloMeta.ctx.fbq === 'function');
  assert.equal(soloMeta.scripts.some(s => s.includes('googletagmanager')), false);
  assert.equal(soloMeta.ctx.vdaMeta.consentimiento(), 'si');

  const soloGoogle = navegador({ tcf: [datosTCF({ meta: false })] }).corre(metaEncendido);
  assert.equal(soloGoogle.almacen.get('vda_cookies'), 'google');
  assert.equal(soloGoogle.ctx.fbq, undefined);
  assert.ok(soloGoogle.scripts.some(s => s.includes('googletagmanager')));
  assert.equal(soloGoogle.ctx.vdaMeta.consentimiento(), 'solo-google');
  soloGoogle.ctx.vdaMeta.track('ViewContent', {});
  assert.equal(soloGoogle.ctx.fbq, undefined);

  const ninguno = navegador({ tcf: [datosTCF({ meta: false, google: false })] }).corre(metaEncendido);
  assert.equal(ninguno.almacen.get('vda_cookies'), 'no');
  assert.equal(ninguno.ctx.fbq, undefined);
  assert.equal(ninguno.nodos.has('vda-cookies'), false);

  const sinFinalidad7 = navegador({ tcf: [datosTCF({ fines: [1] })] }).corre(metaEncendido);
  assert.equal(sinFinalidad7.almacen.get('vda_cookies'), 'no');
});

test('meta.js en Europa: mientras el aviso está abierto no pinta nuestra barra ni carga nada', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'cmpuishown' })] }).corre(metaEncendido);
  assert.equal(b.nodos.has('vda-cookies'), false);
  assert.equal(b.ctx.fbq, undefined);
  assert.equal(b.almacen.has('vda_cookies'), false);
});

test('meta.js fuera de Europa o sin aviso: nuestra barra, con el texto de la publicidad', async () => {
  const fuera = navegador({ tcf: [datosTCF({ aplica: false })] }).corre(metaEncendido);
  assert.ok(fuera.nodos.has('vda-cookies'));
  assert.match(fuera.nodos.get('vda-cookies').innerHTML, /mostrar publicidad en la web/);
  const sinAviso = navegador().corre(metaEncendido);
  assert.equal(sinAviso.nodos.has('vda-cookies'), false);
  await espera(120);
  assert.ok(sinAviso.nodos.has('vda-cookies'));
});

test('meta.js con publicidad: el «sí» de antes (sin publicidad) vuelve a preguntar', () => {
  const b = navegador({ hueco: false, guardado: { vda_cookies: 'si', vda_cookies_version: 'meta-google-20261110' } }).corre(metaEncendido);
  assert.ok(b.nodos.has('vda-cookies'));
  assert.ok(typeof b.ctx.fbq === 'function'); // Meta sigue con su permiso, como hasta ahora
});

test('meta.js en una página sin publicidad usa lo decidido en el aviso de Google', () => {
  const b = navegador({ hueco: false, guardado: { vda_cookies: 'meta', vda_cookies_version: VERSION_ANUNCIOS } }).corre(metaEncendido);
  assert.equal(b.nodos.has('vda-cookies'), false);
  assert.ok(typeof b.ctx.fbq === 'function');
  assert.equal(b.scripts.some(s => s.includes('googletagmanager')), false);
});

test('meta.js apagado ignora estados que solo existen con publicidad', () => {
  const b = navegador({ hueco: false, guardado: { vda_cookies: 'meta', vda_cookies_version: VERSION_ANUNCIOS } }).corre(META);
  assert.ok(b.nodos.has('vda-cookies'));
  assert.equal(b.ctx.fbq, undefined);
});

/* ── Comprobaciones del repositorio ──────────────────────────────────── */

const CON_PUBLICIDAD = ['index.html', 'app/index.html', 'privacidad.html', 'terminos.html', 'carta/index.html',
  'sinastria/index.html', 'revolucion/index.html', 'calendario-ilustrado/index.html', 'calendario-2027/index.html',
  'yule/index.html', 'rituales/yule/index.html', 'rituales/samhain/index.html', 'samhain/index.html',
  'regalo/index.html', 'vision-board/index.html'];

function todasLasPaginas(dir = raiz, fuera = []) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (n.name.startsWith('.') || n.name === 'node_modules' || n.name === 'web' || n.name === 'web-prueba') continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) todasLasPaginas(p, fuera);
    else if (n.name.endsWith('.html')) fuera.push(path.relative(raiz, p));
  }
  return fuera;
}

test('las páginas con contenido llevan un hueco oculto y anuncios.js; las demás, nada', () => {
  for (const f of todasLasPaginas()) {
    const s = lee(f);
    const huecos = (s.match(/<aside class="vda-publi"/g) || []).length;
    const script = (s.match(/src="\/anuncios\.js/g) || []).length;
    if (CON_PUBLICIDAD.includes(f)) {
      assert.equal(huecos, 1, f + ': un hueco');
      assert.equal(script, 1, f + ': anuncios.js');
      assert.match(s, /<aside class="vda-publi" aria-label="Publicidad" hidden><\/aside>/, f);
    } else {
      assert.equal(huecos + script, 0, f + ': no debe llevar publicidad');
    }
    assert.equal(/class="adsbygoogle"|adsbygoogle\.js/.test(s), false, f + ': el código de Google solo lo pone anuncios.js');
  }
});

test('los dos interruptores van juntos y la cuenta es la de ads.txt', () => {
  const bloque = /var BLOQUE = '([^']*)'/.exec(ANUNCIOS)[1];
  const conAnuncios = /const CON_ANUNCIOS = (true|false);/.exec(META)[1] === 'true';
  assert.equal(bloque !== '', conAnuncios, 'BLOQUE en anuncios.js y CON_ANUNCIOS en meta.js se encienden a la vez');
  assert.ok(META.includes(`'${VERSION_ANUNCIOS}'`), 'la versión del permiso con publicidad es la misma en los dos');
  const cliente = /var CLIENTE = 'ca-(pub-[0-9]+)'/.exec(ANUNCIOS)[1];
  assert.ok(lee('ads.txt').includes(cliente));
});
