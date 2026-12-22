import { pathToFileURL } from 'node:url';

export const site='https://shoaibvikey.github.io/taskflow-todo/';
export const api='https://mtjbtmgqsqsmkgegaske.supabase.co/functions/v1/';
export const functions=['dsa-sync','music-search','youtube-import','send-reminders'];
export function validSite(status,html) {
  return status===200 && /http-equiv=["']Content-Security-Policy["']/i.test(html) &&
    /<div[^>]+id=["']root["']/i.test(html);
}
export function deniesAnonymous(status) { return status===401 || status===403; }

async function main() {
  const checks=[
    ['website',async()=>{
      const r=await fetch(site,{signal:AbortSignal.timeout(15000)});
      const html=await r.text();
      return validSite(r.status,html);
    }],
    ...functions.map(name=>[name,async()=>{
      const r=await fetch(api+name,{method:'POST',headers:{'content-type':'application/json'},
        body:'{}',signal:AbortSignal.timeout(15000)});
      await r.body?.cancel();
      return deniesAnonymous(r.status);
    }])
  ];
  let failed=false;
  for(const [name,check] of checks) {
    let ok=false;
    for(let attempt=0;attempt<3 && !ok;attempt++) {
      try { ok=await check(); } catch { /* Retry transient network failures. */ }
      if(!ok && attempt<2) await new Promise(r=>setTimeout(r,2000));
    }
    console.log(name,ok?'OK':'FAILED');
    if(!ok)failed=true;
  }
  if(failed)process.exitCode=1;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) await main();
