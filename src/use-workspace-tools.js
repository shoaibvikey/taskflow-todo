import { useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { BREAK_MINUTES, FOCUS_MINUTES, makeTimer, remainingMs } from './workspace-tools';

const defaults = () => ({
  autoReschedule: true, settingsDirty: false, focusMinutes: FOCUS_MINUTES,
  breakMinutes: BREAK_MINUTES, sessions: [], timer: makeTimer(),
});
const storageKey = id => 'taskflow.tools.v1.' + id;
function read(id) {
  try { return { ...defaults(), ...JSON.parse(localStorage.getItem(storageKey(id)) || '{}') }; }
  catch { return defaults(); }
}
function write(id, value) {
  try { localStorage.setItem(storageKey(id), JSON.stringify(value)); } catch { /* Storage may be unavailable. */ }
}
function sessionRow({ id, task_id, task_title, duration_seconds, started_at, completed_at }) {
  return { id, task_id, task_title, duration_seconds, started_at, completed_at };
}

export function useWorkspaceTools(user, notify) {
  const id = user?.id;
  const [state, setState] = useState({ owner: null, ...defaults() });
  const stateRef = useRef(state);
  const notifyRef = useRef(notify); notifyRef.current = notify;
  const [cloud, setCloud] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [now, setNow] = useState(Date.now());
  function change(fn) {
    const previous = stateRef.current;
    const next = fn(previous);
    stateRef.current = next;
    if (next.owner) write(next.owner, next);
    setState(next);
  }
  useEffect(() => {
    let live = true;
    setCloud(false); setLoaded(false);
    const local = id ? { ...read(id), owner: id } : { owner: null, ...defaults() };
    stateRef.current = local; setState(local);
    if (!id || !supabase) { setLoaded(true); return; }
    async function load() {
      try {
        const [sessions, settings] = await Promise.all([
          supabase.from('focus_sessions').select('*').eq('user_id', id).order('completed_at', { ascending: false }),
          supabase.from('workspace_settings').select('auto_reschedule').eq('user_id', id).maybeSingle(),
        ]);
        if (sessions.error || settings.error) throw sessions.error || settings.error;
        if (!live || stateRef.current.owner !== id) return;
        change(s => {
          const remote = (sessions.data || []).map(row => ({ ...row, synced: true }));
          const pending = s.sessions.filter(row => !row.synced && !remote.some(r => r.id === row.id));
          return { ...s, sessions: [...pending, ...remote], autoReschedule: s.settingsDirty ? s.autoReschedule : (settings.data?.auto_reschedule ?? s.autoReschedule) };
        });
        setCloud(true);
      } catch { /* Keep device-local history until the database migration is available. */ }
      finally { if (live) setLoaded(true); }
    }
    load();
    return () => { live = false; };
  }, [id, attempt]);
  useEffect(() => {
    const online = () => setAttempt(n => n + 1);
    window.addEventListener('online', online);
    return () => window.removeEventListener('online', online);
  }, []);
  useEffect(() => {
    if (!cloud || !loaded || !id || state.owner !== id) return;
    const pending = state.sessions.filter(s => !s.synced);
    if (!pending.length && !state.settingsDirty) return;
    let live = true;
    async function sync() {
      try {
        if (pending.length) {
          let result = await supabase.from('focus_sessions').upsert(pending.map(s => ({ ...sessionRow(s), user_id: id })));
          if (result.error?.code === '23503') {
            result = await supabase.from('focus_sessions').upsert(pending.map(s => ({ ...sessionRow(s), task_id: null, user_id: id })));
          }
          if (result.error) throw result.error;
          if (!live || stateRef.current.owner !== id) return;
          const ids = new Set(pending.map(s => s.id));
          change(s => ({ ...s, sessions: s.sessions.map(row => ids.has(row.id) ? { ...row, synced: true } : row) }));
        }
        if (state.settingsDirty) {
          const value = state.autoReschedule;
          const { error } = await supabase.from('workspace_settings').upsert({ user_id: id, auto_reschedule: value, updated_at: new Date().toISOString() });
          if (error) throw error;
          if (live && stateRef.current.owner === id) change(s => s.autoReschedule === value ? { ...s, settingsDirty: false } : s);
        }
      } catch { if (live) setCloud(false); }
    }
    sync();
    return () => { live = false; };
  }, [cloud, loaded, id, state.sessions, state.settingsDirty, state.autoReschedule, state.owner]);

  function finish() {
    const current = stateRef.current;
    const timer = current.timer;
    if (!timer.endsAt || remainingMs(timer) > 0) return;
    if (timer.phase === 'focus') {
      const completedAt = new Date(timer.endsAt).toISOString();
      const session = { id: timer.sessionId, task_id: timer.taskId || null, task_title: timer.taskTitle || '',
        duration_seconds: Math.round(timer.durationMs / 1000), started_at: timer.startedAt, completed_at: completedAt, synced: false };
      change(s => ({ ...s, sessions: [session, ...s.sessions.filter(r => r.id !== session.id)], timer: makeTimer('break', s.breakMinutes) }));
      notifyRef.current({ tone: 'success', title: 'Focus session complete', description: 'Your break is ready when you are.' });
    } else {
      change(s => ({ ...s, timer: makeTimer('focus', s.focusMinutes) }));
      notifyRef.current({ tone: 'success', title: 'Break complete' });
    }
  }
  useEffect(() => {
    if (!state.timer.endsAt) return;
    const tick = () => { setNow(Date.now()); finish(); };
    tick();
    const interval = setInterval(tick, 500);
    document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  }, [state.timer.endsAt, state.owner]);

  function start(task) {
    change(s => {
      const t = s.timer;
      if (t.endsAt) return s;
      const fresh = t.remainingMs === t.durationMs;
      const time = Date.now();
      return { ...s, timer: { ...t, ...(fresh && t.phase === 'focus' ? {
        taskId: task?.id || null, taskTitle: task?.title || '', sessionId: crypto.randomUUID(), startedAt: new Date(time).toISOString(),
      } : {}), endsAt: time + t.remainingMs } };
    });
    setNow(Date.now());
  }
  function pause() {
    change(s => ({ ...s, timer: { ...s.timer, remainingMs: remainingMs(s.timer), endsAt: null } }));
  }
  function reset() {
    change(s => ({ ...s, timer: makeTimer(s.timer.phase, s.timer.phase === 'focus' ? s.focusMinutes : s.breakMinutes) }));
  }
  function skipBreak() { change(s => ({ ...s, timer: makeTimer('focus', s.focusMinutes) })); }
  function configure(focusMinutes, breakMinutes) {
    change(s => ({ ...s, focusMinutes, breakMinutes, timer: makeTimer('focus', focusMinutes) }));
  }
  function setAuto(value) { change(s => ({ ...s, autoReschedule: value, settingsDirty: true })); }
  const current = state.owner === id && id ? state : { ...defaults(), owner: null };
  return { ...current, cloud, loaded: loaded && current.owner === id, remaining: remainingMs(current.timer, now),
    start, pause, reset, skipBreak, configure, setAuto };
}
