import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { readFile } from 'node:fs/promises';

let server, skeleton;
before(async () => {
  server = await createServer({ server: { middlewareMode: true }, appType: 'custom' });
  skeleton = await server.ssrLoadModule('/src/loading-skeleton.jsx');
});
after(async () => { await server?.close(); });

test('workspace views select appropriate loading placeholders', () => {
  const { skeletonForView } = skeleton;
  for (const [view, variant] of [
    ['all','tasks'], ['project:work','tasks'], ['calendar','calendar'],
    ['habits','cards'], ['courses','cards'], ['dsa','coding'],
    ['focus','dashboard'], ['schedule','dashboard'], ['analytics','dashboard'], ['reminders','dashboard'],
  ]) assert.equal(skeletonForView(view), variant);
});

test('each placeholder announces loading once and hides decorative shapes', () => {
  for (const variant of ['tasks','cards','coding','calendar','dashboard','rows','media']) {
    const html = renderToStaticMarkup(React.createElement(skeleton.LoadingSkeleton, { variant, label: 'Loading content' }));
    assert.equal((html.match(/role="status"/g) || []).length, 1);
    assert.match(html, /aria-label="Loading content"/);
    assert.match(html, /aria-hidden="true"/);
    assert.doesNotMatch(html, /<button|<input/);
  }
});

test('shimmer respects reduced motion in app and initial HTML', async () => {
  const css = await readFile(new URL('../src/loading-skeleton.css', import.meta.url), 'utf8');
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /\.skeleton-bone::after\s*\{\s*animation:\s*none/);
  assert.match(html, /prefers-reduced-motion:\s*reduce/);
});
