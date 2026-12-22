export const minPasswordLength = 8;
export const maxNameLength = 80;

export function profileDetails(user) {
  const meta = user.user_metadata || {};
  const name = [meta.display_name, meta.full_name, meta.name, meta.preferred_username, meta.user_name]
    .find(value => typeof value === 'string' && value.trim())?.trim() || '';
  const label = name || user.email?.split('@')[0] || 'Your account';
  const parts = label.split(/\s+/);
  const initials = parts.slice(0, 2).map(part => Array.from(part)[0]).join('').toUpperCase();
  return { name, label, firstName: parts[0], initials };
}

export function validatePassword(password, confirm, current) {
  if (password.length < minPasswordLength) return 'Use at least ' + minPasswordLength + ' characters.';
  if (password !== confirm) return 'The new passwords don’t match.';
  if (password === current) return 'Choose a password different from your current one.';
  return '';
}

export async function changePassword(auth, user, current, password, verify = credentials => auth.signInWithPassword(credentials)) {
  // Reauthenticate even on projects that don't enforce current_password.
  const { data, error } = await verify({ email: user.email, password: current });
  if (error?.code === 'invalid_credentials') throw new Error('Your current password is incorrect.');
  if (error) throw error;
  if (!data.session || data.user?.id !== user.id) throw new Error('Your account changed. Sign in again to continue.');
  const update = await auth.updateUser({ current_password: current, password });
  if (update.error) throw update.error;
}

export function authCallbackError(location) {
  const params = [new URLSearchParams(location.hash.slice(1)), new URLSearchParams(location.search)];
  if (params.some(p => p.get('error_code') === 'otp_expired')) return 'expired';
  if (params.some(p => p.get('error') === 'access_denied')) return 'denied';
  if (params.some(p => p.has('error') || p.has('error_code'))) return 'failed';
  return null;
}

export function signInWithProvider(auth, provider, location = window.location) {
  // Preserve the GitHub Pages subdirectory, without carrying login tokens or query parameters.
  return auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
}

export function requestPasswordReset(auth, email, location = window.location) {
  // Never carry query parameters or login tokens into a reset link.
  return auth.resetPasswordForEmail(email.trim(), { redirectTo: location.origin + location.pathname });
}

// Subscribe before React mounts so an email-link callback can't be missed.
// Only a Supabase recovery event can open the new-password screen.
export function accountSession(auth) {
  let state = { loading: !!auth, user: null, recovering: false, assurance: null };
  const listeners = new Set();
  function publish(next) {
    state = next;
    for (const listener of listeners) listener();
  }
  const subscription = auth?.onAuthStateChange((event, session) => {
    const user = session?.user || null;
    const recovering = !!user && (event === 'PASSWORD_RECOVERY' ||
      (state.recovering && user.id === state.user?.id));
    // This claim only triggers a fresh server-backed MFA check in the UI.
    let assurance = null;
    try {
      const payload = session?.access_token?.split('.')[1];
      if (payload) assurance = JSON.parse(atob(payload.replace(/-/g, '+').replace(/_/g, '/'))).aal || null;
    } catch { /* An invalid token must still pass the MFA check. */ }
    publish({ loading: false, user, recovering, assurance });
  });
  return {
    getSnapshot: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    finishRecovery() { publish({ ...state, recovering: false }); },
    dispose() { subscription?.data.subscription.unsubscribe(); },
  };
}
