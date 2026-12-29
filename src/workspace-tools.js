import { isRecurring, recurrenceMatches, occurrenceDone } from './task-recurrence.js';
import { dateKey, shiftDate, kindOf, logsOf, habitStatus } from './planning.js';

export const FOCUS_MINUTES = 25;
export const BREAK_MINUTES = 5;
export function overdueTasks(tasks, today = dateKey()) {
  return tasks.filter(t => kindOf(t) === 'task' && !isRecurring(t) && !t.completed && /^\d{4}-\d{2}-\d{2}$/.test(t.due_date || '') && t.due_date < today);
}
export function remainingMs(timer, now = Date.now()) {
  return timer?.endsAt ? Math.max(0, timer.endsAt - now) : Math.max(0, timer?.remainingMs || 0);
}
export function makeTimer(phase = 'focus', minutes = FOCUS_MINUTES) {
  return { phase, durationMs: minutes * 60000, remainingMs: minutes * 60000, endsAt: null, taskId: null, taskTitle: '' };
}
export function weekDays(end = dateKey(), count = 7) {
  return Array.from({ length: count }, (_, i) => shiftDate(end, i - count + 1));
}
function localDay(timestamp) {
  const d = new Date(timestamp);
  if (!Number.isFinite(d.getTime())) return null;
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
// Reopened tasks no longer count. Re-completing one moves it to its most recent check-off.
export function taskCompletion(task) {
  if (!task.completed || kindOf(task) !== 'task') return {};
  let day = null;
  for (const [key, log] of Object.entries(logsOf(task))) {
    if (log?.status === 'success' && (!day || key > day)) day = key;
  }
  return { day: day || task.due_date || null, estimated: !day && !!task.due_date };
}

export function activitySeries(tasks, sessions, days, today = dateKey()) {
  const series = new Map(days.map(day => [day, { day, tasks: 0, habits: 0, slips: 0, videos: 0, questions: 0, focusMinutes: 0 }]));
  for (const task of tasks) {
    const logs = logsOf(task);
    const kind = kindOf(task);
    if (kind === 'task') {
      if (isRecurring(task)) {
        for (const [day, log] of Object.entries(logs)) if (series.has(day) && log?.status==='success') series.get(day).tasks++;
        continue;
      }
      const { day } = taskCompletion(task);
      if (series.has(day)) series.get(day).tasks++;
    } else if (kind === 'habit') {
      for (const [day, row] of series) {
        const status = habitStatus(task, day, today);
        if (status === 'success') row.habits++;
        if (status === 'slip') row.slips++;
      }
    } else if (kind === 'course') {
      for (const [day, log] of Object.entries(logs)) {
        if (series.has(day)) {
          const count = (log?.video_ids || []).length;
          if (task.course?.type === 'coding') series.get(day).questions += count;
          else series.get(day).videos += count;
        }
      }
    }
  }
  for (const session of sessions) {
    const day = localDay(session.completed_at);
    if (series.has(day)) series.get(day).focusMinutes += (session.duration_seconds || 0) / 60;
  }
  return [...series.values()].map(d => ({ ...d, focusMinutes: Math.round(d.focusMinutes) }));
}

// The schedule preview only counts open, dated tasks, like the rescheduling queue.
export function taskWeek(tasks, today = dateKey()) {
  const days = weekDays(shiftDate(today, 6));
  const byDate = new Map(days.map(day => [day, []]));
  for (const task of tasks) {
    if (isRecurring(task)) {
      for (const day of days) if (recurrenceMatches(task.recurrence,task.due_date,day) && !occurrenceDone(task,day)) byDate.get(day).push(task);
    } else if (kindOf(task) === 'task' && !task.completed) byDate.get(task.due_date)?.push(task);
  }
  return days.map(day => ({ day, tasks: byDate.get(day) }));
}

export function focusTotals(sessions, today = dateKey()) {
  const start = shiftDate(today, -6);
  let todayCount = 0, todaySeconds = 0, weekSeconds = 0;
  for (const session of sessions) {
    const day = localDay(session.completed_at);
    if (!day || day > today || day < start) continue;
    weekSeconds += session.duration_seconds;
    if (day === today) {
      todayCount++;
      todaySeconds += session.duration_seconds;
    }
  }
  return { todayCount, todayMinutes: Math.round(todaySeconds / 60), weekMinutes: Math.round(weekSeconds / 60) };
}
