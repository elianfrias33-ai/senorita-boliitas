import { cpSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vite';

let root;
let outDir;

export default defineConfig({
  plugins: [{
    name: 'copy-product-images',
    configResolved(config) {
      root = config.root;
      outDir = config.build.outDir;
    },
    writeBundle() {
      cpSync(resolve(root, 'img'), resolve(outDir, 'img'), { recursive: true });
    }
  }]
});
