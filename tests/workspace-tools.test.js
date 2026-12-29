import test from 'node:test';
import assert from 'node:assert/strict';
import { overdueTasks, remainingMs, makeTimer, weekDays, activitySeries } from '../src/workspace-tools.js';

test('only unfinished dated regular tasks before today are rescheduled', () => {
  const tasks = [
    { id: 'old', due_date: '2026-12-18' },
    { id: 'today', due_date: '2026-12-19' },
    { id: 'future', due_date: '2026-12-20' },
    { id: 'done', due_date: '2026-12-10', completed: true },
    { id: 'habit', kind: 'habit', due_date: '2026-12-10' },
    { id: 'course', kind: 'course', due_date: '2026-12-10' },
    { id: 'none', due_date: null },
  ];
  assert.deepEqual(overdueTasks(tasks, '2026-12-19').map(t => t.id), ['old']);
});

test('timer uses deadlines when running and saved time when paused', () => {
  const timer = makeTimer('focus', 25);
  assert.equal(timer.remainingMs, 1500000);
  assert.equal(remainingMs({ ...timer, endsAt: 5000 }, 3000), 2000);
  assert.equal(remainingMs({ ...timer, endsAt: 5000 }, 6000), 0);
  assert.equal(remainingMs({ ...timer, remainingMs: 1234 }, 6000), 1234);
});

test('weekly window crosses year boundaries', () => {
  assert.deepEqual(weekDays('2027-01-02', 3), ['2026-12-31', '2027-01-01', '2027-01-02']);
});

test('analytics separates completed tasks, habit outcomes, videos and focus time', () => {
  const tasks = [
    { kind: 'task', completed: true, due_date: '2026-12-17', activity: { '2026-12-18': { status: 'success' } } },
    { kind: 'task', completed: false, due_date: '2026-12-18' },
    { kind: 'habit', activity: { '2026-12-18': { status: 'success' }, '2026-12-19': { status: 'slip' } } },
    { kind: 'course', activity: { '2026-12-19': { video_ids: ['a','b'] } } },
    { kind: 'task', completed: true, due_date: '2026-12-19' },
  ];
  const sessions = [{ completed_at: new Date(2026, 11, 19, 12).toISOString(), duration_seconds: 1500 }];
  assert.deepEqual(activitySeries(tasks, sessions, ['2026-12-18','2026-12-19'], '2026-12-19'), [
    { day: '2026-12-18', tasks: 1, habits: 1, slips: 0, videos: 0, questions: 0, focusMinutes: 0 },
    { day: '2026-12-19', tasks: 1, habits: 0, slips: 1, videos: 2, questions: 0, focusMinutes: 25 },
  ]);
});
