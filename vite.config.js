import { cpSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

// Supabase project address and public key, shared by the shop, the admin panel and api/p
const sb = () => JSON.parse(readFileSync(resolve(import.meta.dirname, 'sb.config.json'), 'utf8'));

let root;
let outDir;

export default defineConfig({
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        admin: resolve(import.meta.dirname, 'admin/index.html')
      }
    }
  },
  plugins: [{
    name: 'supabase-config',
    transformIndexHtml(html) {
      const c = sb();
      return html.replace('__SB_URL__', c.url).replace('__SB_KEY__', c.key);
    }
  }, {
    name: 'copy-product-images',
    configResolved(config) {
      root = config.root;
      outDir = resolve(config.root, config.build.outDir);
    },
    writeBundle() {
      cpSync(resolve(root, 'img'), resolve(outDir, 'img'), { recursive: true });
    }
  }]
});
