// node --test tests/anuncios.test.cjs — sin red ni paquetes externos.
// Publicidad de AdSense en la web (paso 2, 14-dic-2026, con los arreglos de
// la revisión de Aina REV-1412-ADSENSE): anuncios.js y el puente de meta.js
// con el aviso certificado de Google (TCF y modo de consentimiento).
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
const AHORA = new Date().toISOString();
const PERMISO_FUERA = { vda_cookies: 'si', vda_cookies_version: VERSION_ANUNCIOS, vda_publicidad: 'si', vda_cookies_fecha: AHORA, vda_publicidad_fecha: AHORA };

/* Un DOM mínimo: lo justo para los dos archivos. */
function navegador({ ruta = '/rituales/yule/', guardado = {}, hueco = true, tcf = null, modo = undefined, sinObservador = false } = {}) {
  const almacen = new Map(Object.entries(guardado));
  const nodos = new Map(), scripts = [], oyentes = {}, oyentesTCF = [];
  function el(tag = 'div') {
    const e = {
      tagName: tag.toUpperCase(), style: { cssText: '', removeProperty() {}, setProperty() {} },
      children: [], attrs: {}, hidden: false, className: '', textContent: '', _html: '', checked: false, listeners: {},
      classList: { set: new Set(), toggle(c, on) { on ? this.set.add(c) : this.set.delete(c); }, remove(c) { this.set.delete(c); }, contains(c) { return this.set.has(c); } },
      setAttribute(k, v) { this.attrs[k] = String(v); }, getAttribute(k) { return this.attrs[k]; },
      addEventListener(n, fn) { this.listeners[n] = fn; }, getBoundingClientRect() { return { height: 90 }; },
      appendChild(c) { this.children.push(c); c.parentNode = this; if (c.id) nodos.set(c.id, c); if (c.src) scripts.push(c.src); return c; },
      insertBefore(c) { return this.appendChild(c); }, remove() { nodos.delete(this.id); },
      querySelector(s) { return (this._sub ||= {})[s] ||= el('button'); },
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
    addEventListener() {}, ResizeObserver: class { observe() {} disconnect() {} }
  };
  if (!sinObservador) ctx.IntersectionObserver = class { constructor(fn) { this.fn = fn; } observe() {} };
  ctx.window = ctx;
  if (tcf) {
    ctx.__tcfapi = (cmd, v, cb) => { if (cmd !== 'addEventListener') return; oyentesTCF.push(cb); tcf.forEach(d => cb(d, true)); };
  }
  if (modo !== undefined) {
    // Aviso de Google con modo de consentimiento: 1 concedido, 2 denegado, 0 desconocido.
    ctx.googlefc = {
      callbackQueue: [],
      ConsentModePurposeStatusEnum: { UNKNOWN: 0, GRANTED: 1, DENIED: 2, NOT_APPLICABLE: 3, NOT_CONFIGURED: 4 },
      _modo: modo,
      getGoogleConsentModeValues() { return { adStoragePurposeConsentStatus: this._modo, adUserDataPurposeConsentStatus: this._modo, adPersonalizationPurposeConsentStatus: 2, analyticsStoragePurposeConsentStatus: 2 }; },
      showRevocationMessage() { this._revocado = true; }
    };
  }
  return { ctx, almacen, huecos, scripts, nodos,
    emiteTCF(d) { oyentesTCF.forEach(cb => cb(d, true)); },
    corre(fuente) { vm.runInNewContext(fuente, ctx); return this; } };
}

const datosTCF = ({ estado = 'useractioncomplete', fines = [1, 7], google = true, meta = true, aplica = true } = {}) => ({
  gdprApplies: aplica, eventStatus: estado, cmpId: 300,
  purpose: { consents: Object.fromEntries(fines.map(n => [n, true])) },
  vendor: { consents: google ? { 755: true } : {} },
  addtlConsent: meta ? '2~1.89.100~dv.5' : '2~1.100~dv.5'
});
const FUERA = [datosTCF({ aplica: false })];

/* ── anuncios.js ─────────────────────────────────────────────────────── */

test('apagado (BLOQUE vacío): no carga nada de Google y el hueco sigue oculto', () => {
  const b = navegador({ tcf: FUERA, guardado: PERMISO_FUERA }).corre(ANUNCIOS);
  assert.equal(b.ctx.vdaAnuncios.activo, false);
  assert.equal(b.ctx.vdaAnuncios.estado, 'apagado');
  assert.equal(b.scripts.length, 0);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle, undefined);
});

