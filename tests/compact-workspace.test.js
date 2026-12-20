import test from 'node:test';
import assert from 'node:assert/strict';
import { focusTotals, taskWeek } from '../src/workspace-tools.js';
import { upcomingReminders } from '../src/reminder-times.js';

test('schedule preview groups open tasks for today through day six across a year boundary', () => {
  const rows = [
    { id: 1, due_date: '2026-12-31' }, { id: 2, due_date: '2027-01-06' },
    { id: 3, due_date: '2026-12-30' }, { id: 4, due_date: '2027-01-07' },
    { id: 5, due_date: '2026-12-31', completed: true }, { id: 6, due_date: null },
    { id: 7, due_date: '2027-01-01', kind: 'habit' }, { id: 8, due_date: '2027-01-02', kind: 'course' },
  ];
  const week = taskWeek(rows, '2026-12-31');
  assert.deepEqual(week.map(row => row.tasks.map(t => t.id)), [[1], [], [], [], [], [], [2]]);
  assert.equal(week[6].day, '2027-01-06');
});

test('focus metrics use the local completion day and exclude sessions before the week', () => {
  const sessions = [0, 0, -1, -6, -7, 1].map(offset => ({
    completed_at: new Date(2026, 11, 20 + offset, 0, 1).toISOString(), duration_seconds: 1500,
  }));
  assert.deepEqual(focusTotals(sessions, '2026-12-20'), { todayCount: 2, todayMinutes: 50, weekMinutes: 100 });
  assert.equal(focusTotals([], '2026-12-20').todayMinutes, 0);
});

test('alert list orders actual delivery times across midnight and respects the two-day window', () => {
  const today = '2026-12-20';
  const rows = [
    { id: 'tomorrow', due_date: '2026-12-21', reminder_time: '12:30' },
    { id: 'early', due_date: '2026-12-21', reminder_time: '00:10', reminder_lead: 30 },
    { id: 'past', due_date: today, reminder_time: '12:29' },
    { id: 'done', due_date: today, reminder_time: '14:00', completed: true },
    { id: 'later', due_date: '2026-12-22', reminder_time: '00:00' },
    { id: 'habit', kind: 'habit', due_date: today, reminder_time: '13:00', activity: { [today]: { status: 'success' } } },
    { id: 'course', kind: 'course', due_date: today, reminder_time: '14:00', course: {items:[{id:'a', seconds:20}]}, activity: { [today]: {video_ids:['a']} } },
  ];
  const events = upcomingReminders(rows, new Date(today + 'T12:30').getTime(), today);
  assert.deepEqual(events.map(e => e.task.id), ['early', 'tomorrow', 'habit']);
  assert.equal(events[0].at, new Date(today + 'T23:40').getTime());
});
