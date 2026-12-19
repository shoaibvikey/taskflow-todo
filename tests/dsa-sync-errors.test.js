import test from 'node:test';
import assert from 'node:assert/strict';
import { dsaSyncErrorMessage } from '../src/dsa-sync-errors.js';

test('identifies a missing function even when browser preflight fails', async () => {
  const message = await dsaSyncErrorMessage(new Error('fetch failed'), 'https://example.supabase.co',
    async url => {
      assert.equal(url, 'https://example.supabase.co/functions/v1/dsa-sync');
      return new Response('', { status: 404 });
    });
  assert.match(message, /Supabase setup/);
});
test('reports session and upstream errors without exposing raw responses', async () => {
  assert.match(await dsaSyncErrorMessage({ context: new Response('', { status: 401 }) }), /Sign in/);
  assert.equal(await dsaSyncErrorMessage({ context: Response.json({ error: 'Profile is private.' }, { status: 502 }) }), 'Profile is private.');
  assert.match(await dsaSyncErrorMessage(new Error(), 'https://example.test', async () => { throw new Error(); }), /connection/);
});
