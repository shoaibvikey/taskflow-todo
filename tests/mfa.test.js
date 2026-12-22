import test from 'node:test';
import assert from 'node:assert/strict';
import { validTotp, requiredMfaLevel } from '../src/mfa-policy.js';
import { accountSession, changePassword } from '../src/account.js';

test('authenticator codes and assurance levels are handled explicitly',()=>{
  for(const code of ['123456','000000']) assert.equal(validTotp(code),true);
  for(const code of ['12345','1234567','12 456','abcdef']) assert.equal(validTotp(code),false);
  assert.equal(requiredMfaLevel({currentLevel:'aal1',nextLevel:'aal2'}),true);
  assert.equal(requiredMfaLevel({currentLevel:'aal2',nextLevel:'aal2'}),false);
  assert.equal(requiredMfaLevel({currentLevel:'aal1',nextLevel:'aal1'}),false);
});
test('session assurance changes trigger a fresh UI check',()=>{
  let emit;
  const session=accountSession({onAuthStateChange(cb){emit=cb;return {data:{subscription:{unsubscribe(){}}}};}});
  const user={id:'alice'};
  const token=aal=>'a.'+Buffer.from(JSON.stringify({aal})).toString('base64url')+'.c';
  emit('SIGNED_IN',{user,access_token:token('aal1')});
  assert.equal(session.getSnapshot().assurance,'aal1');
  emit('MFA_CHALLENGE_VERIFIED',{user,access_token:token('aal2')});
  assert.equal(session.getSnapshot().assurance,'aal2');
  emit('SIGNED_OUT',null);
  assert.equal(session.getSnapshot().assurance,null);
});
test('password verification can use a separate session without downgrading MFA',async()=>{
  const user={id:'alice',email:'alice@example.test'};
  let updated=false;
  const auth={signInWithPassword(){assert.fail('must preserve the active session');},
    async updateUser(input){updated=true;assert.deepEqual(input,{current_password:'old',password:'new'});return {error:null};}};
  await changePassword(auth,user,'old','new',async credentials=>{
    assert.deepEqual(credentials,{email:user.email,password:'old'});
    return {data:{user,session:{}}};
  });
  assert.equal(updated,true);
});
