import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

function versionServiceWorker() {
  let version;
  return {
    name: 'version-taskflow-service-worker',
    generateBundle(_, bundle) {
      const hash = createHash('sha256').update(readFileSync('public/sw.js'));
      for (const name of Object.keys(bundle).sort()) hash.update(name);
      version = hash.digest('hex').slice(0, 12);
    },
    closeBundle() {
      if (!version) return;
      const source = readFileSync('public/sw.js', 'utf8');
      writeFileSync('dist/sw.js', source.replace('taskflow-v5', 'taskflow-v5-' + version));
    },
  };
}

export default defineConfig({ base: './', plugins: [react(), versionServiceWorker()] });