test('encendido en una página prohibida (pedidos, formularios, cuentas, descargas): no hace nada', () => {
  for (const ruta of ['/carta/', '/carta/pedido.html', '/sinastria/pedido.html', '/regalo/', '/regalo/canjear/', '/regalo/vale/',
    '/app/', '/calendario-ilustrado/', '/samhain/', '/gracias.html', '/mi-espacio/', '/resumen/', '/resumen/ajustes/',
    '/voluntarias/', '/r/instagram/', '/fb/carta/play/', '/calendario-2027/descarga-norte-4728d25be4/',
    '/samhain/gracias-df60abcc43/', '/borrar-cuenta.html', '/web/', '/tania/', '/privacidad.html', '/terminos.html']) {
    const b = navegador({ ruta, tcf: FUERA, guardado: PERMISO_FUERA }).corre(anunciosEncendido);
    assert.equal(b.ctx.vdaAnuncios.estado, 'pagina-sin-publicidad', ruta);
    assert.equal(b.scripts.length, 0, ruta);
  }
});

test('fuera de Europa y sin permiso: la librería en pausa, no personalizados, sin anuncio', () => {
  const b = navegador({ tcf: FUERA }).corre(anunciosEncendido);
  assert.match(b.scripts[0], /^https:\/\/pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-5060097908715345$/);
  assert.equal(b.scripts[1], '/meta.js', 'sin meta.js en la página, se carga para que la barra pueda preguntar');
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 1);
  assert.equal(b.ctx.adsbygoogle.requestNonPersonalizedAds, 1);
  assert.equal(b.ctx.vdaAnuncios.estado, 'sin-permiso');
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.length, 0);
});

test('fuera de Europa con la publicidad aceptada: un anuncio no personalizado, rotulado «Publicidad»', () => {
  const b = navegador({ tcf: FUERA, guardado: PERMISO_FUERA }).corre(anunciosEncendido);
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

test('fuera de Europa: medir sí pero publicidad no (Elegir) → sin anuncio; y un permiso de antes no basta', () => {
  const soloMedir = navegador({ tcf: FUERA, guardado: { ...PERMISO_FUERA, vda_publicidad: 'no' } }).corre(anunciosEncendido);
  assert.equal(soloMedir.ctx.adsbygoogle.length, 0);
  const viejo = navegador({ tcf: FUERA, guardado: { vda_cookies: 'si', vda_cookies_version: 'meta-google-20261110' } }).corre(anunciosEncendido);
  assert.equal(viejo.ctx.adsbygoogle.length, 0);
});

test('fuera de Europa: aceptar durante la visita pide el anuncio y retirarlo lo para y lo oculta', () => {
  const b = navegador({ tcf: FUERA }).corre(anunciosEncendido);
  for (const [k, v] of Object.entries(PERMISO_FUERA)) b.almacen.set(k, v);
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: { medicion: 'si', publicidad: 'si' } }));
  assert.equal(b.huecos[0].hidden, false);
  assert.equal(b.ctx.adsbygoogle.length, 1);
  // La retirada manda en memoria aunque no se haya podido guardar (lo guardado sigue diciendo «sí»).
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: { medicion: 'no', publicidad: 'no' } }));
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.huecos[0].children.length, 0);
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 1);
  assert.equal(b.ctx.vdaAnuncios.estado, 'permiso-retirado');
});

test('Europa: espera a la respuesta; con consentimiento (finalidad 1 y Google) pide, no personalizados', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'cmpuishown' })] }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.vdaAnuncios.estado, 'esperando-respuesta-al-aviso');
  b.emiteTCF(datosTCF());
  assert.equal(b.huecos[0].hidden, false);
  assert.equal(b.ctx.adsbygoogle.length, 1);
  assert.equal(b.ctx.adsbygoogle.requestNonPersonalizedAds, 1);
});

test('Europa: si dice que no, ningún anuncio (tampoco «limitado»)', () => {
  const b = navegador({ tcf: [datosTCF({ google: false, meta: false, fines: [] })] }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.length, 0);
  assert.equal(b.ctx.vdaAnuncios.estado, 'sin-permiso');
  const sinGoogle = navegador({ tcf: [datosTCF({ google: false })] }).corre(anunciosEncendido);
  assert.equal(sinGoogle.ctx.adsbygoogle.length, 0);
});

