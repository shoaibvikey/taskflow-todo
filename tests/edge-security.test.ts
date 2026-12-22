import { secureRequest, checkBudget } from '../supabase/functions/_shared/edge-security.ts';
import { strictEqual as assertEquals } from 'node:assert';

const userId = '11111111-1111-4111-8111-111111111111';
const token = (aal:string) => 'a.' + btoa(JSON.stringify({aal})).replace(/=+$/, '') + '.c';
function request(authorization?:string, origin='https://shoaibvikey.github.io', method='POST') {
  return new Request('https://example.test', {method,headers:{
    origin, ...(authorization ? {authorization} : {})
  }});
}
async function withMock(run:()=>Promise<void>, handler:(input:RequestInfo|URL, init?:RequestInit)=>Response) {
  const originalFetch=globalThis.fetch;
  const keys=['SUPABASE_URL','SUPABASE_ANON_KEY','SUPABASE_SERVICE_ROLE_KEY','TASKFLOW_ALLOWED_ORIGINS'];
  const old=keys.map(k=>Deno.env.get(k));
  Deno.env.set('SUPABASE_URL','https://example.supabase.co');
  Deno.env.set('SUPABASE_ANON_KEY','test-anon');
  Deno.env.set('SUPABASE_SERVICE_ROLE_KEY','test-service');
  Deno.env.delete('TASKFLOW_ALLOWED_ORIGINS');
  globalThis.fetch=(input,init)=>Promise.resolve(handler(input,init));
  try { await run(); } finally {
    globalThis.fetch=originalFetch;
    keys.forEach((k,i)=>old[i]===undefined?Deno.env.delete(k):Deno.env.set(k,old[i]!));
  }
}
const json=(body:unknown,status=200)=>Response.json(body,{status});
Deno.test('edge rejects untrusted origins and missing credentials before contacting Auth',async()=>{
  await withMock(async()=>{
    assertEquals((await secureRequest(request(undefined,'https://evil.test'))).response?.status,403);
    assertEquals((await secureRequest(request())).response?.status,401);
    assertEquals((await secureRequest(request(undefined,undefined,'OPTIONS'))).response?.status,204);
    assertEquals((await secureRequest(request(undefined,undefined,'GET'))).response?.status,405);
  },()=>{throw new Error('Unexpected network request');});
});
Deno.test('edge verifies tokens with Auth and requires MFA for enrolled users',async()=>{
  let valid=false;
  await withMock(async()=>{
    assertEquals((await secureRequest(request('Bearer '+token('aal2')))).response?.status,401);
    valid=true;
    assertEquals((await secureRequest(request('Bearer '+token('aal1')))).response?.status,403);
    assertEquals((await secureRequest(request('Bearer '+token('aal2')))).userId,userId);
  },(input,init)=>{
    assertEquals(String(input).includes('/auth/v1/user'),true);

    assertEquals(new Headers(init?.headers).has('Authorization'),true);
    return valid ? json({id:userId,factors:[{status:'verified',factor_type:'totp'}]}) : json({message:'Invalid token'},401);
  });
});
Deno.test('budget errors fail closed and exhausted budgets return 429',async()=>{
  let result:unknown=false, status=200;
  await withMock(async()=>{
    const reply=(body:unknown,code=200)=>json(body,code);
    assertEquals((await checkBudget(userId,'music-search',reply))?.status,429);
    result=true;
    assertEquals(await checkBudget(userId,'music-search',reply),null);
    status=500;
    assertEquals((await checkBudget(userId,'music-search',reply))?.status,503);
  },input=>{
    assertEquals(String(input).includes('/rest/v1/rpc/taskflow_consume_budget'),true);
    return json(result,status);
  });
});
