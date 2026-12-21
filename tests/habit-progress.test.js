import test from 'node:test';
import assert from 'node:assert/strict';
import { dayDiff, doneOn, habitProgress, habitStatus, streak, toggleHabit, withLog } from '../src/planning.js';
import { habitStats, learningStats } from '../src/analytics.js';
import { activitySeries, weekDays } from '../src/workspace-tools.js';
import { taskListModel } from '../src/task-list.js';

const empty = { current: 0, best: 0, total: 0, lastSeven: 0 };
for (const mode of ['build', 'quit']) {
  const habit = { kind: 'habit', habit_mode: mode, due_date: '2024-02-28', activity: Object.freeze({}) };

  test(mode + ' habits count finished days across leap day without writing check-ins', () => {
    const today = '2024-03-01';
    assert.deepEqual(habitProgress(habit, '2024-02-27'), empty);
    assert.deepEqual(habitProgress(habit, habit.due_date), empty);
    assert.equal(habitStatus(habit, '2024-02-27', today), null);
    assert.equal(doneOn(habit, '2024-02-29', today), true);
    assert.equal(habitStatus(habit, today, today), null);
    assert.equal(habitStatus(habit, '2024-03-02', today), null);
    assert.deepEqual(habitProgress(habit, today), { current: 2, best: 2, total: 2, lastSeven: 2 });
    assert.equal(taskListModel([habit], {day: today}).done, 0);
    assert.deepEqual(habit.activity, {});
  });

  test(mode + ' habits allow early completion, a break today, undo and an automatic new run', () => {
    const today = '2024-03-06';
    const complete = toggleHabit(habit, today, 'success');
    assert.equal(taskListModel([complete], {day: today}).done, 1);
    assert.deepEqual(habitProgress(complete, today), { current: 8, best: 8, total: 8, lastSeven: 7 });
    const broken = toggleHabit(complete, today, 'slip');
    assert.deepEqual(habitProgress(broken, today), { current: 0, best: 7, total: 7, lastSeven: 6 });
    assert.equal(streak(broken, '2024-03-07'), 0);
    assert.equal(streak(broken, '2024-03-08'), 1);
    assert.equal(streak(toggleHabit(broken, today, 'slip'), today), 7);
    assert.equal(streak(withLog(broken, today, null), '2024-03-08'), 9);
  });
}

test('calendar, habit totals and Analytics agree across consecutive misses and year boundaries', () => {
  const habit = { kind: 'habit', due_date: '2026-12-28', activity: {
    '2026-12-26': {status:'success'}, '2026-12-27': {status:'slip'},
    '2026-12-31': {status:'slip'}, '2027-01-01': {status:'slip'},
    '2027-01-03': {status:'success'}, '2027-01-05': {status:'success'},
  }};
  const today = '2027-01-04';
  const days = weekDays(today, 7);
  const rows = activitySeries([habit], [], days, today);
  assert.deepEqual(rows.map(r => r.habits), [1,1,0,0,1,1,0]);
  assert.deepEqual(rows.map(r => r.slips), [0,0,1,1,0,0,0]);
  assert.deepEqual(habitProgress(habit, today), {current:2, best:3, total:5, lastSeven:4});
  assert.deepEqual(habitStats(habit, today), {task:habit, current:2, best:3});
  assert.equal(activitySeries([habit], [], ['2026-12-30'], today)[0].habits, 1);
  assert.equal(habitStatus(habit, '2027-01-05', today), null);
});

test('long streaks have no cutoff and other activity types still require explicit progress', () => {
  const today = '2027-01-01', due_date = '1990-01-01';
  assert.equal(streak({kind:'habit', due_date}, today), dayDiff(today, due_date));
  assert.equal(learningStats({kind:'course', due_date, activity:{}}, today).current, 0);
  assert.equal(doneOn({kind:'task', due_date}, '2026-12-31', today), false);
  assert.deepEqual(habitProgress({kind:'habit', activity:{}}, today), empty);
});
