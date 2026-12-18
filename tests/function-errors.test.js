import test from 'node:test';
import assert from 'node:assert/strict';
import { importErrorMessage } from '../src/function-errors.js';

test('explains missing YouTube configuration', async () => {
  const error = { context: Response.json({ error: 'YouTube API is not configured.' }, { status: 503 }) };
  assert.match(await importErrorMessage(error), /YOUTUBE_API_KEY/);
});

test('surfaces safe function errors and handles gateway responses', async () => {
  assert.equal(await importErrorMessage({ context: Response.json({ error: 'Playlist not found or not public.' }, { status: 404 }) }), 'Playlist not found or not public.');
  assert.match(await importErrorMessage({ context: new Response('Unauthorized', { status: 401 }) }), /Sign in again/);
  assert.match(await importErrorMessage(new Error('network')), /connection/);
});
