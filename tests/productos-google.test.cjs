// node --test tests/productos-google.test.cjs — sin red ni paquetes externos.
// El archivo de productos para Google Merchant Center (productos-google.xml) tiene que decir lo mismo
// que cada página: mismo precio, misma dirección, imagen que existe y sin el calendario gratis.
// Si Google ve un precio distinto en la ficha y en la página, retira el producto de Shopping.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const raiz = path.join(__dirname, '..');
const feed = fs.readFileSync(path.join(raiz, 'productos-google.xml'), 'utf8');
const items = [...feed.matchAll(/<item>([\s\S]*?)<\/item>/g)].map(m => {
  const campo = n => (m[1].match(new RegExp(`<g:${n}>([\\s\\S]*?)</g:${n}>`)) || [])[1];
  return { id: campo('id'), link: campo('link'), price: campo('price'), image: campo('image_link'),
           availability: campo('availability'), brand: campo('brand') };
});

function producto(link) {
  const ruta = link.replace('https://viajedelalma.app/', '');
  const html = fs.readFileSync(path.join(raiz, ruta, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    const d = JSON.parse(m[1]);
    if (d['@type'] === 'Product') return d;
  }
  throw new Error(`sin datos Product en ${ruta}`);
}

test('el archivo tiene los seis productos de pago y ninguno repetido', () => {
  assert.deepEqual(items.map(i => i.id).sort(),
    ['VDA-CAL-2027', 'VDA-CARTA', 'VDA-REGALO', 'VDA-REVOLUCION', 'VDA-SINASTRIA', 'VDA-YULE']);
  assert.ok(!feed.includes('calendario-ilustrado'), 'el calendario ilustrado es gratis: no va a Shopping');
});

for (const item of items) {
  test(`${item.id}: precio, dirección e imagen iguales que en su página`, () => {
    const d = producto(item.link);
    assert.equal(item.price, `${d.offers.price} ${d.offers.priceCurrency}`);
    assert.equal(item.link, d.offers.url);
    assert.equal(item.availability, 'in_stock');
    assert.equal(item.brand, 'Viaje del Alma');
    const imagenes = [].concat(d.image);
    assert.equal(imagenes[0], item.image, 'la primera imagen de la página es la de la tienda');
    assert.ok(fs.existsSync(path.join(raiz, item.image.replace('https://viajedelalma.app/', '').split('?')[0])), 'la imagen existe');
    assert.ok(d.offers.shippingDetails && d.offers.hasMerchantReturnPolicy, 'la página dice envío y devoluciones');
    assert.equal(d.offers.shippingDetails.shippingRate.value, '0');
  });
}

test('la guía de Yule caduca en Shopping cuando se cierra su venta', () => {
  const yule = feed.match(/<item>(?:(?!<\/item>)[\s\S])*VDA-YULE[\s\S]*?<\/item>/)[0];
  assert.match(yule, /<g:expiration_date>2027-01-07T00:00:00\+01:00<\/g:expiration_date>/);
});

test('solo la carta de regalo se puede devolver (14 días sin canjear), como dicen los Términos', () => {
  const regalo = producto('https://viajedelalma.app/regalo/');
  assert.equal(regalo.offers.hasMerchantReturnPolicy.merchantReturnDays, 14);
  for (const link of ['carta/', 'revolucion/', 'sinastria/', 'calendario-2027/', 'yule/']) {
    const d = producto('https://viajedelalma.app/' + link);
    assert.equal(d.offers.hasMerchantReturnPolicy.returnPolicyCategory, 'https://schema.org/MerchantReturnNotPermitted');
  }
  assert.match(feed, /<g:id>VDA-REGALO<\/g:id>[\s\S]*?<g:return_policy_label>regalo<\/g:return_policy_label>/);
});

test('toda página con datos Product (también las gratis) dice envío y devoluciones', () => {
  // Search Console no deja validar los avisos de «Fichas de comerciantes» si una sola página
  // con Product no los tiene (9-dic-2026: lo bloqueó calendario-ilustrado/, que es gratis).
  const paginas = [];
  const recorre = dir => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) recorre(p);
      else if (e.name.endsWith('.html')) paginas.push(p);
    }
  };
  recorre(raiz);
  let conProduct = 0;
  for (const p of paginas) {
    const html = fs.readFileSync(p, 'utf8');
    for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
      const d = JSON.parse(m[1]);
      if (d['@type'] !== 'Product') continue;
      conProduct++;
      const rel = path.relative(raiz, p);
      assert.ok(d.offers && d.offers.shippingDetails, `${rel}: falta shippingDetails`);
      assert.ok(d.offers.hasMerchantReturnPolicy, `${rel}: falta hasMerchantReturnPolicy`);
    }
  }
  assert.ok(conProduct >= 7, `solo ${conProduct} páginas con Product`);
});
