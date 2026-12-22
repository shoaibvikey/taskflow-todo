import test from 'node:test';
import assert from 'node:assert/strict';
import {validSite,deniesAnonymous} from '../scripts/health-check.mjs';
test('health checks require the app shell and CSP',()=>{
  const html='<meta http-equiv="Content-Security-Policy"><div id="root"></div>';
  assert.equal(validSite(200,html),true);
  assert.equal(validSite(500,html),false);
  assert.equal(validSite(200,'<div id="root"></div>'),false);
});
test('anonymous endpoint checks reject unexpected success and server errors',()=>{
  assert.equal(deniesAnonymous(401),true);
  assert.equal(deniesAnonymous(403),true);
  for(const status of [200,404,500])assert.equal(deniesAnonymous(status),false);
});
