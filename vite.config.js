import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, extname, resolve } from 'node:path';
import { defineConfig } from 'vite';

let root;
let outDir;

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// One small page per product (/p/<photo name>/). WhatsApp reads its og:image and shows
// the product photo in the order message; a person who taps it lands on the product.
function writeProductPages() {
  const html = readFileSync(resolve(root, 'index.html'), 'utf8');
  const site = html.match(/var SITE_URL = '([^']+)'/)[1];
  const products = new Function(`return ${html.match(/var PRODUCTS = (\[[\s\S]*?\n\]);/)[1]}`)();

  for (const p of products) {
    const slug = basename(p.img, extname(p.img));
    const jpg = `img/wa/${slug}.jpg`;
    const image = `${site}/${existsSync(resolve(root, jpg)) ? jpg : p.img}`;
    const price = p.price == null ? 'Consultar precio' : 'RD$' + p.price.toLocaleString('es-DO');
    const desc = `${price}. ${p.desc}`;
    const dir = resolve(outDir, 'p', slug);
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, 'index.html'), `<!DOCTYPE html>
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
<meta property="og:url" content="${site}/p/${slug}/">
<meta property="og:image" content="${image}">
<meta name="twitter:card" content="summary_large_image">
<script>location.replace('/?producto=${slug}')</script>
</head>
<body>
<h1>${esc(p.name)}</h1>
<img src="${image}" alt="${esc(p.name)}" width="600" height="600" style="max-width:100%;height:auto">
<p>${esc(desc)}</p>
<a href="/">Ver la tienda</a>
</body>
</html>
`);
  }
}

export default defineConfig({
  plugins: [{
    name: 'copy-product-images',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      cpSync(resolve(root, 'img'), resolve(outDir, 'img'), { recursive: true });
      writeProductPages();
    }
  }]
});