test('Europa: si retira el consentimiento después, el anuncio se para y se oculta', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'tcloaded' })] }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, false);
  b.emiteTCF(datosTCF({ google: false, meta: false, fines: [] }));
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 1);
  assert.equal(b.ctx.vdaAnuncios.estado, 'permiso-retirado');
});

test('sin aviso de Google en 4 s no se pide ningún anuncio, aunque haya permiso guardado', async () => {
  const b = navegador({ guardado: PERMISO_FUERA }).corre(anunciosEncendido);
  await espera(120);
  assert.equal(b.ctx.vdaAnuncios.estado, 'sin-aviso-de-google');
  assert.equal(b.ctx.adsbygoogle.length, 0);
  assert.equal(b.huecos[0].hidden, true);
});

test('una sola petición aunque el aviso avise varias veces; sin IntersectionObserver, ninguna', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'tcloaded' }), datosTCF(), datosTCF()] }).corre(anunciosEncendido);
  assert.equal(b.ctx.adsbygoogle.length, 1);
  const c = navegador({ tcf: [datosTCF()], sinObservador: true }).corre(anunciosEncendido);
  assert.equal(c.ctx.adsbygoogle.length, 0);
  assert.equal(c.ctx.vdaAnuncios.estado, 'sin-observador');
});

test('si la página ya tiene meta.js no lo carga otra vez; sin hueco no carga nada', () => {
  const b = navegador({ tcf: FUERA });
  b.ctx.vdaMeta = {};
  b.corre(anunciosEncendido);
  assert.equal(b.scripts.filter(s => s === '/meta.js').length, 0);
  const c = navegador({ hueco: false, tcf: FUERA }).corre(anunciosEncendido);
  assert.equal(c.ctx.vdaAnuncios.estado, 'sin-hueco');
  assert.equal(c.scripts.length, 0);
});

test('B02: un permiso de publicidad sin fecha o de hace más de 24 meses no vale', () => {
  const sinFecha = { ...PERMISO_FUERA }; delete sinFecha.vda_publicidad_fecha;
  const a = navegador({ tcf: FUERA, guardado: sinFecha }).corre(anunciosEncendido);
  assert.equal(a.ctx.adsbygoogle.length, 0);
  const hace25 = new Date(Date.now() - 25 * 30 * 24 * 3600 * 1000).toISOString();
  const b = navegador({ tcf: FUERA, guardado: { ...PERMISO_FUERA, vda_publicidad_fecha: hace25 } }).corre(anunciosEncendido);
  assert.equal(b.ctx.adsbygoogle.length, 0);
});

test('C02: aceptar la medición en el aviso de Google no renueva un permiso de publicidad caducado', () => {
  const hace25 = new Date(Date.now() - 25 * 30 * 24 * 3600 * 1000).toISOString();
  const guardado = { ...PERMISO_FUERA, vda_cookies: 'no', vda_publicidad_fecha: hace25 }; // medición «no» → el aviso la cambia a «sí»
  const m = navegador({ tcf: [datosTCF()], modo: 1, guardado }).corre(metaEncendido);
  assert.equal(m.almacen.get('vda_publicidad_fecha'), hace25, 'la fecha de la publicidad no se toca');
  assert.notEqual(m.almacen.get('vda_cookies_fecha'), AHORA, 'la de la medición sí se renueva');
  const a = navegador({ tcf: FUERA, guardado: Object.fromEntries(m.almacen) }).corre(anunciosEncendido);
  assert.equal(a.ctx.adsbygoogle.length, 0);
});

test('C01: tras «volver a elegir» en Europa, un aviso viejo o el modo de consentimiento pendiente no reactivan la medición', () => {
  const b = navegador({ tcf: [datosTCF()], modo: 0 }).corre(metaEncendido);
  // Meta cargado; Google a la espera de CONSENT_MODE_DATA_READY
  const pendiente = b.ctx.googlefc.callbackQueue[0];
  b.ctx.vdaMeta.olvida();
  assert.equal(b.almacen.has('vda_cookies'), false);
  b.emiteTCF(datosTCF({ estado: 'tcloaded' }));
  assert.equal(b.almacen.has('vda_cookies'), false, 'un tcloaded viejo no vuelve a guardar el permiso');
  b.ctx.googlefc._modo = 1;
  pendiente.CONSENT_MODE_DATA_READY();
  assert.equal(b.scripts.some(s => s.includes('googletagmanager')), false, 'el modo pendiente no carga Google Ads');
  assert.equal(b.ctx.vdaMeta.consentimiento(), null);
  b.emiteTCF(datosTCF({ estado: 'useractioncomplete' }));
  assert.equal(b.almacen.get('vda_cookies'), 'si', 'una respuesta nueva sí vale');
});

