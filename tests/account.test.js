import test from 'node:test';
import assert from 'node:assert/strict';
import { accountSession, authCallbackError, changePassword, profileDetails, requestPasswordReset, signInWithProvider, validatePassword } from '../src/account.js';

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
  assert.deepEqual(session.getSnapshot(), {loading:false,user:null,recovering:false,assurance:null});
  unsubscribe();
  emit('SIGNED_IN', {user});
  assert.equal(renders, 6);
  session.dispose();
  assert.equal(disposed, true);
});

test('auth callback errors handle cancellation and expired email links without reflecting URL text', () => {
  const callback = fragment => authCallbackError(new URL('https://example.test/' + fragment));
  assert.equal(callback('#error=access_denied&error_code=otp_expired'), 'expired');
  assert.equal(callback('?error_code=otp_expired'), 'expired');
  assert.equal(callback('?error=access_denied&error_description=untrusted'), 'denied');
  assert.equal(callback('#error=server_error&error_description=untrusted'), 'failed');
  assert.equal(callback('#type=recovery'), null);
  assert.equal(callback('?task=example'), null);
});

test('Google and GitHub use the app path without forwarding parameters or requesting extra permissions', async () => {
  const location = new URL('https://example.test/taskflow-todo/?redirect_to=https://other.test/#access_token=private');
  const auth = {signInWithOAuth: async input => input};
  for (const provider of ['google', 'github']) {
    assert.deepEqual(await signInWithProvider(auth, provider, location),
      {provider, options:{redirectTo:'https://example.test/taskflow-todo/'}});
  }
});

test('a Google session opens the workspace with the Google name unless a display name is saved', () => {
  const google = {...user, app_metadata:{providers:['google']}, user_metadata:{full_name:'Maya Patel'}};
  const store = accountSession({onAuthStateChange(cb) { cb('SIGNED_IN', {user:google}); }});
  assert.deepEqual(store.getSnapshot(), {loading:false, user:google, recovering:false, assurance:null});
  assert.equal(profileDetails(google).label, 'Maya Patel');
  assert.equal(profileDetails({...google, user_metadata:{...google.user_metadata, display_name:'May'}}).label, 'May');
});
