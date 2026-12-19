import { dsaSyncErrorMessage } from './dsa-sync-errors.js';
import { platforms } from './dsa-practice.js';

export function markDsaSyncAttempt(id, username) {
  try { sessionStorage.setItem('taskflow.dsa.attempt.' + id + '.' + username, String(Date.now())); } catch { /* Storage may be unavailable. */ }
}
export function staleDsaProfiles(state, now = Date.now(), storage) {
  return platforms.filter(p => {
    const profile = state.profiles[p.id];
    if (!profile) return false;
    const synced = Date.parse(profile.snapshot?.syncedAt || '') || 0;
    let attempted = 0;
    try { attempted = Number((storage || globalThis.sessionStorage)?.getItem('taskflow.dsa.attempt.' + p.id + '.' + profile.username)) || 0; } catch { /* Storage may be unavailable. */ }
    return now - synced > 30 * 60 * 1000 && now - attempted > 5 * 60 * 1000;
  });
}
export async function fetchDsaSnapshot(client, id, username) {
  if (!client) throw new Error('Platform sync requires a connected Taskflow account.');
  markDsaSyncAttempt(id, username);
  const { data, error } = await client.functions.invoke('dsa-sync', { body: { platform: id, username } });
  if (error) throw new Error(await dsaSyncErrorMessage(error, client.supabaseUrl));
  if (!data?.snapshot) throw new Error(data?.error || 'The platform returned no activity data.');
  return data.snapshot;
}
export function withDsaSnapshot(state, id, username, snapshot) {
  if (state.profiles[id]?.username !== username) return state;
  return { ...state, profiles: { ...state.profiles, [id]: { username, snapshot } } };
}
