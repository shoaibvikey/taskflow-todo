import { shiftDate, kindOf, habitStatus, videoSchedule, assignmentDone, doneOn } from './planning.js';
import { isRecurring, recurrenceMatches } from './task-recurrence.js';

export function monthStart(day) { return day.slice(0, 7) + '-01'; }
export function mondayOf(day) {
  const weekday = (new Date(day + 'T12:00:00Z').getUTCDay() + 6) % 7;
  return shiftDate(day, -weekday);
}
export function shiftMonth(day, amount) {
  const d = new Date(day + 'T12:00:00Z'), original = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + amount);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(original, last));
  return d.toISOString().slice(0, 10);
}
export function calendarDays(day, mode) {
  if (mode === 'week') {
    const first = mondayOf(day);
    return Array.from({length: 7}, (_, i) => shiftDate(first, i));
  }
  const first = monthStart(day), start = mondayOf(first);
  const next = shiftMonth(first, 1);
  const last = shiftDate(next, -1);
  const days = [];
  for (let d = start; d <= last || days.length % 7 !== 0; d = shiftDate(d, 1)) days.push(d);
  return days;
}

// Build the visible range once, including course assignments on their planned dates.
export function calendarEntries(tasks, days, today) {
  const entries = Object.fromEntries(days.map(day => [day, []]));
  const unscheduled = [];
  for (const task of tasks) {
    const kind = kindOf(task);
    if (kind === 'course') {
      for (const video of videoSchedule(task)) {
        if (entries[video.day]) entries[video.day].push({task, video, complete: assignmentDone(task, video)});
      }
    } else if (kind === 'habit') {
      for (const day of days) if (!task.due_date || day >= task.due_date)
        entries[day].push({task, occurrence: day, complete: habitStatus(task, day, today) === 'success'});
    } else if (isRecurring(task)) {
      for (const day of days) if (recurrenceMatches(task.recurrence, task.due_date, day))
        entries[day].push({task, occurrence: day, complete: doneOn(task, day, today)});
    } else if (task.due_date && entries[task.due_date]) {
      entries[task.due_date].push({task, complete: !!task.completed});
    } else if (!task.due_date) unscheduled.push({task, complete: !!task.completed});
  }
  const compare = (a, b) => (a.task.reminder_time || '99').localeCompare(b.task.reminder_time || '99') ||
    a.task.title.localeCompare(b.task.title);
  Object.values(entries).forEach(list => list.sort(compare));
  unscheduled.sort(compare);
  return {entries, unscheduled};
}
