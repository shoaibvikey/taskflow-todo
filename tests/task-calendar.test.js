import test from 'node:test';
import assert from 'node:assert/strict';
import { calendarDays, calendarEntries, mondayOf, shiftMonth } from '../src/task-calendar.js';

test('month grids cover whole Monday-first weeks and handle leap years', () => {
  const days = calendarDays('2028-02-15', 'month');
  assert.equal(days[0], '2028-01-31');
  assert.equal(days.at(-1), '2028-03-05');
  assert.equal(days.length, 35);
  assert.equal(mondayOf('2026-12-27'), '2026-12-21');
  assert.equal(calendarDays('2026-12-27', 'week').at(-1), '2026-12-27');
  assert.equal(shiftMonth('2028-01-31', 1), '2028-02-29');
  assert.equal(shiftMonth('2026-01-31', -1), '2025-12-31');
});

test('calendar expands recurrence, preserves completion and lists undated tasks separately', () => {
  const days = calendarDays('2026-12-24', 'week');
  const tasks = [
    {id:'r',title:'Thursday',due_date:'2026-12-03',recurrence:{frequency:'weekly',weekdays:[3]},activity:{'2026-12-24':{status:'success'}}},
    {id:'t',title:'One off',due_date:'2026-12-25'},
    {id:'u',title:'Unscheduled'},
    {id:'h',title:'Habit',kind:'habit',due_date:'2026-12-26'},
    {id:'past',title:'Past',due_date:'2026-11-01'}
  ];
  const {entries,unscheduled} = calendarEntries(tasks,days,'2026-12-25');
  assert.deepEqual(entries['2026-12-24'].map(e=>[e.task.id,e.complete]), [['r',true]]);
  assert.deepEqual(entries['2026-12-25'].map(e=>e.task.id), ['t']);
  assert.deepEqual(entries['2026-12-26'].map(e=>e.task.id), ['h']);
  assert.deepEqual(unscheduled.map(e=>e.task.id), ['u']);
});

test('course video assignments appear on their planned dates', () => {
  const task = {id:'c',kind:'course',title:'Course',due_date:'2026-12-21',
    course:{start_date:'2026-12-21',pace:'videos',target:1,items:[{id:'v1',title:'One',seconds:60},{id:'v2',title:'Two',seconds:60}]},
    activity:{'2026-12-21':{video_ids:['v1']}}};
  const {entries} = calendarEntries([task],calendarDays('2026-12-24','week'),'2026-12-25');
  assert.equal(entries['2026-12-21'][0].video.title,'One');
  assert.equal(entries['2026-12-21'][0].complete,true);
  assert.equal(entries['2026-12-22'][0].video.title,'Two');
});