test('B01: en Europa, «volver a elegir» para el anuncio al momento; un aviso viejo no lo vuelve a pedir; una respuesta nueva sí', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'tcloaded' })] }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, false);
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: { retirado: true } }));
  assert.equal(b.huecos[0].hidden, true);
  assert.equal(b.ctx.adsbygoogle.pauseAdRequests, 1);
  b.emiteTCF(datosTCF({ estado: 'tcloaded' }));
  assert.equal(b.huecos[0].hidden, true, 'un tcloaded viejo tras retirar no vale');
  b.emiteTCF(datosTCF({ estado: 'useractioncomplete' }));
  assert.equal(b.huecos[0].hidden, false, 'la respuesta nueva al aviso sí');
});

test('B01: fuera de Europa, la retirada manda aunque lo guardado siga diciendo «sí»', () => {
  const b = navegador({ tcf: FUERA, guardado: PERMISO_FUERA }).corre(anunciosEncendido);
  assert.equal(b.huecos[0].hidden, false);
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: { retirado: true } }));
  assert.equal(b.huecos[0].hidden, true);
  b.ctx.document.dispatchEvent(new b.ctx.CustomEvent('vda-cookies', { detail: { medicion: 'no', publicidad: 'si' } }));
  assert.equal(b.huecos[0].hidden, false, 'si vuelve a elegir publicidad, se pide otra vez');
});

test('«volver a elegir» en una página sin aviso (privacidad): en la siguiente con publicidad, en Europa, se abre el aviso y no hay anuncio ni medición hasta una respuesta nueva', () => {
  // 1. En la página de privacidad (sin hueco ni aviso de Google), con un permiso guardado.
  const priv = navegador({ ruta: '/privacidad.html', hueco: false, guardado: PERMISO_FUERA }).corre(metaEncendido);
  priv.ctx.vdaMeta.olvida();
  assert.equal(priv.almacen.get('vda_revocar_aviso'), '1');
  assert.ok(priv.nodos.has('vda-cookies'), 'allí sale nuestra barra');
  const guardado = Object.fromEntries(priv.almacen);
  // 2. Siguiente página con publicidad, en Europa, con la respuesta vieja del aviso (tcloaded, todo sí).
  const meta = navegador({ tcf: [datosTCF({ estado: 'tcloaded' })], modo: 1, guardado }).corre(metaEncendido);
  assert.equal(meta.ctx.fbq, undefined, 'la respuesta vieja no vuelve a activar Meta');
  assert.equal(meta.ctx.googlefc.callbackQueue.length, 1, 'se pide abrir el aviso de Google');
  meta.emiteTCF(datosTCF({ estado: 'useractioncomplete' }));
  assert.ok(typeof meta.ctx.fbq === 'function', 'una respuesta nueva sí vale');
  assert.equal(meta.almacen.has('vda_revocar_aviso'), false, 'y la marca se quita');
  const ads = navegador({ tcf: [datosTCF({ estado: 'tcloaded' })], guardado }).corre(anunciosEncendido);
  assert.equal(ads.ctx.adsbygoogle.length, 0, 'sin anuncio con la respuesta vieja');
  ads.emiteTCF(datosTCF({ estado: 'useractioncomplete' }));
  assert.equal(ads.ctx.adsbygoogle.length, 1, 'con la respuesta nueva, sí');
});

test('la marca de «volver a elegir» no bloquea fuera de Europa: allí decide nuestra barra', () => {
  const b = navegador({ tcf: FUERA, guardado: { ...PERMISO_FUERA, vda_revocar_aviso: '1' } }).corre(anunciosEncendido);
  assert.equal(b.ctx.adsbygoogle.length, 1);
  const m = navegador({ tcf: FUERA, guardado: { ...PERMISO_FUERA, vda_revocar_aviso: '1' } }).corre(metaEncendido);
  assert.equal(m.almacen.has('vda_revocar_aviso'), false);
});

/* ── meta.js con publicidad ──────────────────────────────────────────── */

test('B03: en Europa, una visita nueva con el mismo permiso guardado SÍ carga Meta y Google Ads', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'tcloaded' })], modo: 1, guardado: PERMISO_FUERA }).corre(metaEncendido);
  assert.ok(typeof b.ctx.fbq === 'function');
  assert.ok(b.scripts.some(s => s.includes('googletagmanager')));
});

