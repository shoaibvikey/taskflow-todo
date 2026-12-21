import test from 'node:test';
import assert from 'node:assert/strict';
import { accountSession, changePassword, expiredEmailLink, profileDetails, requestPasswordReset, validatePassword } from '../src/account.js';

const user = { id: 'sample', email: 'maya@example.test' };

test('display names work with email signup, existing accounts and GitHub', () => {
  assert.deepEqual(profileDetails(user), {name:'', label:'maya', firstName:'maya', initials:'M'});
  const metadata = { display_name: '  Maya Chen ', full_name: 'Maya Patel', user_name: 'maya-p' };
  assert.deepEqual(profileDetails({...user, user_metadata:metadata}),
    {name:'Maya Chen', label:'Maya Chen', firstName:'Maya', initials:'MC'});
  assert.equal(profileDetails({user_metadata:{...metadata, display_name:' '}}).name, 'Maya Patel');
  assert.equal(profileDetails({user_metadata:{name:23, user_name:'maya-p'}}).name, 'maya-p');
  assert.equal(profileDetails({user_metadata:{name:'小 明'}}).initials, '小明');
});

test('new password must be long enough, different and confirmed exactly', () => {
  assert.match(validatePassword('abc','abc'), /at least/);
  assert.match(validatePassword('a longer phrase','a longer phrase '), /match/);
  assert.match(validatePassword('long enough','long enough','long enough'), /different/);
  assert.equal(validatePassword('long enough','long enough','another one'), '');
});

test('incorrect credentials or a changed account never submit a password update', async () => {
  const auth = { updateUser: async () => assert.fail('unexpected password update') };
  auth.signInWithPassword = async () => ({error:{code:'invalid_credentials'}});
  await assert.rejects(changePassword(auth, user, 'incorrect', 'new value'), /incorrect/);
  auth.signInWithPassword = async () => ({data:{user:{id:'other'}, session:{}}});
  await assert.rejects(changePassword(auth, user, 'old value', 'new value'), /account changed/);
});

test('password changes reauthenticate the signed-in email, then pass the credentials to Auth', async () => {
  const calls = [];
  const auth = {
    async signInWithPassword(input) { calls.push(input); return {data:{user,session:{user}}}; },
    async updateUser(input) { calls.push(input); return {error:null}; },
  };
  await changePassword(auth, user, 'old value', 'new value');
  assert.deepEqual(calls, [{email:user.email, password:'old value'}, {current_password:'old value', password:'new value'}]);
  auth.updateUser = async () => ({error:new Error('Password was rejected')});
  await assert.rejects(changePassword(auth, user, 'old value', 'new value'), /rejected/);
});

test('reset emails return to the deployed app path without carrying query or hash data', async () => {
  const location = new URL('https://example.test/taskflow-todo/?task=123#fragment');
  const auth = {resetPasswordForEmail: (email, options) => ({email, options})};
  assert.deepEqual(await requestPasswordReset(auth, ' maya@example.test ', location),
    {email:user.email, options:{redirectTo:'https://example.test/taskflow-todo/'}});
});

test('session handles early recovery, updated profiles, sign-out and switching accounts', () => {
  let emit, disposed = false, renders = 0;
  const session = accountSession({onAuthStateChange(callback) {
    emit = callback;
    return {data:{subscription:{unsubscribe() { disposed = true; }}}};
  }});
  assert.equal(session.getSnapshot().loading, true);
  emit('PASSWORD_RECOVERY', {user});
  const unsubscribe = session.subscribe(() => { renders++; });
  emit('INITIAL_SESSION', {user});
  assert.equal(session.getSnapshot().recovering, true);
  const renamed = {...user, user_metadata:{display_name:'Pat'}};
  emit('USER_UPDATED', {user:renamed});
  assert.equal(session.getSnapshot().user, renamed);
  assert.equal(session.getSnapshot().recovering, true);
  session.finishRecovery();
  assert.equal(session.getSnapshot().recovering, false);
  emit('PASSWORD_RECOVERY', {user});
  emit('SIGNED_IN', {user:{id:'another'}});
  assert.equal(session.getSnapshot().recovering, false);
  emit('SIGNED_OUT', null);
  assert.deepEqual(session.getSnapshot(), {loading:false,user:null,recovering:false});
  unsubscribe();
  emit('SIGNED_IN', {user});
  assert.equal(renders, 6);
  session.dispose();
  assert.equal(disposed, true);
});

test('expired links are detected in either redirect format and never inferred from a recovery hint', () => {
  assert.equal(expiredEmailLink(new URL('https://example.test/#error=access_denied&error_code=otp_expired')), true);
  assert.equal(expiredEmailLink(new URL('https://example.test/?error_code=otp_expired')), true);
  assert.equal(expiredEmailLink(new URL('https://example.test/#type=recovery')), false);
});
