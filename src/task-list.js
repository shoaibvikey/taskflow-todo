import { isRecurring, nextOccurrence } from './task-recurrence.js';
import {
  assignmentDone, courseStats, dateKey, doneOn, dueVideoAssignments, kindOf,
  matchesTaskPeriod, scheduledOn,
} from './planning.js';

const ranks = { High: 0, Medium: 1, Low: 2 };

function compareTasks(a, b, sort) {
  if (sort === 'Name') return a.title.localeCompare(b.title);
  const due = (a.due_date || '9999').localeCompare(b.due_date || '9999');
  if (sort === 'Priority') return ranks[a.priority] - ranks[b.priority] || due;
  return due || (a.created_at || '').localeCompare(b.created_at || '');
}

function matchesProject(task, view, tab, day) {
  if (!view.startsWith('project:') || task.project_id !== view.slice(8)) return false;
  if (isRecurring(task) && (tab==='Open' || tab==='Completed')) return tab==='Completed' ? matchesTaskPeriod(task,'Completed',day) : !!nextOccurrence(task.recurrence,task.due_date,day);
  if (tab !== 'Open' && tab !== 'Completed') return true;
  const complete = kindOf(task) === 'course' ? courseStats(task).done : doneOn(task, day, day);
  return tab === 'Completed' ? complete : !complete;
}

export function taskListModel(tasks, {
  view = 'all', tab = 'Today', sort = 'Due date', editMode = false, day = dateKey(),
} = {}) {
  const rows = [], completedRows = [];
  const today = view === 'all' && tab === 'Today';
  let total = 0, done = 0;

  for (const task of tasks) {
    // Count the same assignments that appear in Today, even on other tabs.
    const entries = kindOf(task) === 'course'
      ? dueVideoAssignments(task, day).map(video => ({ task, video }))
      : scheduledOn(task, day) ? [{ task, ...(isRecurring(task)?{occurrence:day}:{}) }] : [];
    for (const entry of entries) {
      const complete = entry.video ? assignmentDone(task, entry.video) : doneOn(task, day, day);
      total++;
      if (complete) done++;
      if (today && !editMode) (complete ? completedRows : rows).push(entry);
    }

    if (today) {
      // Editing acts on the course itself, once per course.
      if (editMode && entries.length) rows.push({ task });
    } else if (view === 'all' && matchesTaskPeriod(task, tab, day)) {
      if (isRecurring(task) && !editMode) {
        if (tab==='Completed') {
          for (const [occurrence, log] of Object.entries(task.activity || {}))
            if (log?.status==='success') rows.push({task,occurrence});
        } else {
          const occurrence=nextOccurrence(task.recurrence,task.due_date,tab==='Upcoming' ? new Date(Date.parse(day+'T12:00:00Z')+86400000).toISOString().slice(0,10) : day);
          if (occurrence) rows.push({task,occurrence});
        }
      } else if (tab === 'All tasks' && !editMode && entries.length) rows.push(...entries);
      else rows.push({ task });
    } else if (matchesProject(task, view, tab, day)) {
      if (isRecurring(task) && !editMode) {
        if (tab==='Completed') {
          for (const [occurrence, log] of Object.entries(task.activity || {}))
            if (log?.status==='success') rows.push({task,occurrence});
        } else {
          const occurrence=nextOccurrence(task.recurrence,task.due_date,day);
          if (occurrence) rows.push({task,occurrence});
        }
      } else rows.push({ task });
    }
  }

  const compare = (a, b) => compareTasks(a.task, b.task, sort);
  rows.sort(compare);
  completedRows.sort(compare);
  return { rows, completedRows, total, done };
}
