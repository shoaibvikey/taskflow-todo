import test from 'node:test';
import assert from 'node:assert/strict';
import { dsaActivitySeries, emptyDsa, platformEntries, platforms } from '../src/dsa-practice.js';
import { fetchDsaSnapshot, linkedDsaProfiles, withDsaSnapshot } from '../src/dsa-sync.js';

test('analytics separates platforms and avoids double counting manual activity', () => {
  const state = emptyDsa();
  state.profiles.codechef = { username:'chef', snapshot:{days:{'2026-12-19':4}} };
  state.profiles.leetcode = { username:'leet', snapshot:{days:{'2026-12-18':2}} };
  state.entries = [
    {id:'1',platform:'codechef',date:'2026-12-19',title:'Chef problem'},
    {id:'2',platform:'leetcode',date:'2026-12-19',title:'Leet problem'},
  ];
  assert.deepEqual(platforms.map(p => p.id), ['codechef','leetcode']);
  assert.deepEqual(dsaActivitySeries(state,['2026-12-18','2026-12-19']), [
    {day:'2026-12-18',codechef:0,leetcode:2},
    {day:'2026-12-19',codechef:4,leetcode:1},
  ]);
  assert.deepEqual(platformEntries(state,'codechef').map(e => e.title), ['Chef problem']);
  assert.deepEqual(platformEntries(state,'leetcode').map(e => e.title), ['Leet problem']);
});
test('startup includes every linked profile regardless of recency and preserves profile changes', async () => {
  const now = Date.parse('2026-12-19T12:00:00Z');
  const state = emptyDsa();
  state.profiles.codechef = {username:'chef',snapshot:{syncedAt:'2026-12-19T11:00:00Z'}};
  state.profiles.leetcode = {username:'leet',snapshot:{syncedAt:'2026-12-19T11:55:00Z'}};
  assert.deepEqual(linkedDsaProfiles(state), [{id:'codechef',username:'chef'},{id:'leetcode',username:'leet'}]);
  assert.deepEqual(linkedDsaProfiles(emptyDsa()), []);
  assert.equal(withDsaSnapshot(state,'codechef','old',{days:{}}),state);
  const client = {functions:{invoke:async (name, opts) => {
    assert.equal(name,'dsa-sync');
    assert.equal(opts.body.username,'chef');
    return {data:{snapshot:{days:{}}}};
  }}};
  assert.deepEqual(await fetchDsaSnapshot(client,'codechef','chef'),{days:{}});
});
