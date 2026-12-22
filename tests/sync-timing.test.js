import test from 'node:test';
import assert from 'node:assert/strict';
import { canRefresh, refreshDelay, retryDelay } from '../src/sync-timing.js';
test('refresh intervals and retries spread load and remain bounded',()=>{
  assert.equal(refreshDelay(()=>0),90000);
  assert.equal(refreshDelay(()=>1),150000);
  assert.equal(retryDelay(1,()=>1),15000);
  assert.equal(retryDelay(50,()=>1),600000);
  assert.ok(retryDelay(4,()=>0)<retryDelay(4,()=>1));
});
test('automatic events respect cooldown and failure backoff',()=>{
  const timing={lastAttempt:10000,nextAllowed:50000};
  assert.equal(canRefresh(timing,30000),false);
  assert.equal(canRefresh(timing,50000),true);
});
