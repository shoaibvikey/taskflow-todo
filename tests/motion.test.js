import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

test('navigation animations are keyed to view changes and respect reduced motion', async () => {
  const [app, css] = await Promise.all([
    readFile(new URL('../src/main.jsx', import.meta.url), 'utf8'),
    readFile(new URL('../src/motion.css', import.meta.url), 'utf8'),
  ]);
  assert.match(app, /key=\{view\} className="content workspace-content list-content page-enter"/);
  assert.match(css, /@keyframes taskflow-page-in/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)[\s\S]*animation: none/);
  assert.match(css, /@media \(hover: hover\) and \(pointer: fine\)/);
});
