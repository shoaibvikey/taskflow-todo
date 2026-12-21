import test from 'node:test';
import assert from 'node:assert/strict';
import { libraryKey, musicRequest, readPlaylists, timerAction, uniqueTracks } from '../src/music-library.js';
import { makeTimer } from '../src/workspace-tools.js';

test('music searches send only the submitted terms to music-search', () => {
  assert.deepEqual(musicRequest('  ambient piano  '), { endpoint: 'music-search', body: { query: 'ambient piano' } });
  for (const input of ['', 'x'.repeat(121), 'https://youtube.com.evil.test/watch?v=abcdefghijk',
    'https://music.youtube.com/watch?v=bad', 'https://youtu.be/', 'ftp://youtube.com/watch?v=abcdefghijk']) {
    assert.throws(() => musicRequest(input));
  }
});

test('music links share the existing importer and strip tracking and radio mixes', () => {
  for (const url of ['music.youtube.com/watch?v=abcdefghijk&list=RDabcdefghijk&si=test',
    'https://youtu.be/abcdefghijk?t=10', 'https://www.youtube.com/live/abcdefghijk']) {
    assert.deepEqual(musicRequest(url), { endpoint: 'youtube-import', body: { url: 'https://www.youtube.com/watch?v=abcdefghijk' } });
  }
  assert.deepEqual(musicRequest('https://music.youtube.com/playlist?list=PL1234567890&si=abc'),
    { endpoint: 'youtube-import', body: { url: 'https://www.youtube.com/playlist?list=PL1234567890' } });
});

test('queues keep first occurrence order and reject invalid tracks', () => {
  const a = { id: 'abc_efghijk', title: 'Rain' };
  const b = { id: 'lmnopqrstu-', title: 'Jazz' };
  assert.deepEqual(uniqueTracks([null, a, { id: 'bad', title: 'Skip' }, b, { ...a, title: 'Duplicate' }]), [a, b]);
});

test('saved playlists are scoped by account and stale metadata is discarded', () => {
  assert.notEqual(libraryKey('one'), libraryKey('two'));
  const now = Date.now();
  const fresh = { id: 'abcdefghijk', title: 'Rain', fetchedAt: now };
  const old = { id: 'lmnopqrstuv', title: 'Old', fetchedAt: now - 31 * 86400000 };
  const lists = readPlaylists(JSON.stringify([{}, { name: 'Study', tracks: [fresh, old] }]), now);
  assert.deepEqual(lists, [{ name: 'Study', tracks: [fresh, {id: old.id, title: 'YouTube · ' + old.id}] }]);
  assert.deepEqual(readPlaylists(null), []);
});

test('only focus starts trigger playback, pauses, resets and breaks stop it', () => {
  const idle = makeTimer();
  const running = { ...idle, endsAt: 12345 };
  const paused = { ...running, remainingMs: 10000, endsAt: null };
  const rest = makeTimer('break', 5);
  assert.equal(timerAction(idle, running), 'resume');
  assert.equal(timerAction(running, running), undefined);
  assert.equal(timerAction(running, paused), 'pause');
  assert.equal(timerAction(paused, running), 'resume');
  assert.equal(timerAction(paused, idle), 'pause');
  assert.equal(timerAction(running, rest), 'pause');
  assert.equal(timerAction(rest, { ...rest, endsAt: 6789 }), undefined);
  assert.equal(timerAction(rest, idle), 'pause');
});
