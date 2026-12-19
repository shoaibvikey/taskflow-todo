const notDeployed = 'Live sync is awaiting Supabase setup. Your profile is saved, and you can log problems manually meanwhile.';

export async function dsaSyncErrorMessage(error, supabaseUrl, request = fetch) {
  const response = error?.context;
  if (response && typeof response.status === 'number') {
    if (response.status === 404) return notDeployed;
    if (response.status === 401 || response.status === 403) return 'Sign in to Taskflow again and retry sync.';
    try {
      const body = await response.json();
      if (typeof body?.error === 'string') return body.error;
    } catch { /* A gateway may return a non-JSON response. */ }
    return 'The sync service is unavailable. Please try again later.';
  }
  // A missing function can fail the browser preflight and appear as a network error.
  // A simple unauthenticated GET distinguishes the gateway's 404 without sending a username.
  if (supabaseUrl) {
    try {
      const probe = await request(supabaseUrl.replace(/\/$/, '') + '/functions/v1/dsa-sync', {
        method: 'GET', signal: AbortSignal.timeout(6000),
      });
      if (probe.status === 404) return notDeployed;
    } catch { /* The connection or CORS may be unavailable. */ }
  }
  return 'Could not reach the sync service. Check your connection and retry.';
}
