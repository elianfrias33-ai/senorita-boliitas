// /p/<product>/ : a small page per product. WhatsApp reads its og:image and shows the
// product photo in the order message; a person who taps it lands on that product in the shop.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const cfg = require('../../sb.config.json');
// the first catalogue, used while the database is not set up or cannot be reached
const first = require('../_products.json');

const SITE = 'https://senorita-boliitas.vercel.app';
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const abs = (u) => (/^https?:\/\//.test(u) ? u : `${SITE}/${String(u).replace(/^\//, '')}`);

export default async function handler(req, res) {
  const slug = String(req.query.slug || '').toLowerCase();
  if (!/^[a-z0-9-]{1,80}$/.test(slug)) return res.redirect(302, '/');

  let p = null, reached = false;
  if (/^https:\/\//.test(cfg.url || '') && cfg.key) try {
    const r = await fetch(`${cfg.url}/rest/v1/products?select=name,price,descr,img,wa_img&visible=eq.true&slug=eq.${slug}&limit=1`, { headers: { apikey: cfg.key } });
    if (r.ok) { reached = true; p = (await r.json())[0] || null }
  } catch (e) { /* fall through to the shop */ }
  if (!p && !reached) p = first.find((x) => x.slug === slug) || null;
  if (!p) return res.redirect(302, `/?producto=${slug}`);

  const price = p.price == null ? 'Consultar precio' : 'RD$' + Number(p.price).toLocaleString('es-DO');
  const desc = `${price}. ${p.descr}`;
  const image = abs(p.wa_img || p.img);
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'public, s-maxage=60, stale-while-revalidate=600');
  res.status(200).send(`<!DOCTYPE html>
<html lang="es" prefix="og: https://ogp.me/ns#">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(p.name)} | Señorita Boliitas</title>
<meta name="description" content="${esc(desc)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Señorita Boliitas">
<meta property="og:title" content="${esc(p.name)}">
<meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${SITE}/p/${slug}/">
<meta property="og:image" content="${esc(image)}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace('/?producto=${slug}')</script>
</head>
<body>
<h1>${esc(p.name)}</h1>
<img src="${esc(image)}" alt="${esc(p.name)}" width="600" height="600" style="max-width:100%;height:auto">
<p>${esc(desc)}</p>
<a href="/?producto=${slug}">Ver en la tienda</a>
</body>
</html>
`);
}
