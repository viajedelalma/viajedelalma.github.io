/* ═══════════════════════════════════════════════════════════════════════
   Publicidad de Google AdSense en la web (paso 2, preparado el 14-dic-2026;
   arreglos de la revisión de Aina REV-1412-ADSENSE el mismo día).

   APAGADO mientras BLOQUE esté vacío: no carga nada de Google, no enseña
   nada y deja los huecos <aside class="vda-publi" hidden> ocultos. Así se
   puede fusionar sin cambiar la web. Se enciende el día que Google apruebe
   el sitio, con estos pasos (en este orden):
     1. AdSense › Anuncios › Por bloque de anuncios › Anuncios de display,
        «Web · contenido», adaptable. Copiar su data-ad-slot en BLOQUE.
     2. En meta.js poner CON_ANUNCIOS = true (los tests comprueban que van
        juntos: BLOQUE con número y CON_ANUNCIOS apagado no pasa).
     3. AdSense › Privacidad y mensajes › Reglamentos europeos: mensaje de
        Google (CMP certificada TCF) con «No dar el consentimiento» igual de
        visible que «Dar el consentimiento», Meta (proveedor 89) en la lista
        de socios publicitarios y el MODO DE CONSENTIMIENTO de Google
        activado (meta.js lo lee para la etiqueta de Google Ads).
     4. AdSense › Anuncios › Por sitio: anuncios automáticos DESACTIVADOS.
        Solo van los bloques que ponemos nosotras, lejos de las compras.

   Qué hace cuando está encendido:
   - Solo en páginas con contenido que llevan el hueco y no tienen
     formularios. Aunque alguien cargue este archivo en una página de pago,
     descarga, cuenta, baja, redirección o con formulario de datos
     personales, no hace nada (lista NUNCA de abajo).
   - Carga adsbygoogle.js con las peticiones de anuncios en pausa y pide
     SIEMPRE anuncios no personalizados (nada de publicidad según
     creencias o intereses).
   - Europa (EEE, Reino Unido y Suiza): decide el aviso de Google (TCF).
     Solo hay anuncio si la visitante da el consentimiento a la finalidad 1
     (guardar en el dispositivo) y a Google (proveedor 755). Si dice que no,
     no se pide ningún anuncio, tampoco «limitado».
   - Fuera de Europa: solo hay anuncios si la visitante aceptó la
     publicidad en nuestra barra («Aceptar» o «Elegir» › Publicidad).
   - Si el aviso de Google no aparece en 4 s (bloqueador, fallo), no se
     pide ningún anuncio: no sabemos dónde está la visitante.
   - Si se retira el permiso (en el aviso de Google o en nuestra barra), se
     pausan las peticiones y el hueco se vacía y se oculta en ese momento.
   - Cada hueco lleva el rótulo «Publicidad». Mientras un anuncio está en
     pantalla se esconden la barra fija de compra (.barra) y el botón de
     música (.musica). Sin IntersectionObserver no se pide ningún anuncio.
   - En las páginas que no cargaban meta.js (artículos, términos, tablero,
     guía de Yule) se carga aquí, para que la barra pueda preguntar.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CLIENTE = 'ca-pub-5060097908715345';      // la misma cuenta que ads.txt y la app
  var BLOQUE = '';                              // data-ad-slot de «Web · contenido». Vacío = apagado.
  var VERSION_COOKIES = 'meta-google-anuncios-20261214'; // igual que meta.js con CON_ANUNCIOS
  var ESPERA_AVISO_MS = 4000;                   // lo que se espera al aviso de Google
  var TCF_GOOGLE = 755;                         // Google Advertising Products en la lista de IAB
  var VIDA_PERMISO_MS = 730 * 24 * 3600 * 1000; // como meta.js: a los 24 meses el permiso caduca

  /* Rutas que nunca llevan publicidad: sin contenido o fin de recorrido
     (Google no la admite), páginas legales (privacidad y términos: Aina lo
     recomendó y Gemma dijo sí el 14-dic 16:27), con formularios de datos
     personales o correo (lo dice nuestra política de privacidad) o con un
     código en la página. */
  var NUNCA = [
    /\/gracias(\.html|\/|-)/, /\/pedido\.html$/, /^\/mi-espacio\//, /^\/resumen\//,
    /^\/regalo\//, /^\/carta\//, /^\/app\//, /^\/calendario-ilustrado\//, /^\/samhain\//,
    /^\/voluntarias\//, /^\/borrar-cuenta/, /^\/privacidad/, /^\/terminos/, /^\/r\//, /^\/fb\//, /\/descarga-/,
    /^\/web\//, /^\/web-prueba\//, /^\/404/, /^\/tania\//
  ];

  var activo = /^[0-9]{6,12}$/.test(BLOQUE);
  var ruta = '/';
  try { ruta = location.pathname || '/'; } catch (e) {}
  var prohibida = NUNCA.some(function (r) { return r.test(ruta); });

  window.vdaAnuncios = {
    activo: activo && !prohibida,
    version: VERSION_COOKIES,
    /* Para los tests y para mirar en la consola qué ha pasado. */
    estado: !activo ? 'apagado' : prohibida ? 'pagina-sin-publicidad' : 'esperando'
  };
  if (!activo || prohibida) return;

  var huecos = [];
  var pedidos = false;
  var region = null;      // null = sin saber; 'europa' (aviso de Google) · 'fuera' · 'sin-aviso'
  var retirado = false;   // retirada explícita: manda sobre lo guardado y sobre avisos viejos
  // «Volver a elegir» en una página sin aviso de Google (p. ej. privacidad) deja esta marca:
  // hasta una respuesta NUEVA al aviso de Google no hay anuncios.
  try { if (localStorage.getItem('vda_revocar_aviso') === '1') retirado = true; } catch (e) {}
  var publiEnMemoria = null; // la última decisión de nuestra barra en esta visita ('si' | 'no' | null)

  function marca(estado) { window.vdaAnuncios.estado = estado; }

  function cola() {
    window.adsbygoogle = window.adsbygoogle || [];
    return window.adsbygoogle;
  }

  function cargaLibreria() {
    var c = cola();
    c.pauseAdRequests = 1;            // nada se pide hasta que haya permiso
    c.requestNonPersonalizedAds = 1;  // nunca personalizados
    var s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + CLIENTE;
    document.head.appendChild(s);
  }

  function estilos() {
    var st = document.createElement('style');
    st.id = 'vda-publi-estilos';
    st.textContent =
      /* position + z-index: por encima de los fondos fijos de estrellas y niebla (.cielo, #estrellas). */
      '.vda-publi{display:block;position:relative;z-index:2;clear:both;max-width:760px;margin:56px auto;padding:14px 16px 10px;' +
      'border-top:1px solid rgba(201,168,76,.25);border-bottom:1px solid rgba(201,168,76,.25);text-align:center}' +
      '.vda-publi[hidden]{display:none}' +
      '.vda-publi-etiqueta{margin:0 0 8px;font:12px/1.4 Karla,"Helvetica Neue",Arial,sans-serif;' +
      'letter-spacing:.14em;text-transform:uppercase;color:rgba(237,231,220,.62)}' +
      '.vda-publi ins.adsbygoogle{display:block;min-height:50px}' +
      /* Mientras un anuncio se ve, la barra fija de compra y el botón de música se esconden. */
      'html.vda-publi-en-pantalla .barra,html.vda-publi-en-pantalla .musica{visibility:hidden!important;pointer-events:none!important}';
    document.head.appendChild(st);
  }

  function preparaHuecos() {
    var lista = document.querySelectorAll('aside.vda-publi');
    for (var i = 0; i < lista.length && i < 1; i++) huecos.push(lista[i]); // uno por página
  }

  var vigilante = null;
  function vigilaPantalla() {
    if (vigilante) return;
    var visibles = new Set();
    vigilante = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) visibles.add(e.target); else visibles.delete(e.target);
      });
      document.documentElement.classList.toggle('vda-publi-en-pantalla', visibles.size > 0);
    }, { rootMargin: '120px 0px 120px 0px' });
    huecos.forEach(function (h) { vigilante.observe(h); });
  }

  /* Rellena los huecos y reanuda las peticiones. */
  function pide() {
    if (pedidos || !huecos.length) return;
    if (!window.IntersectionObserver) { marca('sin-observador'); return; }
    pedidos = true;
    var c = cola();
    c.requestNonPersonalizedAds = 1;
    huecos.forEach(function (h) {
      h.innerHTML = '';
      var p = document.createElement('p');
      p.className = 'vda-publi-etiqueta';
      p.textContent = 'Publicidad';
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.setAttribute('data-ad-client', CLIENTE);
      ins.setAttribute('data-ad-slot', BLOQUE);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      h.appendChild(p);
      h.appendChild(ins);
      h.hidden = false;
      c.push({});
    });
    vigilaPantalla();
    c.pauseAdRequests = 0;
    marca(region === 'europa' ? 'pedidos-con-aviso-de-google' : 'pedidos-con-nuestra-barra');
  }

  /* Retirada del permiso: no se piden más anuncios y el hueco se vacía. */
  function para(motivo) {
    var c = cola();
    c.pauseAdRequests = 1;
    huecos.forEach(function (h) { h.innerHTML = ''; h.hidden = true; });
    document.documentElement.classList.remove('vda-publi-en-pantalla');
    pedidos = false;
    marca(motivo);
  }

  /* Permiso de publicidad de nuestra barra: lo de esta visita manda; si no,
     lo guardado, siempre con la versión vigente y su propia fecha válida de
     menos de 24 meses (sin fecha, no vale). El aviso de Google nunca la
     escribe ni la renueva. */
  function permisoPropio() {
    if (retirado) return false;
    if (publiEnMemoria !== null) return publiEnMemoria === 'si';
    var publi = null, version = null, fecha = null;
    try {
      publi = localStorage.getItem('vda_publicidad');
      version = localStorage.getItem('vda_cookies_version');
      fecha = localStorage.getItem('vda_publicidad_fecha'); // solo la escribe una elección en nuestra barra
    } catch (e) {}
    var cuando = Date.parse(fecha || '');
    return publi === 'si' && version === VERSION_COOKIES && cuando > 0 && Date.now() - cuando <= VIDA_PERMISO_MS;
  }

  /* Lo que decide nuestra barra (o «volver a elegir») en esta visita, en
     cualquier región. Una retirada para el anuncio al momento, también en
     Europa mientras se vuelve a contestar al aviso de Google. */
  document.addEventListener('vda-cookies', function (ev) {
    var d = (ev && ev.detail) || {};
    if (d.retirado) {
      retirado = true; publiEnMemoria = null;
      if (pedidos) para('permiso-retirado'); else marca('sin-permiso');
      return;
    }
    if (d.publicidad === 'si' || d.publicidad === 'no') { retirado = false; publiEnMemoria = d.publicidad; }
    if (region !== 'fuera') return; // en Europa decide el aviso de Google
    if (permisoPropio()) pide(); else if (pedidos) para('permiso-retirado'); else marca('sin-permiso');
  });

  /* Fuera de Europa: solo con el permiso de publicidad de nuestra barra. */
  function fueraDeEuropa() {
    region = 'fuera';
    // La marca de «volver a elegir» es para el aviso de Google; fuera de Europa
    // la retirada ya borró el permiso de nuestra barra.
    retirado = false;
    if (permisoPropio()) pide(); else marca('sin-permiso');
  }

  function consiente(mapa, n) { return !!(mapa && mapa[n] === true); }

  /* Europa: el aviso certificado de Google decide (TCF). */
  function escuchaAviso() {
    var inicio = Date.now();
    (function busca() {
      if (typeof window.__tcfapi === 'function') {
        window.__tcfapi('addEventListener', 2, function (datos, ok) {
          if (!ok || !datos || region === 'fuera' || region === 'sin-aviso') return;
          if (datos.gdprApplies === false) { fueraDeEuropa(); return; }
          if (datos.gdprApplies !== true) return;
          region = 'europa';
          if (datos.eventStatus !== 'tcloaded' && datos.eventStatus !== 'useractioncomplete') {
            if (!pedidos) marca('esperando-respuesta-al-aviso');
            return;
          }
          if (retirado && datos.eventStatus !== 'useractioncomplete') return; // aviso viejo tras retirar: no vale
          if (datos.eventStatus === 'useractioncomplete') retirado = false;
          var permitido = consiente(datos.purpose && datos.purpose.consents, 1) &&
                          consiente(datos.vendor && datos.vendor.consents, TCF_GOOGLE);
          if (permitido) pide();
          else if (pedidos) para('permiso-retirado');
          else marca('sin-permiso');
        });
        return;
      }
      if (Date.now() - inicio >= ESPERA_AVISO_MS) { region = 'sin-aviso'; marca('sin-aviso-de-google'); return; }
      setTimeout(busca, 100);
    })();
  }

  /* Sin meta.js no hay barra de cookies, y fuera de Europa nadie podría dar
     permiso en esta página (artículos, términos, tablero, guía de Yule). */
  function aseguraBarra() {
    if (window.vdaMeta || document.querySelector('script[src^="/meta.js"]')) return;
    var s = document.createElement('script');
    s.src = '/meta.js';
    s.async = true;
    document.head.appendChild(s);
  }

  function arranca() {
    preparaHuecos();
    if (!huecos.length) { marca('sin-hueco'); return; }
    estilos();
    cargaLibreria();
    aseguraBarra();
    escuchaAviso();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', arranca, { once: true });
  else arranca();
})();
