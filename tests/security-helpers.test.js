import test from 'node:test';
import assert from 'node:assert/strict';
import {
  allowedOrigins, corsHeaders, bearerToken, readJson, readTextLimited, RequestError,
  needsMfa, verifiedTokenLevel, allowedPushEndpoint, equalSecret
} from '../supabase/functions/_shared/security.js';

test('CORS only reflects explicitly allowed exact origins',()=>{
  assert.equal(corsHeaders('https://shoaibvikey.github.io').allowed,true);
  for(const origin of ['null','https://shoaibvikey.github.io.evil.test','http://localhost:5173','https://evil.test'])
    assert.equal(corsHeaders(origin).allowed,false);
  assert.equal(corsHeaders('http://localhost:5173','http://localhost:5173').allowed,true);
  assert.ok(!allowedOrigins('https://example.com/path,*,http://evil.test').includes('*'));
  assert.equal(corsHeaders('https://evil.test').headers['Access-Control-Allow-Origin'],undefined);
});
test('bearer parsing rejects keys, malformed and oversized credentials',()=>{
  assert.equal(bearerToken('Bearer abc.def.ghi'),'abc.def.ghi');
  for(const value of [null,'abc.def.ghi','Bearer sb_publishable_key','Bearer abc.def','Bearer a.b.c extra','Bearer '+ 'a'.repeat(8200)])
    assert.equal(bearerToken(value),null);
});
test('request bodies are bounded by bytes, including streamed bodies',async()=>{
  const req=(body,type='application/json')=>new Request('https://example.test',{method:'POST',headers:{'content-type':type},body});
  assert.deepEqual(await readJson(req('{"ok":true}')),{ok:true});
  await assert.rejects(readJson(req('[]')),e=>e instanceof RequestError&&e.status===400);
  await assert.rejects(readJson(req('{}','text/plain')),e=>e.status===415);
  await assert.rejects(readJson(req('{"x":"'+'é'.repeat(3000)+'"}')),e=>e.status===413);
  await assert.rejects(readTextLimited(new ReadableStream({start(c){c.enqueue(new Uint8Array([255]));c.close();}}),10),e=>e.status===400);
  const streamed=new Request('https://example.test',{method:'POST',headers:{'content-type':'application/json'},
    body:new ReadableStream({start(c){c.enqueue(new Uint8Array(5000));c.close();}}),duplex:'half'});
  await assert.rejects(readJson(streamed),e=>e.status===413);
});
test('MFA requires aal2 for verified factors after token verification',()=>{
  const token=level=>'a.'+Buffer.from(JSON.stringify({aal:level})).toString('base64url')+'.c';
  const user={factors:[{status:'verified'}]};
  assert.equal(verifiedTokenLevel(token('aal2')),'aal2');
  assert.equal(needsMfa(user,token('aal1')),true);
  assert.equal(needsMfa(user,token('aal2')),false);
  assert.equal(needsMfa({factors:[{status:'unverified'}]},token('aal1')),false);
  assert.equal(needsMfa(user,'bad'),true);
});
test('push destinations reject spoofed hosts, credentials, ports and local addresses',()=>{
  for(const url of ['https://fcm.googleapis.com/fcm/send/a','https://x.notify.windows.com/a','https://web.push.apple.com/a'])
    assert.equal(allowedPushEndpoint(url),true);
  for(const url of ['http://fcm.googleapis.com/a','https://fcm.googleapis.com.evil.test/a',
    'https://fcm.googleapis.com@127.0.0.1/a','https://127.0.0.1/a','https://fcm.googleapis.com:8443/a','https://notify.windows.com/a'])
    assert.equal(allowedPushEndpoint(url),false);
});
test('cron secret comparison rejects missing and incorrect secrets',async()=>{
  assert.equal(await equalSecret('secret','secret'),true);
  assert.equal(await equalSecret('secret','secreu'),false);
  assert.equal(await equalSecret(null,'secret'),false);
});
