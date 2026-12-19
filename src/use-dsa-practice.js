import { useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { emptyDsa, normalizeDsa } from './dsa-practice';

const key = id => 'taskflow.dsa.v1.' + id;
function read(id) {
  try {
    const saved = JSON.parse(localStorage.getItem(key(id)) || '{}');
    return { state: normalizeDsa(saved.state), dirty: !!saved.dirty };
  } catch { return { state: emptyDsa(), dirty: false }; }
}
function write(id, state, dirty) {
  try { localStorage.setItem(key(id), JSON.stringify({ state, dirty })); } catch { /* Storage may be unavailable. */ }
}
export function useDsaPractice(user) {
  const id = user?.id;
  const [state, setState] = useState(emptyDsa);
  const [status, setStatus] = useState('loading');
  const [readyFor, setReadyFor] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const current = useRef({ id: null, state: emptyDsa(), cloud: false });
  const queue = useRef(Promise.resolve());
  const revision = useRef(0);
  useEffect(() => {
    let live = true;
    const local = id ? read(id) : { state: emptyDsa(), dirty: false };
    current.current = { id, state: local.state, cloud: false };
    revision.current = 0;
    setState(local.state); setStatus('loading'); setReadyFor(null);
    if (!id || !supabase) { setStatus('local'); setReadyFor(id || null); return; }
    async function load() {
      try {
        const { data, error } = await supabase.from('dsa_practice').select('state').eq('user_id', id).maybeSingle();
        if (error) throw error;
        if (!live) return;
        // Pending device changes take precedence when reconnecting.
        const next = local.dirty ? local.state : data ? normalizeDsa(data.state) : local.state;
        if (local.dirty) {
          const result = await supabase.from('dsa_practice').upsert({ user_id: id, state: next, updated_at: new Date().toISOString() });
          if (result.error) throw result.error;
          if (!live) return;
        }
        current.current = { id, state: next, cloud: true };
        write(id, next, false); setState(next); setStatus('cloud'); setReadyFor(id);
      } catch {
        if (live) { setStatus('local'); setReadyFor(id); }
      }
    }
    load();
    return () => { live = false; };
  }, [id, attempt]);
  useEffect(() => {
    const online = () => setAttempt(n => n + 1);
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, []);
  function update(fn) {
    const record = current.current;
    if (!record.id || record.id !== id) return;
    const next = fn(record.state);
    record.state = next;
    const rev = ++revision.current;
    write(id, next, true); setState(next);
    if (!record.cloud) return;
    setStatus('saving');
    queue.current = queue.current.catch(() => {}).then(async () => {
      const { error } = await supabase.from('dsa_practice').upsert({ user_id: id, state: next, updated_at: new Date().toISOString() });
      if (error) throw error;
    }).then(() => {
      if (current.current.id === id && revision.current === rev) {
        write(id, next, false); setStatus('cloud');
      }
    }).catch(() => {
      if (current.current.id === id && revision.current === rev) setStatus('error');
    });
  }
  return { state, status, readyFor, update, retry: () => setAttempt(n => n + 1) };
}
