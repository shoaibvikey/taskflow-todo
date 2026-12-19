import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { fetchDsaSnapshot, linkedDsaProfiles, withDsaSnapshot } from './dsa-sync';

export function useDsaSync(practice, user) {
  const id = user?.id;
  const latest = useRef(practice);
  latest.current = practice;
  const activeId = useRef(id);
  activeId.current = id;
  const started = useRef(null);
  const requests = useRef(new Map());
  const [busy, setBusy] = useState({});
  const [errors, setErrors] = useState({});

  const sync = useCallback((platform, username) => {
    if (!id || !username) return Promise.resolve();
    const key = JSON.stringify([id, platform, username]);
    if (requests.current.has(key)) return requests.current.get(key);
    setBusy(s => ({ ...s, [platform]: true }));
    setErrors(s => ({ ...s, [platform]: '' }));
    const request = fetchDsaSnapshot(supabase, platform, username).then(snapshot => {
      if (activeId.current === id) latest.current.update(s => withDsaSnapshot(s, platform, username, snapshot));
    }).catch(error => {
      if (activeId.current === id) setErrors(s => ({ ...s, [platform]: error.message || 'Sync failed.' }));
    }).finally(() => {
      requests.current.delete(key);
      if (activeId.current === id) setBusy(s => ({ ...s, [platform]: false }));
    });
    requests.current.set(key, request);
    return request;
  }, [id]);

  useEffect(() => {
    setBusy({}); setErrors({});
    if (!id) started.current = null;
  }, [id]);
  useEffect(() => {
    if (!id || practice.readyFor !== id || started.current === id) return;
    started.current = id;
    for (const profile of linkedDsaProfiles(latest.current.state)) sync(profile.id, profile.username);
  }, [id, practice.readyFor, sync]);

  function clearError(platform) {
    setErrors(s => ({ ...s, [platform]: '' }));
  }
  return { sync, busy, errors, clearError };
}
