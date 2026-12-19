import { dsaSyncErrorMessage } from './dsa-sync-errors.js';
import { platforms } from './dsa-practice.js';

export async function fetchDsaSnapshot(client, id, username) {
  if (!client) throw new Error('Platform sync requires a connected Taskflow account.');
  const { data, error } = await client.functions.invoke('dsa-sync', { body: { platform: id, username } });
  if (error) throw new Error(await dsaSyncErrorMessage(error, client.supabaseUrl));
  if (!data?.snapshot) throw new Error(data?.error || 'The platform returned no activity data.');
  return data.snapshot;
}
export function withDsaSnapshot(state, id, username, snapshot) {
  if (state.profiles[id]?.username !== username) return state;
  return { ...state, profiles: { ...state.profiles, [id]: { username, snapshot } } };
}

export function linkedDsaProfiles(state) {
  return platforms.filter(platform => !!state.profiles[platform.id]?.username)
    .map(platform => ({ id: platform.id, username: state.profiles[platform.id].username }));
}
