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

function productionSecurityPolicy() {
  const policy = [
    "default-src 'self'", "base-uri 'self'", "object-src 'none'",
    "script-src 'self' https://www.youtube.com https://s.ytimg.com",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https://i.ytimg.com https://img.youtube.com https://*.googleusercontent.com",
    "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://www.youtube.com",
    "frame-src https://www.youtube-nocookie.com https://www.youtube.com",
    "worker-src 'self'", "form-action 'self' https://*.supabase.co https://accounts.google.com"
  ].join('; ');
  return {
    name: 'taskflow-production-security-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler() {
        return [{tag:'meta',attrs:{'http-equiv':'Content-Security-Policy',content:policy},injectTo:'head-prepend'},
          {tag:'meta',attrs:{name:'referrer',content:'strict-origin-when-cross-origin'},injectTo:'head-prepend'}];
      }
    }
  };
}

export default defineConfig({ base: './', plugins: [react(), versionServiceWorker(), productionSecurityPolicy()] });
