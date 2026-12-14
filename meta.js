/* ═══════════════════════════════════════════════════════════════════════
   Medición de Meta y Google Ads con consentimiento (10-nov-2026).
   Se conserva la API vdaMeta de las páginas. Purchase solo lo llaman los
   recorridos que ya verifican el pago con el servidor. Google recibe el
   importe confirmado y un ID irreversible, nunca el código de pago.
   El consentimiento antiguo de Meta NO autoriza cargar Google.

   Hace dos cosas:
   1. Pinta una barra de cookies la primera vez o cuando el permiso de Meta
      es anterior a la incorporación de Google. Aceptar y rechazar cuestan
      lo mismo (un toque). La decisión y su versión se guardan en localStorage.
   2. Solo con permiso carga las etiquetas. Meta conserva sus eventos y
      Google recibe Purchase como conversión, con consentimiento nuevo y
      sin personalización de anuncios. GoatCounter sigue independiente.

   ARREGLO DEL 22-sep-2026 — la barra ya no puede tapar un botón:
   a) RESERVA HUECO. Mientras la barra está visible, añade al final del
      documento un hueco de su alto real (#vda-hueco, medido con
      ResizeObserver) y publica ese alto en --vda-barra-alto. No depende
      de que nadie acepte ni rechace nada.
   b) BARRA COMPACTA en pantallas ≤560 px. Medido a 390 px de ancho:
      /carta/ pasa de 150 px a 95 px; /carta/pedido.html de 205 px a 127 px.
   c) BOTONES CON width:auto. El CSS de pedido.html los estiraba a 125 px
      y por eso allí la barra era 55 px más alta que en /carta/.
   d) Si la página tiene su propia barra fija abajo (.barra de /carta/, la
      de «Quiero mi informe»), se sube por encima de esta mientras se
      pregunta, en vez de quedar sepultada debajo.

   Uso en una página:
   <script src="/meta.js" defer></script>
   ... vdaMeta.track('InitiateCheckout', { value: 24.99, currency: 'EUR' });
   ... vdaMeta.track('Purchase', { value: 1, currency: 'EUR' }, { eventID: 'cs_live_…' });

   El ID del píxel se pega abajo en PIXEL_ID (Administrador de eventos de
   Meta › Conjuntos de datos). Mientras esté vacío, la barra no aparece y no
   se carga nada.

   PUBLICIDAD EN LA WEB (AdSense, preparado el 14-dic-2026, APAGADO):
   CON_ANUNCIOS se pone a true el mismo día que anuncios.js recibe su BLOQUE.
   Con él encendido:
   - La versión del permiso cambia: quien aceptó antes ve la barra otra vez,
     porque ahora también pregunta por la publicidad de la web.
   - En las páginas con hueco de publicidad (aside.vda-publi), si la
     visitante está en Europa, el aviso certificado de Google (TCF) es la
     única pregunta: de su respuesta sale el permiso de Meta (proveedor 89
     del «consentimiento adicional») y el de Google Ads (proveedor 755),
     siempre con las finalidades 1 (guardar en el dispositivo) y 7 (medir
     los anuncios). Nuestra barra no aparece. La decisión se guarda para las
     páginas sin publicidad (pedidos, gracias), que no cargan el aviso.
   - Fuera de Europa, o sin aviso de Google, todo sigue como antes con
     nuestra barra, que avisa de la publicidad.
   Con CON_ANUNCIOS en false este archivo se comporta exactamente como el
   del 10-nov (lo comprueba tests/measurement.test.cjs).
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  const PIXEL_ID = '3307782956074811'; // Administrador de eventos › «Viaje del Alma web»
  const CON_ANUNCIOS = false;          // se enciende con BLOQUE de anuncios.js
  const CLAVE = 'vda_cookies';         // 'si' | 'no' | 'meta' | 'google' (estas dos, solo desde el aviso de Google)
  const VERSION = CON_ANUNCIOS ? 'meta-google-anuncios-20261214' : 'meta-google-20261110';
  const CLAVE_VERSION = 'vda_cookies_version';
  const CLAVE_PUBLI = 'vda_publicidad';     // 'si' | 'no': publicidad de la web fuera de Europa (solo con CON_ANUNCIOS)
  const CLAVE_FECHA = 'vda_cookies_fecha';  // cuándo eligió la medición (solo con CON_ANUNCIOS)
  const CLAVE_FECHA_PUBLI = 'vda_publicidad_fecha'; // cuándo eligió la publicidad EN NUESTRA BARRA (solo con CON_ANUNCIOS)
  const CLAVE_REVOCAR = 'vda_revocar_aviso';  // '1': «volver a elegir» sin aviso de Google en la página; se abre en la siguiente con publicidad
  const VIDA_PERMISO_MS = 730 * 24 * 3600 * 1000; // la AEPD recomienda volver a preguntar como mucho a los 24 meses
  const ESPERA_AVISO_MS = 4000;        // igual que anuncios.js
  const TCF_GOOGLE = 755;              // Google Advertising Products en la lista de IAB
  const AC_META = 89;                  // Meta en la lista de «consentimiento adicional» de Google
  // Fragmento de la acción existente «Compra», leído en Google Ads el 10-nov.
  const GOOGLE_ID = 'AW-18490350522';
  const GOOGLE_COMPRA = GOOGLE_ID + '/gEiICLOQn44dELq38fBE';
  let estado = null;
  try { estado = localStorage.getItem(CLAVE); } catch (e) { /* sin almacenamiento: se pregunta cada vez */ }
  const VALIDOS = CON_ANUNCIOS ? ['si', 'no', 'meta', 'google'] : ['si', 'no'];
  if (VALIDOS.indexOf(estado) === -1) estado = null;
  let version = null;
  try { version = localStorage.getItem(CLAVE_VERSION); } catch (e) {}
  let publi = null;
  if (CON_ANUNCIOS) {
    let fecha = null, fechaPubli = null;
    try {
      publi = localStorage.getItem(CLAVE_PUBLI);
      fecha = localStorage.getItem(CLAVE_FECHA);
      fechaPubli = localStorage.getItem(CLAVE_FECHA_PUBLI);
    } catch (e) {}
    if (publi !== 'si' && publi !== 'no') publi = null;
    // Pasados 24 meses desde que eligió, se vuelve a preguntar (cada permiso con su fecha).
    const cuando = Date.parse(fecha || '');
    if (estado !== null && cuando > 0 && Date.now() - cuando > VIDA_PERMISO_MS) estado = null;
    const cuandoPubli = Date.parse(fechaPubli || '');
    if (!(cuandoPubli > 0) || Date.now() - cuandoPubli > VIDA_PERMISO_MS) publi = null;
  }
  const cola = [];
  const comprasGoogle = new Map();
  const enviadasGoogle = new Set();
  let googleCargado = false;
  let vigilante = null; // ResizeObserver que mantiene el hueco al alto de la barra
  let avisoGoogle = false; // true cuando el aviso certificado de Google (TCF) manda en esta página
  let retirado = false;    // «volver a elegir»: no vale ninguna respuesta vieja del aviso
  let revocarPendiente = false;
  if (CON_ANUNCIOS) { try { revocarPendiente = localStorage.getItem(CLAVE_REVOCAR) === '1'; } catch (e) {} }
  if (revocarPendiente) retirado = true;

  function permiteGoogle() { return (estado === 'si' || estado === 'google') && version === VERSION; }
  function permiteMeta() { return estado === 'si' || estado === 'meta'; }
  function urlMedicion(valor, clic) {
    try {
      const u = new URL(valor);
      const limpia = new URL(u.origin + u.pathname);
      // Solo identificadores publicitarios. Nunca correos, códigos de regalo,
      // dedicatorias, session_id, búsquedas ni fragmentos de la URL.
      if (clic) ['gclid', 'gbraid', 'wbraid'].forEach(k => {
        const v = u.searchParams.get(k);
        if (v && /^[A-Za-z0-9_-]{1,512}$/.test(v)) limpia.searchParams.set(k, v);
      });
      return limpia.href;
    } catch (e) { return ''; }
  }
  function cargaGoogle() {
    if (!permiteGoogle()) return;
    if (googleCargado) {
      window.gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied', analytics_storage: 'denied' });
      vaciaComprasGoogle();
      return;
    }
    window.dataLayer = window.dataLayer || [];
    window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
    window.gtag('consent', 'default', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
    window.gtag('set', 'ads_data_redaction', true);
    window.gtag('set', 'allow_ad_personalization_signals', false);
    window.gtag('consent', 'update', { ad_storage: 'granted', ad_user_data: 'granted', ad_personalization: 'denied', analytics_storage: 'denied' });
    window.gtag('js', new Date());
    window.gtag('config', GOOGLE_ID, {
      send_page_view: false,
      allow_google_signals: false,
      allow_ad_personalization_signals: false,
      page_location: urlMedicion(location.href, true),
      page_referrer: urlMedicion(document.referrer, false),
      page_title: 'Viaje del Alma'
    });
    googleCargado = true;
    const s = document.createElement('script');
    s.async = true;
    s.src = 'https://www.googletagmanager.com/gtag/js?id=' + GOOGLE_ID;
    document.head.appendChild(s);
    vaciaComprasGoogle();
  }
  function compraGoogle(datos, opciones) {
    if (estado === 'no' || estado === 'meta') return;
    const id = opciones && opciones.eventID;
    const valor = datos && datos.value;
    const moneda = datos && datos.currency;
    // Ni pruebas de Stripe, ni regalos a cero, ni visitas/clics son ventas.
    if (typeof id !== 'string' || !/^cs_live_[A-Za-z0-9]{10,200}$/.test(id) ||
        typeof valor !== 'number' || !Number.isFinite(valor) || valor <= 0 ||
        typeof moneda !== 'string' || !/^[A-Z]{3}$/.test(moneda)) return;
    comprasGoogle.set(id, { value: valor, currency: moneda });
    vaciaComprasGoogle();
  }
  function vaciaComprasGoogle() {
    if (!permiteGoogle() || !googleCargado || !window.crypto || !crypto.subtle) return;
    comprasGoogle.forEach((datos, id) => {
      comprasGoogle.delete(id);
      crypto.subtle.digest('SHA-256', new TextEncoder().encode(id)).then(buffer => {
        // 64 caracteres estables por pedido. Google deduplica también si se
        // vuelve a abrir la página en otro navegador. No se guarda el pago aquí.
        const transaccion = Array.from(new Uint8Array(buffer), n => n.toString(16).padStart(2, '0')).join('');
        if (!permiteGoogle() || enviadasGoogle.has(transaccion)) return;
        enviadasGoogle.add(transaccion);
        window.gtag('event', 'conversion', {
          send_to: GOOGLE_COMPRA,
          value: datos.value,
          currency: datos.currency,
          transaction_id: transaccion
        });
      }).catch(function () {});
    });
  }
  function revocaMedicion() {
    revocaMeta();
    revocaGoogle();
  }
  // Borra solo las cookies publicitarias propias de este sitio que casan con el patrón.
  function borraCookies(patron) {
    const dominios = ['', location.hostname, '.' + location.hostname];
    if (location.hostname.endsWith('.viajedelalma.app')) dominios.push('viajedelalma.app', '.viajedelalma.app');
    document.cookie.split(';').forEach(par => {
      const nombre = par.trim().split('=')[0];
      if (!patron.test(nombre)) return;
      dominios.forEach(d => { document.cookie = nombre + '=; Max-Age=0; path=/' + (d ? '; domain=' + d : ''); });
    });
  }
  function revocaMeta() {
    cola.length = 0;
    if (window.fbq) window.fbq('consent', 'revoke');
    borraCookies(/^(_fbp|_fbc)$/);
  }
  function revocaGoogle() {
    comprasGoogle.clear();
    if (googleCargado) window.gtag('consent', 'update', { ad_storage: 'denied', ad_user_data: 'denied', ad_personalization: 'denied', analytics_storage: 'denied' });
    borraCookies(/^_gcl_[A-Za-z0-9_]+$/);
  }

  function cargaPixel() {
    if (!PIXEL_ID || window.fbq) return;
    /* Fragmento oficial de Meta, tal cual. */
    !function (f, b, e, v, n, t, s) {
      if (f.fbq) return; n = f.fbq = function () { n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments); };
      if (!f._fbq) f._fbq = n; n.push = n; n.loaded = !0; n.version = '2.0'; n.queue = [];
      t = b.createElement(e); t.async = !0; t.src = v; s = b.getElementsByTagName(e)[0]; s.parentNode.insertBefore(t, s);
    }(window, document, 'script', 'https://connect.facebook.net/en_US/fbevents.js');
    window.fbq('init', PIXEL_ID);
    window.fbq('track', 'PageView');
    cola.splice(0).forEach(a => window.fbq.apply(null, a));
  }

  window.vdaMeta = {
    /* Eventos estándar de Meta: ViewContent, InitiateCheckout, Purchase, Lead… */
    track(evento, datos, opciones) {
      if (!PIXEL_ID || estado === 'no') return;
      if (evento === 'Purchase') compraGoogle(datos, opciones);
      if (estado === 'google') return; // el aviso de Google dijo no a Meta
      /* opciones (24-sep): { eventID: '…' }. Meta lo usa para no contar dos
         veces el mismo evento. Va como tercer argumento de fbq. */
      const args = opciones ? ['track', evento, datos || {}, opciones] : ['track', evento, datos || {}];
      if (permiteMeta() && window.fbq) window.fbq.apply(null, args);
      else cola.push(args); // se manda si acepta después
    },
    /* 24-sep: 'si' | 'no' | null (aún no ha contestado). Para que una página
       decida si merece la pena preparar un evento. Es el permiso de META
       (gracias.html lo usa para el aviso a Meta desde el servidor): con el
       aviso de Google, «solo Meta» da 'si' y «solo Google» da 'solo-google',
       que las páginas tratan como pendiente (no avisan a Meta, sí miden en
       Google). */
    consentimiento() {
      if (estado === 'meta') return 'si';
      if (estado === 'google') return 'solo-google';
      return estado;
    },
    acepta() {
      estado = 'si'; version = VERSION; if (CON_ANUNCIOS) publi = 'si'; guarda(true); quitaBarra();
      if (window.fbq) {
        window.fbq('consent', 'grant');
        cola.splice(0).forEach(a => window.fbq.apply(null, a));
      } else cargaPixel();
      cargaGoogle();
      avisaAnuncios();
    },
    rechaza() { estado = 'no'; version = VERSION; if (CON_ANUNCIOS) publi = 'no'; guarda(true); quitaBarra(); revocaMedicion(); avisaAnuncios(); },
    /* «Elegir» de la barra (solo con CON_ANUNCIOS): medición y publicidad por separado. */
    elige(opciones) {
      if (!CON_ANUNCIOS) return;
      const medicion = !!(opciones && opciones.medicion);
      publi = opciones && opciones.publicidad ? 'si' : 'no';
      estado = medicion ? 'si' : 'no'; version = VERSION; guarda(true); quitaBarra();
      if (medicion) {
        if (window.fbq) { window.fbq('consent', 'grant'); cola.splice(0).forEach(a => window.fbq.apply(null, a)); }
        else cargaPixel();
        cargaGoogle();
      } else revocaMedicion();
      avisaAnuncios();
    },
    /* Para el enlace «Cambiar mis cookies» de la política de privacidad.
       Retira antes todo el permiso; si en esta visita manda el aviso de
       Google, se vuelve a abrir ese aviso; si no, nuestra barra. */
    olvida() {
      try {
        localStorage.removeItem(CLAVE); localStorage.removeItem(CLAVE_VERSION);
        if (CON_ANUNCIOS) { localStorage.removeItem(CLAVE_PUBLI); localStorage.removeItem(CLAVE_FECHA); localStorage.removeItem(CLAVE_FECHA_PUBLI); }
      } catch (e) {}
      estado = null; version = null; publi = null; revocaMedicion();
      if (CON_ANUNCIOS) { retirado = true; ultimoAviso = null; }
      avisaAnuncios(true);
      if (avisoGoogle && abreAvisoGoogle()) return;
      // Sin aviso de Google en esta página (privacidad, pedidos): se abrirá en la siguiente que lo tenga.
      if (CON_ANUNCIOS) { try { localStorage.setItem(CLAVE_REVOCAR, '1'); } catch (e) {} }
      pintaBarra();
    },
  };
  /* conPubli: solo cuando la visitante elige en NUESTRA barra; el aviso de
     Google nunca escribe ni renueva el permiso de publicidad. */
  function guarda(conPubli) {
    try {
      localStorage.setItem(CLAVE, estado); localStorage.setItem(CLAVE_VERSION, version);
      if (CON_ANUNCIOS) {
        const ahora = new Date().toISOString();
        localStorage.setItem(CLAVE_FECHA, ahora);
        if (conPubli && publi) { localStorage.setItem(CLAVE_PUBLI, publi); localStorage.setItem(CLAVE_FECHA_PUBLI, ahora); }
      }
    } catch (e) {}
  }

  /* anuncios.js escucha este evento. Lleva la decisión en memoria (no depende
     de que se haya podido guardar) y, al retirar el permiso, «retirado». */
  function avisaAnuncios(retirado) {
    if (!CON_ANUNCIOS) return;
    try {
      document.dispatchEvent(new CustomEvent('vda-cookies', {
        detail: { medicion: estado, publicidad: publi, version: version, retirado: !!retirado }
      }));
    } catch (e) {}
  }

  /* ── Aviso certificado de Google (TCF), solo con CON_ANUNCIOS ──────────── */
  function paginaConAnuncios() {
    try { return !!document.querySelector('aside.vda-publi'); } catch (e) { return false; }
  }
  // «Consentimiento adicional» de Google: "2~1.89.100~dv.5.6" → consentidos 1, 89 y 100.
  function consienteAdicional(ac, id) {
    if (typeof ac !== 'string') return false;
    const partes = ac.split('~');
    if (partes[0] !== '2' && partes[0] !== '1') return false;
    return (partes[1] || '').split('.').indexOf(String(id)) !== -1;
  }
  function consiente(mapa, n) { return !!(mapa && mapa[n] === true); }
  /* Google Ads, con las señales oficiales del modo de consentimiento del
     aviso de Google (ad_storage y ad_user_data). null = aún no se saben. */
  function googleSegunAviso() {
    try {
      const fc = window.googlefc;
      if (!fc || typeof fc.getGoogleConsentModeValues !== 'function') return null;
      const v = fc.getGoogleConsentModeValues();
      const E = fc.ConsentModePurposeStatusEnum || { UNKNOWN: 0, GRANTED: 1 };
      if (!v || v.adStoragePurposeConsentStatus === E.UNKNOWN || v.adUserDataPurposeConsentStatus === E.UNKNOWN) return null;
      return v.adStoragePurposeConsentStatus === E.GRANTED && v.adUserDataPurposeConsentStatus === E.GRANTED;
    } catch (e) { return null; }
  }
  let esperaModo = false;
  let ultimoAviso = null;
  function esperaModoConsentimiento() {
    if (esperaModo) return;
    esperaModo = true;
    try {
      window.googlefc = window.googlefc || {};
      window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
      window.googlefc.callbackQueue.push({ CONSENT_MODE_DATA_READY: function () { esperaModo = false; if (ultimoAviso && !retirado) aplicaAvisoGoogle(ultimoAviso); } });
    } catch (e) {}
  }
  function aplicaAvisoGoogle(datos) {
    ultimoAviso = datos;
    const fin1y7 = consiente(datos.purpose && datos.purpose.consents, 1) && consiente(datos.purpose && datos.purpose.consents, 7);
    let google = googleSegunAviso();
    if (google === null) { esperaModoConsentimiento(); google = false; } // mientras no se sabe, Google Ads no se carga
    const meta = fin1y7 && consienteAdicional(datos.addtlConsent, AC_META);
    const nuevo = meta && google ? 'si' : meta ? 'meta' : google ? 'google' : 'no';
    quitaBarra();
    // Si coincide con lo guardado no se vuelve a escribir, pero SÍ se aplica
    // en esta página (en una visita nueva las etiquetas aún no están cargadas).
    const cambia = !(nuevo === estado && version === VERSION);
    if (cambia) {
      estado = nuevo; version = VERSION; guarda();
      if (!meta) revocaMeta();
      if (!google) revocaGoogle();
    }
    if (meta) {
      if (window.fbq) { window.fbq('consent', 'grant'); cola.splice(0).forEach(a => window.fbq.apply(null, a)); }
      else cargaPixel();
    }
    if (google) cargaGoogle();
    if (cambia) avisaAnuncios();
  }
  function quitaMarcaRevocar() {
    if (!revocarPendiente) return;
    revocarPendiente = false;
    try { localStorage.removeItem(CLAVE_REVOCAR); } catch (e) {}
  }
  function abreAvisoGoogle() {
    try {
      window.googlefc = window.googlefc || {};
      window.googlefc.callbackQueue = window.googlefc.callbackQueue || [];
      window.googlefc.callbackQueue.push(function () { window.googlefc.showRevocationMessage(); });
      return true;
    } catch (e) { return false; }
  }
  /* Espera al aviso de Google. Llama a sinAviso() si no hay aviso (fuera de
     Europa, bloqueador o página sin publicidad) y no vuelve a llamarlo. */
  function escuchaAvisoGoogle(sinAviso) {
    let resuelto = false;
    const fuera = function () { if (resuelto) return; resuelto = true; sinAviso(); };
    const inicio = Date.now();
    (function busca() {
      if (typeof window.__tcfapi === 'function') {
        window.__tcfapi('addEventListener', 2, function (datos, ok) {
          if (!ok || !datos) return;
          if (datos.gdprApplies === false) { quitaMarcaRevocar(); fuera(); return; }
          if (datos.gdprApplies !== true) return;
          const primera = !avisoGoogle;
          resuelto = true; avisoGoogle = true;
          quitaBarra();
          // «Volver a elegir» pendiente de otra página: se abre aquí el aviso de Google, una vez.
          if (primera && revocarPendiente) abreAvisoGoogle();
          // Tras «volver a elegir», solo vale una respuesta NUEVA (useractioncomplete).
          if (retirado && datos.eventStatus !== 'useractioncomplete') return;
          if (datos.eventStatus === 'useractioncomplete') { retirado = false; quitaMarcaRevocar(); }
          if (datos.eventStatus === 'tcloaded' || datos.eventStatus === 'useractioncomplete') aplicaAvisoGoogle(datos);
        });
        return;
      }
      if (Date.now() - inicio >= ESPERA_AVISO_MS) { fuera(); return; }
      setTimeout(busca, 100);
    })();
  }

  function quitaBarra() {
    const b = document.getElementById('vda-cookies'); if (b) b.remove();
    const h = document.getElementById('vda-hueco'); if (h) h.remove();
    if (vigilante) { vigilante.disconnect(); vigilante = null; }
    document.documentElement.style.removeProperty('--vda-barra-alto');
  }

  /* Hueco al final del documento, del alto real de la barra: garantiza que
     siempre se puede desplazar hasta ver el último botón de la página. */
  function reservaHueco(b) {
    let hueco = document.getElementById('vda-hueco');
    if (!hueco) {
      hueco = document.createElement('div');
      hueco.id = 'vda-hueco';
      hueco.setAttribute('aria-hidden', 'true');
      hueco.style.cssText = 'margin:0;padding:0;border:0;flex:none;height:0';
      document.body.appendChild(hueco);
    }
    const mide = function () {
      const alto = Math.ceil(b.getBoundingClientRect().height);
      hueco.style.height = alto + 'px';
      document.documentElement.style.setProperty('--vda-barra-alto', alto + 'px');
    };
    mide();
    if (window.ResizeObserver) { vigilante = new ResizeObserver(mide); vigilante.observe(b); }
    else { window.addEventListener('resize', mide); }
    /* Karla llega de Google Fonts: al cargar, el texto puede cambiar de líneas. */
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(mide).catch(function () {});
  }

  function pintaBarra() {
    if (document.getElementById('vda-cookies')) return;
    const b = document.createElement('div');
    b.id = 'vda-cookies';
    b.setAttribute('role', 'dialog');
    b.setAttribute('aria-label', 'Cookies');
    b.innerHTML =
      '<style>' +
      '#vda-cookies{position:fixed;left:0;right:0;bottom:0;z-index:9999;background:#14102A;color:#EDE7DC;' +
      'border-top:1px solid rgba(201,168,76,.35);box-shadow:0 -8px 30px rgba(0,0,0,.45);' +
      'font:15px/1.5 Karla,"Helvetica Neue",Arial,sans-serif;padding:14px 18px calc(14px + env(safe-area-inset-bottom))}' +
      '#vda-cookies .in{max-width:760px;margin:0 auto;display:flex;flex-wrap:wrap;gap:10px 18px;align-items:center;justify-content:space-between}' +
      '#vda-cookies p{margin:0;flex:1 1 320px;color:#C9BFDD}' +
      '#vda-cookies a{color:#E8D9A0}' +
      '#vda-cookies .b{display:flex;gap:8px;flex:0 0 auto}' +
      '#vda-cookies button{cursor:pointer;border-radius:9px;padding:10px 16px;font:inherit;font-weight:700;' +
      'width:auto;flex:0 0 auto;border:1px solid rgba(201,168,76,.45)}' +
      '#vda-cookies .si{background:linear-gradient(180deg,#E8D9A0,#C9A84C);color:#2A2004;border-color:transparent}' +
      '#vda-cookies .no{background:transparent;color:#EDE7DC}' +
      /* la barra fija propia de la página (la de «Quiero mi informe») se sube */
      'body .barra{bottom:var(--vda-barra-alto,0px)}' +
      '@media (max-width:560px){' +
      '#vda-cookies{font-size:13px;line-height:1.35;padding:9px 12px calc(9px + env(safe-area-inset-bottom))}' +
      '#vda-cookies .in{gap:6px 10px}' +
      '#vda-cookies p{flex:1 1 180px}' +
      '#vda-cookies button{padding:8px 11px;font-size:13px}}' +
      (CON_ANUNCIOS
        /* Con publicidad (AEPD): los tres botones con el mismo peso y un panel para elegir por finalidades. */
        ? '#vda-cookies .si,#vda-cookies .no,#vda-cookies .elige,#vda-cookies .guarda{background:#221A3D;color:#EDE7DC;border:1px solid rgba(201,168,76,.75)}' +
          /* !important: movil.css pone dos columnas a la barra en el móvil. */
          '#vda-cookies .b{flex:1 1 100%;display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr))!important;gap:8px}' +
          '#vda-cookies .b button{width:100%;min-width:0;line-height:1.25}' +
          '#vda-cookies .panel{flex:1 1 100%;display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;margin-top:4px}' +
          '#vda-cookies .panel[hidden]{display:none}' +
          '#vda-cookies label{display:flex;gap:8px;align-items:flex-start;color:#EDE7DC;flex:1 1 260px}' +
          '#vda-cookies input{margin-top:3px;accent-color:#C9A84C}'
        : '') +
      '</style>' +
      (CON_ANUNCIOS
        // Texto con publicidad: aprobado por Gemma (lun 14-dic-2026, 16:27), versión tras la revisión de Aina.
        ? '<div class="in"><p>Usamos cookies de Meta y Google para medir los anuncios y las compras, ' +
          'y de Google para mostrar publicidad no personalizada en la web. Sin ellas la web funciona igual y no verás publicidad. ' +
          '<a href="/privacidad.html#cookies">Más información</a>.</p>' +
          '<div class="b"><button type="button" class="no">Solo lo necesario</button>' +
          '<button type="button" class="elige" aria-expanded="false">Elegir</button>' +
          '<button type="button" class="si">Aceptar</button></div>' +
          '<div class="panel" hidden>' +
          '<label><input type="checkbox" class="op-medicion"> Medir los anuncios y las compras (Meta y Google Ads)</label>' +
          '<label><input type="checkbox" class="op-publi"> Publicidad no personalizada en la web (Google AdSense)</label>' +
          '<button type="button" class="guarda">Guardar mi elección</button></div></div>'
        : '<div class="in"><p>Usamos cookies de Meta y Google para medir los anuncios y las compras. ' +
          'Sin ellas la web funciona igual. <a href="/privacidad.html#cookies">Más información</a>.</p>' +
          '<div class="b"><button type="button" class="no">Solo lo necesario</button>' +
          '<button type="button" class="si">Aceptar</button></div></div>');
    b.querySelector('.si').addEventListener('click', window.vdaMeta.acepta);
    b.querySelector('.no').addEventListener('click', window.vdaMeta.rechaza);
    if (CON_ANUNCIOS) {
      const panel = b.querySelector('.panel'), elige = b.querySelector('.elige');
      elige.addEventListener('click', function () {
        panel.hidden = !panel.hidden;
        elige.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
      });
      b.querySelector('.guarda').addEventListener('click', function () {
        window.vdaMeta.elige({
          medicion: !!b.querySelector('.op-medicion').checked,
          publicidad: !!b.querySelector('.op-publi').checked
        });
      });
    }
    document.body.appendChild(b);
    reservaHueco(b);
  }

  if (!PIXEL_ID) return; // sin ID no hay nada que preguntar
  const aplicaGuardado = function () {
    if (permiteMeta()) cargaPixel();
    if (permiteGoogle()) cargaGoogle();
  };
  /* Hay que preguntar si no ha contestado, o si su permiso es de una versión
     anterior. Un «no» vale siempre. 'meta' y 'google' solo salen del aviso de
     Google y llevan siempre la versión vigente. */
  const preguntar = estado !== 'no' && !(version === VERSION && (estado === 'si' || estado === 'meta' || estado === 'google'));
  const pinta = function () {
    if (!preguntar) return;
    if (document.body) pintaBarra();
    else document.addEventListener('DOMContentLoaded', pintaBarra, { once: true });
  };
  /* En las páginas con publicidad no se carga NADA hasta saber si manda el
     aviso de Google (Europa) o nuestra barra (fuera de Europa, o sin aviso
     en 4 s: bloqueador o fallo; entonces vale lo guardado y nuestra barra). */
  if (CON_ANUNCIOS && paginaConAnuncios()) escuchaAvisoGoogle(function () { aplicaGuardado(); pinta(); });
  else { aplicaGuardado(); pinta(); }
})();
