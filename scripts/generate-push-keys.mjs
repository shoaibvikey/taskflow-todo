import { createECDH, randomBytes } from 'node:crypto';
const pair=createECDH('prime256v1');
pair.generateKeys();
console.log('VAPID_PUBLIC_KEY='+pair.getPublicKey().toString('base64url'));
console.log('VAPID_PRIVATE_KEY='+Buffer.from(pair.getPrivateKey().toString('hex').padStart(64,'0'),'hex').toString('base64url'));
console.log('CRON_SECRET='+randomBytes(32).toString('hex'));
