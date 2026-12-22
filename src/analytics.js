import { isRecurring, nextOccurrence, occurrenceDone } from './task-recurrence.js';
import { dateKey, shiftDate, dayDiff, kindOf, logsOf, streak, habitProgress, courseStats } from './planning.js';
import { taskCompletion, weekDays } from './workspace-tools.js';

// Calendar boundaries use date keys, so a clock change doesn't move a completion to another day.
export function calendarPeriod(today, unit, back = 0) {
  const date = new Date(today + 'T12:00:00Z');
  let start, end;
  if (unit === 'week') {
    start = shiftDate(today, -((date.getUTCDay() + 6) % 7) - 7 * back);
    end = shiftDate(start, 6);
  } else {
    date.setUTCMonth(date.getUTCMonth() - back, 1);
    start = date.toISOString().slice(0, 10);
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    end = date.toISOString().slice(0, 10);
  }
  const days = weekDays(end, dayDiff(end, start) + 1);
  return { start, end, days, elapsed: days.filter(day => day <= today) };
}

export function taskSnapshot(tasks, today = dateKey()) {
  const byDate = new Map();
  let completed = 0, pending = 0, overdue = 0, estimated = 0, undated = 0;
  for (const task of tasks) {
    if (kindOf(task) !== 'task') continue;
    if (isRecurring(task)) {
      const logs=Object.entries(logsOf(task)).filter(([day,log])=>log?.status==='success' && day<=today);
      for (const [day] of logs) {
        completed++;
        if (!byDate.has(day)) byDate.set(day, []);
        byDate.get(day).push({day, id:task.id, title:task.title, estimated:false});
      }
      const next=nextOccurrence(task.recurrence,task.due_date,today);
      if (next && !occurrenceDone(task,next)) pending++;
      continue;
    }
    if (!task.completed) {
      if (task.due_date && task.due_date < today) overdue++;
      else pending++;
      continue;
    }
    completed++;
    const result = taskCompletion(task);
    if (!result.day || result.day > today) { undated++; continue; }
    if (result.estimated) estimated++;
    if (!byDate.has(result.day)) byDate.set(result.day, []);
    byDate.get(result.day).push({ ...result, id: task.id, title: task.title });
  }
  const count = (unit, back) => calendarPeriod(today, unit, back).elapsed
    .reduce((n, day) => n + (byDate.get(day)?.length || 0), 0);
  return {
    byDate, completed, pending, overdue, estimated, undated, total: completed + pending + overdue,
    week: count('week', 0), lastWeek: count('week', 1), month: count('month', 0), lastMonth: count('month', 1),
  };
}

export function completionBars(snapshot, period, unit) {
  const step = unit === 'week' ? 1 : 7;
  const bars = [];
  for (let i = 0; i < period.days.length; i += step) {
    const days = period.days.slice(i, i + step);
    const items = days.flatMap(day => snapshot.byDate.get(day) || []);
    bars.push({ first: days[0], last: days.at(-1), items, future: i >= period.elapsed.length });
  }
  return bars;
}

export function habitStats(task, today) {
  const { current, best } = habitProgress(task, today);
  return { task, current, best };
}

export function learningStats(task, today) {
  const stats = courseStats(task);
  const active = Object.entries(logsOf(task)).filter(([, log]) =>
    log?.seconds > 0 || log?.video_ids?.length || log?.segments?.length);
  const activity = Object.fromEntries(active.map(([day]) => [day, { status: 'success' }]));
  return { task, stats, current: streak({ activity }, today) };
}
