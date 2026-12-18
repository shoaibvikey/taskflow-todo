import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { dateKey } from './planning';
import { overdueTasks } from './workspace-tools';

export function useSmartScheduling({ tasks, user, ready, enabled, setData, notify }) {
  const latest = useRef(null);
  latest.current = { tasks, user, ready, enabled, notify };
  const inFlight = useRef(false);
  const [moving, setMoving] = useState(false);
  const [lastMove, setLastMove] = useState(0);
  const move = useCallback(async () => {
    const current = latest.current;
    if (inFlight.current || !current.ready || !current.user) return;
    const today = dateKey();
    const overdue = overdueTasks(current.tasks, today);
    if (!overdue.length) return;
    const owner = current.user.id;
    const originals = new Map(overdue.map(t => [t.id, t.due_date]));
    inFlight.current = true; setMoving(true);
    try {
      const { data, error } = await supabase.from('tasks').update({ due_date: today })
        .eq('user_id', owner).in('id', [...originals.keys()])
        .eq('kind', 'task').eq('completed', false).lt('due_date', today).select('id');
      if (error) throw error;
      if (latest.current.user?.id !== owner) return;
      const moved = new Set(data.map(t => t.id));
      if (moved.size) {
        setData(d => ({ ...d, tasks: d.tasks.map(t => moved.has(t.id) && t.due_date === originals.get(t.id) ? { ...t, due_date: today } : t) }));
        setLastMove(moved.size);
        current.notify({ tone: 'success', title: moved.size + ' task' + (moved.size === 1 ? '' : 's') + ' moved to today' });
      }
    } catch (error) {
      if (latest.current.user?.id === owner) current.notify(error.message || 'Could not reschedule tasks.', 'error');
    } finally { inFlight.current = false; setMoving(false); }
  }, [setData]);
  useEffect(() => { setLastMove(0); }, [user?.id]);
  useEffect(() => {
    if (!ready || !user || !enabled) return;
    const check = () => { if (latest.current.enabled) move(); };
    check();
    const interval = setInterval(check, 60000);
    document.addEventListener('visibilitychange', check);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', check); };
  }, [tasks, user?.id, ready, enabled, move]);
  return { move, moving, lastMove };
}
