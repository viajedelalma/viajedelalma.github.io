"""Prueba de compra de la web de Viaje del Alma (sin pagar).

Uso: python3 .github/scripts/prueba_compra.py <carpeta_repo> <carpeta_salida> [puerto]
La corre GitHub Actions en cada PR a main (.github/workflows/prueba-compra.yml): si hay fallos, sale en rojo.
Sirve la carpeta en local y recorre las páginas de compra a varios anchos:
  - desbordes horizontales,
  - casillas (checkbox/radio) visibles de menos de 20 px,
  - botones de compra visibles, de al menos 40 px de alto y no tapados,
  - en la portada: guirnalda de Yule visible, cargada, enlazada a /yule/ y sin saltos de la página.
No pulsa ningún botón de pago. Escribe un JSON y capturas de lo alto de cada página.
"""
import asyncio, json, os, subprocess, sys, time
from playwright.async_api import async_playwright

REPO, OUT = sys.argv[1], sys.argv[2]
os.makedirs(OUT, exist_ok=True)
PUERTO = int(sys.argv[3]) if len(sys.argv) > 3 else 8766
PAGINAS = ['/', '/carta/', '/sinastria/', '/revolucion/', '/regalo/', '/yule/', '/mi-espacio/', '/calendario-2027/', '/app/']
ANCHOS = [360, 390, 768, 1280]

MEDIR = r"""
() => {
  const vis = el => { const r = el.getBoundingClientRect(); const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && !el.closest('[hidden]'); };
  const out = {};
  out.desborde = document.scrollingElement.scrollWidth - window.innerWidth;
  out.casillas = [...document.querySelectorAll('input[type=checkbox],input[type=radio]')]
    .filter(vis).map(el => { const r = el.getBoundingClientRect();
      return { id: el.id || el.name || '', w: Math.round(r.width), h: Math.round(r.height) }; });
  const re = /comprar|pagar|pedir|regal|elegir|quiero|consegu|descargar la gu/i;
  out.botones = [...document.querySelectorAll('a,button,input[type=submit]')].filter(vis)
    .filter(el => re.test((el.innerText || el.value || '').trim()))
    .map(el => { const r = el.getBoundingClientRect();
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      let tapado = null;
      if (cy >= 0 && cy <= window.innerHeight) { const top = document.elementFromPoint(cx, cy);
        tapado = !(top && (top === el || el.contains(top) || top.contains(el))); }
      return { txt: (el.innerText || el.value || '').trim().slice(0, 40), w: Math.round(r.width), h: Math.round(r.height), tapado }; });
  const g = document.getElementById('guirnaldaYule');
  if (g) { const img = g.querySelector('img'); const r = g.getBoundingClientRect();
    out.guirnalda = { visible: vis(g), href: g.getAttribute('href'), cargada: !!(img && img.complete && img.naturalWidth > 0),
      ancho: Math.round(r.width), alto: Math.round(r.height), arriba: Math.round(r.top), etiqueta: g.getAttribute('aria-label'),
      fuente: img ? img.currentSrc.replace(location.origin, '') : null }; }
  out.saltos = (window.__cls || 0);
  return out;
}
"""
CLS = """
window.__cls = 0;
try { new PerformanceObserver(l => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__cls += e.value; })
  .observe({ type: 'layout-shift', buffered: true }); } catch (e) {}
"""

async def main():
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(PUERTO), '--bind', '127.0.0.1'],
                           cwd=REPO, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1.5)
    res, fallos = {}, []
    try:
        async with async_playwright() as p:
            proxy = os.environ.get('PRUEBA_PROXY')  # solo en el entorno de Luna; en GitHub Actions no hace falta
            b = await p.chromium.launch(proxy={'server': proxy, 'bypass': '127.0.0.1,localhost'} if proxy else None)
            for w in ANCHOS:
                ctx = await b.new_context(viewport={'width': w, 'height': 860}, device_scale_factor=1)
                await ctx.add_init_script(CLS)
                pg = await ctx.new_page()
                for ruta in PAGINAS:
                    await pg.goto(f'http://127.0.0.1:{PUERTO}{ruta}', wait_until='load')
                    await pg.wait_for_timeout(1200)
                    # Como una clienta: elige en el aviso de cookies («Solo lo necesario») antes de seguir.
                    try:
                        await pg.get_by_role('button', name='Solo lo necesario').click(timeout=1500)
                        await pg.wait_for_timeout(300)
                    except Exception:
                        pass
                    m = await pg.evaluate(MEDIR)
                    clave = f'{ruta} @{w}'
                    res[clave] = m
                    if m['desborde'] > 1: fallos.append(f'{clave}: desborde de {m["desborde"]} px')
                    for c in m['casillas']:
                        if min(c['w'], c['h']) < 20: fallos.append(f'{clave}: casilla {c["id"]} de {c["w"]}×{c["h"]} px')
                    for bt in m['botones']:
                        if bt['h'] < 40: fallos.append(f'{clave}: botón «{bt["txt"]}» de {bt["h"]} px de alto')
                        if bt['tapado']: fallos.append(f'{clave}: botón «{bt["txt"]}» tapado')
                    if ruta == '/':
                        g = m.get('guirnalda')
                        if g is not None and g['visible'] and (not g['cargada'] or g['href'] != '/yule/'):
                            fallos.append(f'{clave}: guirnalda sin imagen o con enlace raro ({g})')
                        if m['saltos'] > 0.1: fallos.append(f'{clave}: la página salta (CLS {m["saltos"]:.3f})')
                        await pg.screenshot(path=f'{OUT}/portada_{w}.png')
                await ctx.close()
            await b.close()
    finally:
        srv.terminate()
    json.dump({'fallos': fallos, 'medidas': res}, open(f'{OUT}/prueba_compra.json', 'w'), ensure_ascii=False, indent=1)
    print(f'{len(fallos)} fallos')
    for f in fallos: print(' -', f)
    return len(fallos)

sys.exit(1 if asyncio.run(main()) else 0)