test('meta.js: «volver a elegir» avisa a anuncios.js con «retirado»', () => {
  const b = navegador({ tcf: FUERA }).corre(metaEncendido);
  const vistos = [];
  b.ctx.document.addEventListener('vda-cookies', ev => vistos.push(ev.detail));
  b.ctx.vdaMeta.acepta();
  b.ctx.vdaMeta.olvida();
  assert.deepEqual(vistos.map(d => [d.publicidad, d.retirado]), [['si', false], [null, true]]);
});


test('meta.js en Europa: nada se carga antes de la respuesta, aunque hubiera un «sí» guardado', () => {
  const b = navegador({ tcf: [datosTCF({ estado: 'cmpuishown' })], modo: 0, guardado: PERMISO_FUERA }).corre(metaEncendido);
  assert.equal(b.ctx.fbq, undefined);
  assert.equal(b.scripts.some(s => s.includes('googletagmanager')), false);
  assert.equal(b.nodos.has('vda-cookies'), false);
});

test('meta.js en Europa: Meta por el consentimiento adicional (89) y Google Ads por el modo de consentimiento', () => {
  const b = navegador({ tcf: [datosTCF()], modo: 1 }).corre(metaEncendido);
  assert.equal(b.nodos.has('vda-cookies'), false);
  assert.equal(b.almacen.get('vda_cookies'), 'si');
  assert.equal(b.almacen.get('vda_cookies_version'), VERSION_ANUNCIOS);
  assert.ok(typeof b.ctx.fbq === 'function');
  assert.ok(b.scripts.some(s => s.includes('googletagmanager.com/gtag/js')));
  assert.equal(b.ctx.vdaMeta.consentimiento(), 'si');

  // Modo de consentimiento denegado para Google aunque el TCF diga 755: Google Ads no se carga.
  const sinModo = navegador({ tcf: [datosTCF()], modo: 2 }).corre(metaEncendido);
  assert.equal(sinModo.almacen.get('vda_cookies'), 'meta');
  assert.equal(sinModo.scripts.some(s => s.includes('googletagmanager')), false);
  assert.equal(sinModo.ctx.vdaMeta.consentimiento(), 'si');

  const soloGoogle = navegador({ tcf: [datosTCF({ meta: false })], modo: 1 }).corre(metaEncendido);
  assert.equal(soloGoogle.almacen.get('vda_cookies'), 'google');
  assert.equal(soloGoogle.ctx.fbq, undefined);
  assert.equal(soloGoogle.ctx.vdaMeta.consentimiento(), 'solo-google');
  soloGoogle.ctx.vdaMeta.track('ViewContent', {});
  assert.equal(soloGoogle.ctx.fbq, undefined);

  const ninguno = navegador({ tcf: [datosTCF({ meta: false, google: false, fines: [] })], modo: 2 }).corre(metaEncendido);
  assert.equal(ninguno.almacen.get('vda_cookies'), 'no');
  assert.equal(ninguno.ctx.fbq, undefined);
  assert.equal(ninguno.nodos.has('vda-cookies'), false);
});

test('meta.js en Europa: si el modo de consentimiento aún no se sabe, espera a CONSENT_MODE_DATA_READY', () => {
  const b = navegador({ tcf: [datosTCF()], modo: 0 }).corre(metaEncendido);
  assert.equal(b.scripts.some(s => s.includes('googletagmanager')), false);
  const cola = b.ctx.googlefc.callbackQueue;
  assert.equal(cola.length, 1);
  b.ctx.googlefc._modo = 1;
  cola[0].CONSENT_MODE_DATA_READY();
  assert.ok(b.scripts.some(s => s.includes('googletagmanager')));
});

