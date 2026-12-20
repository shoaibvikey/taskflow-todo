import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarPeriod, taskSnapshot, completionBars, habitStats, learningStats } from '../src/analytics.js';
import { activitySeries } from '../src/workspace-tools.js';

const done = { status: 'success' };

test('weeks start on Monday, span years and exclude days that have not happened', () => {
  const week = calendarPeriod('2027-01-01', 'week');
  assert.equal(week.start, '2026-12-28');
  assert.equal(week.end, '2027-01-03');
  assert.equal(week.elapsed.length, 5);
  assert.equal(calendarPeriod('2027-01-04', 'week', 1).end, '2027-01-03');
  assert.equal(calendarPeriod('2027-01-04', 'week').elapsed.length, 1);
  assert.equal(calendarPeriod('2027-01-01', 'month', 1).start, '2026-12-01');
});

test('monthly bars include the last partial week, leap day and no out-of-month dates', () => {
  for (const [today, last] of [['2024-03-31',29],['2025-03-31',28],['2026-12-01',30],['2027-01-01',31]]) {
    const month = calendarPeriod(today, 'month', 1);
    assert.equal(month.days.length, last);
    const tasks = month.days.map((day, id) => ({id, completed:true, activity:{[day]:done}}));
    const snapshot = taskSnapshot(tasks, today);
    const bars = completionBars(snapshot, month, 'month');
    assert.equal(bars.length, Math.ceil(last / 7));
    assert.deepEqual(bars.flatMap(b => b.items.map(i => i.day)), month.days);
    assert.equal(snapshot.lastMonth, last);
    assert.equal(snapshot.month, 0);
  }
});

test('totals and drill-down use the last check-off once, with older estimates and reopened tasks separated', () => {
  const today = '2027-01-01';
  const tasks = [
    { id:1, completed:true, due_date:'2026-12-15', activity:{'2026-12-30':done, [today]:done} },
    { id:2, completed:false, due_date:today, activity:{'2026-12-31':done} },
    { id:3, completed:true, due_date:'2026-12-31' },
    { id:4, completed:true, due_date:null },
    { id:5, completed:true, due_date:'2027-01-02' },
    { id:6, completed:false, due_date:'2026-12-31' },
    { id:7, completed:true, kind:'habit', activity:{[today]:done} },
    { id:8, completed:true, kind:'course', activity:{[today]:{video_ids:['a']}} },
  ];
  const snapshot = taskSnapshot(tasks, today);
  assert.equal(snapshot.week, 2);
  assert.equal(snapshot.month, 1);
  assert.equal(snapshot.lastMonth, 1);
  assert.equal(snapshot.completed, 4);
  assert.equal(snapshot.pending, 1);
  assert.equal(snapshot.overdue, 1);
  assert.equal(snapshot.total, 6);
  assert.equal(snapshot.estimated, 1);
  assert.equal(snapshot.undated, 2);
  const period = calendarPeriod(today, 'week');
  const bars = completionBars(snapshot, period, 'week');
  assert.deepEqual(bars.flatMap(bar => bar.items.map(item => item.id)), [3,1]);
  assert.equal(bars[5].future, true);
  assert.deepEqual(bars.slice(0,5).map(b => b.items.length), activitySeries(tasks, [], period.elapsed).map(d => d.tasks));
});

test('habit streaks use consecutive successes, exclude future dates and keep the personal best after a slip', () => {
  const stats = habitStats({activity:{
    '2026-12-27':done, '2026-12-28':done, '2026-12-29':done,
    '2026-12-30':{status:'slip'}, '2026-12-31':done, '2027-01-01':done, '2027-01-03':done,
  }}, '2027-01-02');
  assert.equal(stats.current, 2);
  assert.equal(stats.best, 3);
});

test('course progress respects the selected pace and counts study days, including time logs', () => {
  const course = {pace:'videos', items:[{id:'a',seconds:600},{id:'b',seconds:1800}]};
  const activity = {'2026-12-29':{video_ids:[]}, '2026-12-30':{video_ids:['a']}, '2026-12-31':{seconds:120}};
  const videos = learningStats({course, activity}, '2026-12-31');
  assert.equal(videos.stats.percent, 50);
  assert.equal(videos.current, 2);
  const hours = learningStats({course:{...course,pace:'hours'}, activity}, '2027-01-01');
  assert.equal(hours.stats.percent, 30);
  assert.equal(hours.current, 2);
  assert.equal(learningStats({course,activity}, '2027-01-02').current, 0);
});
