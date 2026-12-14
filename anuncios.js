/* ═══════════════════════════════════════════════════════════════════════
   Publicidad de Google AdSense en la web (paso 2, preparado el 14-dic-2026).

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
        visible que «Dar el consentimiento», y Meta (proveedor 89) en la
        lista de socios publicitarios, para que una sola pregunta sirva
        también para el píxel de Meta y la etiqueta de Google Ads.
     4. AdSense › Anuncios › Por sitio: anuncios automáticos DESACTIVADOS.
        Solo van los bloques que ponemos nosotras, lejos de las compras.

   Qué hace cuando está encendido:
   - Solo en páginas con contenido que llevan el hueco. Aunque alguien
     cargue este archivo en una página de pago, descarga, cuenta, baja,
     redirección o formulario con datos personales, no hace nada (lista
     NUNCA de abajo).
   - Carga adsbygoogle.js con las peticiones de anuncios en pausa.
   - Europa (EEE, Reino Unido y Suiza): decide el aviso de Google (TCF).
     Cuando la visitante contesta, se piden los anuncios; si no da el
     consentimiento, Google solo puede servir anuncios limitados, sin
     cookies publicitarias.
   - Fuera de Europa, o si el aviso de Google no aparece (bloqueador): solo
     hay anuncios si la visitante pulsó «Aceptar» en nuestra barra de
     cookies. Con «Solo lo necesario» o sin contestar, no se pide ningún
     anuncio y el hueco sigue oculto. Fuera de Europa se piden anuncios no
     personalizados, como la etiqueta de Google Ads de meta.js. En las
     páginas que no cargaban meta.js (artículos, términos, tablero, guía
     de Yule) se carga aquí, para que la barra pueda preguntar.
   - Cada hueco lleva el rótulo «Publicidad». Mientras un anuncio está en
     pantalla se esconde la barra fija de compra (.barra) para que nunca
     quede encima del anuncio ni pegada a él.
   ═══════════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var CLIENTE = 'ca-pub-5060097908715345';      // la misma cuenta que ads.txt y la app
  var BLOQUE = '';                              // data-ad-slot de «Web · contenido». Vacío = apagado.
  var VERSION_COOKIES = 'meta-google-anuncios-20261214'; // igual que meta.js con CON_ANUNCIOS
  var ESPERA_AVISO_MS = 4000;                   // lo que se espera al aviso de Google antes de seguir sin él

  /* Rutas que nunca llevan publicidad (Google no la admite en páginas sin
     contenido ni de fin de recorrido, y no queremos código de anuncios
     donde se escriben datos personales o se ve un código de regalo). */
  var NUNCA = [
    /\/gracias(\.html|\/|-)/, /\/pedido\.html$/, /^\/mi-espacio\//, /^\/resumen\//,
    /^\/regalo\/(canjear|vale|gracias)\//, /^\/voluntarias\//, /^\/borrar-cuenta/,
    /^\/r\//, /^\/fb\//, /\/descarga-/, /^\/web\//, /^\/web-prueba\//, /^\/404/, /^\/tania\//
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
  var aviso = null; // null = sin saber; true = Europa con aviso de Google; false = sin aviso

  function marca(estado) { window.vdaAnuncios.estado = estado; }

  function cola() {
    window.adsbygoogle = window.adsbygoogle || [];
    return window.adsbygoogle;
  }

  function cargaLibreria() {
    var c = cola();
    c.pauseAdRequests = 1; // nada se pide hasta que haya permiso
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
      /* Mientras un anuncio se ve, la barra fija de compra se esconde. */
      'html.vda-publi-en-pantalla .barra{visibility:hidden!important;pointer-events:none!important}';
    document.head.appendChild(st);
  }

  function preparaHuecos() {
    var lista = document.querySelectorAll('aside.vda-publi');
    for (var i = 0; i < lista.length && i < 1; i++) huecos.push(lista[i]); // uno por página
  }

  function vigilaPantalla() {
    if (!window.IntersectionObserver) return;
    var visibles = new Set();
    var io = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) visibles.add(e.target); else visibles.delete(e.target);
      });
      document.documentElement.classList.toggle('vda-publi-en-pantalla', visibles.size > 0);
    }, { rootMargin: '120px 0px 120px 0px' });
    huecos.forEach(function (h) { io.observe(h); });
  }

  /* Rellena los huecos y reanuda las peticiones. Una sola vez. */
  function pide(noPersonalizados) {
    if (pedidos || !huecos.length) return;
    pedidos = true;
    var c = cola();
    if (noPersonalizados) c.requestNonPersonalizedAds = 1;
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
    marca(noPersonalizados ? 'pedidos-no-personalizados' : 'pedidos-segun-aviso-de-google');
  }

  function permisoPropio() {
    var estado = null, version = null;
    try { estado = localStorage.getItem('vda_cookies'); version = localStorage.getItem('vda_cookies_version'); } catch (e) {}
    return (estado === 'si' || estado === 'google') && version === VERSION_COOKIES;
  }

  /* Fuera de Europa: solo con el «Aceptar» de nuestra barra. */
  function sinAvisoDeGoogle() {
    if (aviso !== null) return;
    aviso = false;
    if (permisoPropio()) { pide(true); return; }
    marca('sin-permiso');
    document.addEventListener('vda-cookies', function () {
      if (permisoPropio()) pide(true);
    });
  }

  /* Europa: el aviso certificado de Google decide (TCF). */
  function escuchaAviso() {
    var inicio = Date.now();
    (function busca() {
      if (typeof window.__tcfapi === 'function') {
        window.__tcfapi('addEventListener', 2, function (datos, ok) {
          if (!ok || !datos) return;
          if (datos.gdprApplies === false) { sinAvisoDeGoogle(); return; }
          if (datos.gdprApplies !== true) return;
          aviso = true;
          if (datos.eventStatus === 'tcloaded' || datos.eventStatus === 'useractioncomplete') pide(false);
          else marca('esperando-respuesta-al-aviso');
        });
        return;
      }
      if (Date.now() - inicio >= ESPERA_AVISO_MS) { sinAvisoDeGoogle(); return; }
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