test('meta.js fuera de Europa: nuestra barra con tres botones iguales y el panel «Elegir»', () => {
  const b = navegador({ tcf: FUERA }).corre(metaEncendido);
  const barra = b.nodos.get('vda-cookies');
  assert.ok(barra);
  assert.match(barra.innerHTML, /publicidad no personalizada en la web/);
  assert.match(barra.innerHTML, /class="elige"/);
  assert.match(barra.innerHTML, /#vda-cookies \.si,#vda-cookies \.no,#vda-cookies \.elige,#vda-cookies \.guarda\{background:#221A3D/);
  assert.match(barra.innerHTML, /class="op-medicion"/);
  assert.match(barra.innerHTML, /class="op-publi"/);
});

test('meta.js: «Elegir» guarda medición y publicidad por separado, con la fecha', () => {
  const b = navegador({ tcf: FUERA }).corre(metaEncendido);
  b.ctx.vdaMeta.elige({ medicion: false, publicidad: true });
  assert.equal(b.almacen.get('vda_cookies'), 'no');
  assert.equal(b.almacen.get('vda_publicidad'), 'si');
  assert.ok(Date.parse(b.almacen.get('vda_cookies_fecha')) > 0);
  assert.equal(b.ctx.fbq, undefined);
  b.ctx.vdaMeta.elige({ medicion: true, publicidad: false });
  assert.equal(b.almacen.get('vda_cookies'), 'si');
  assert.equal(b.almacen.get('vda_publicidad'), 'no');
  assert.ok(typeof b.ctx.fbq === 'function');
});

test('meta.js: a los 24 meses se vuelve a preguntar', () => {
  const hace25 = new Date(Date.now() - 25 * 30 * 24 * 3600 * 1000).toISOString();
  const b = navegador({ hueco: false, guardado: { ...PERMISO_FUERA, vda_cookies_fecha: hace25 } }).corre(metaEncendido);
  assert.ok(b.nodos.has('vda-cookies'));
  assert.equal(b.ctx.fbq, undefined);
  const reciente = navegador({ hueco: false, guardado: { ...PERMISO_FUERA, vda_cookies_fecha: new Date().toISOString() } }).corre(metaEncendido);
  assert.equal(reciente.nodos.has('vda-cookies'), false);
});

test('meta.js: «volver a elegir» retira todo y, con el aviso de Google, lo abre de nuevo', () => {
  const b = navegador({ tcf: [datosTCF()], modo: 1 }).corre(metaEncendido);
  assert.equal(b.almacen.get('vda_cookies'), 'si');
  b.ctx.vdaMeta.olvida();
  assert.equal(b.almacen.has('vda_cookies'), false);
  assert.equal(b.almacen.has('vda_cookies_fecha'), false);
  assert.equal(b.ctx.googlefc.callbackQueue.length, 1);
  b.ctx.googlefc.callbackQueue[0]();
  assert.equal(b.ctx.googlefc._revocado, true);
});

test('meta.js sin aviso de Google en 4 s: vale lo guardado y nuestra barra', async () => {
  const sinAviso = navegador().corre(metaEncendido);
  assert.equal(sinAviso.nodos.has('vda-cookies'), false);
  await espera(120);
  assert.ok(sinAviso.nodos.has('vda-cookies'));
  const conPermiso = navegador({ guardado: PERMISO_FUERA }).corre(metaEncendido);
  assert.equal(conPermiso.ctx.fbq, undefined);
  await espera(120);
  assert.ok(typeof conPermiso.ctx.fbq === 'function');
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

test('meta.js apagado ignora estados y claves que solo existen con publicidad', () => {
  const b = navegador({ hueco: false, guardado: { vda_cookies: 'meta', vda_cookies_version: VERSION_ANUNCIOS } }).corre(META);
  assert.ok(b.nodos.has('vda-cookies'));
  assert.equal(b.ctx.fbq, undefined);
  assert.doesNotMatch(b.nodos.get('vda-cookies').innerHTML, /Elegir/);
});

/* ── Comprobaciones del repositorio ──────────────────────────────────── */

const CON_PUBLICIDAD = ['index.html', 'sinastria/index.html', 'revolucion/index.html',
  'calendario-2027/index.html', 'yule/index.html', 'rituales/yule/index.html', 'rituales/samhain/index.html',
  'vision-board/index.html'];

function todasLasPaginas(dir = raiz, fuera = []) {
  for (const n of fs.readdirSync(dir, { withFileTypes: true })) {
    if (n.name.startsWith('.') || n.name === 'node_modules' || n.name === 'web' || n.name === 'web-prueba') continue;
    const p = path.join(dir, n.name);
    if (n.isDirectory()) todasLasPaginas(p, fuera);
    else if (n.name.endsWith('.html')) fuera.push(path.relative(raiz, p));
  }
  return fuera;
}

test('las páginas con contenido y sin formularios llevan un hueco oculto y anuncios.js; las demás, nada', () => {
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

test('ninguna página con publicidad tiene un formulario de datos personales o de correo', () => {
  for (const f of CON_PUBLICIDAD) {
    assert.equal(/<input[^>]*type="(email|text|tel|date|time)"/i.test(lee(f)), false, f);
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
