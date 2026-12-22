import { isRecurring, recurrenceMatches, occurrenceDone } from './task-recurrence.js';
import { dateKey, shiftDate, kindOf, logsOf, courseStats } from './planning.js';

export function dueOccurrences(task, today = dateKey()) {
  if(!task.reminder_time||!task.due_date) return [];
  const kind=kindOf(task);
  const dates=isRecurring(task)?[today,shiftDate(today,1)].filter(d=>recurrenceMatches(task.recurrence,task.due_date,d)) : kind==='task'?[task.due_date]:[today,shiftDate(today,1)].filter(d=>d>=task.due_date);
  return dates.filter(day=>isRecurring(task)?!occurrenceDone(task,day):kind==='task'?!task.completed:kind==='habit'?!logsOf(task)[day]:!courseStats(task).done)
    .map(day=>({day,at:new Date(day+'T'+task.reminder_time+':00').getTime()-(task.reminder_lead||0)*60000}));
}

// Use the actual alert time, including early reminders that cross midnight.
export function upcomingReminders(tasks, now, today) {
  const end = new Date(shiftDate(today, 2) + 'T00:00:00').getTime();
  return tasks.flatMap(task => dueOccurrences(task, today).map(event => ({ ...event, task })))
    .filter(event => event.at >= now && event.at < end)
    .sort((a, b) => a.at - b.at);
}
