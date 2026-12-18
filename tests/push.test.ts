import { generateVAPIDKeys, sendNotification } from 'npm:web-push-neo@0.1.2';
Deno.test('Web Push encrypts a payload and signs a request',async()=>{
  const pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
  const pub=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey));
  const encode=(bytes:Uint8Array)=>btoa(String.fromCharCode(...bytes)).replace(/=/g,'').replace(/\+/g,'-').replace(/\//g,'_');
  const vapid=await generateVAPIDKeys();
  const original=globalThis.fetch;
  let request:Request|undefined;
  globalThis.fetch=async(input,init)=>{request=new Request(input,init);return new Response('',{status:201});};
  try {
    await sendNotification({endpoint:'https://fcm.googleapis.com/test',keys:{p256dh:encode(pub),auth:encode(crypto.getRandomValues(new Uint8Array(16)))}},'hello',{
      vapidDetails:{subject:'mailto:test@example.com',...vapid},TTL:60
    });
    if(!request||!request.headers.get('authorization')||request.headers.get('content-encoding')!=='aes128gcm')throw new Error('Missing encrypted push headers');
    if((await request.text()).includes('hello'))throw new Error('Payload was not encrypted');
  }finally{globalThis.fetch=original;}
});
