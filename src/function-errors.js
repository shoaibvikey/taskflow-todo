export async function importErrorMessage(error) {
  const response = error?.context;
  if (response && typeof response.json === 'function') {
    try {
      const body = await response.json();
      if (typeof body.error === 'string') {
        if (body.error === 'YouTube API is not configured.') {
          return 'Automatic import needs YOUTUBE_API_KEY configured in Supabase. You can enter totals manually meanwhile.';
        }
        return body.error;
      }
    } catch { /* A gateway response may not contain JSON. */ }
    if (response.status === 401 || response.status === 403) {
      return 'Your session could not access the import function. Sign in again and retry.';
    }
  }
  return 'Could not reach YouTube import. Check your connection or enter totals manually.';
}
