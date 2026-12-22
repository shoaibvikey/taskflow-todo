import test from 'node:test';
import assert from 'node:assert/strict';
import { recurrenceMatches as matches, nextOccurrence, isRecurring } from '../src/task-recurrence.js';
import { scheduledOn, doneOn, matchesTaskPeriod } from '../src/planning.js';
import { taskListModel } from '../src/task-list.js';
import { dueOccurrences } from '../src/reminder-times.js';
import { overdueTasks, activitySeries } from '../src/workspace-tools.js';
import { taskSnapshot } from '../src/analytics.js';

const task={id:'r',kind:'task',title:'Review',due_date:'2026-01-01',completed:false,activity:{},
  recurrence:{frequency:'weekly',interval:1,weekdays:[3]},reminder_time:'09:00'};
test('weekly schedules honor start, interval, selected weekdays, months and end',()=>{
  const r={frequency:'weekly',interval:2,weekdays:[3],months:[1,2],until:'2026-02-28'};
  assert.equal(matches(r,'2026-01-01','2026-01-01'),true);
  assert.equal(matches(r,'2026-01-01','2026-01-08'),false);
  assert.equal(matches(r,'2026-01-01','2026-01-15'),true);
  assert.equal(matches(r,'2026-01-01','2026-03-12'),false);
  assert.equal(nextOccurrence(r,'2026-01-01','2026-01-02'),'2026-01-15');
  assert.equal(nextOccurrence(r,'2026-01-01','2026-03-01'),null);
});
test('monthly dates skip short months, ordinal weekdays and leap years work',()=>{
  assert.equal(nextOccurrence({frequency:'monthly',day:31},'2026-01-01','2026-02-01'),'2026-03-31');
  assert.equal(nextOccurrence({frequency:'monthly',monthMode:'weekday',ordinal:-1,weekday:3},'2026-01-01','2026-02-01'),'2026-02-26');
  assert.equal(nextOccurrence({frequency:'monthly',monthMode:'weekday',ordinal:5,weekday:0},'2026-01-01','2026-02-01'),'2026-03-30');
  assert.equal(nextOccurrence({frequency:'yearly'},'2024-02-29','2025-01-01'),'2028-02-29');
  assert.equal(nextOccurrence({frequency:'yearly',interval:4,months:[6],day:7},'2026-01-01','2027-01-01'),'2030-06-07');
});
test('occurrences have independent completion and are never moved as overdue tasks',()=>{
  const t={...task,activity:{'2026-01-01':{status:'success'}}};
  assert.equal(isRecurring(t),true);
  assert.equal(scheduledOn(t,'2026-01-08'),true);
  assert.equal(scheduledOn(t,'2026-01-09'),false);
  assert.equal(doneOn(t,'2026-01-01'),true);
  assert.equal(doneOn(t,'2026-01-08'),false);
  assert.equal(matchesTaskPeriod(t,'Completed','2026-01-08'),true);
  assert.equal(taskListModel([t],{day:'2026-01-08'}).rows[0].occurrence,'2026-01-08');
  assert.equal(taskListModel([t],{day:'2026-01-09',tab:'Upcoming'}).rows[0].occurrence,'2026-01-15');
  assert.deepEqual(overdueTasks([t],'2026-01-09'),[]);
  assert.deepEqual(dueOccurrences(t,'2026-01-08').map(x=>x.day),['2026-01-08']);
  assert.equal(taskSnapshot([t],'2026-01-08').month,1);
  assert.equal(activitySeries([t],[],['2026-01-01','2026-01-08'])[0].tasks,1);
});
test('invalid dates and empty rules do not create occurrences',()=>{
  assert.equal(matches({frequency:'daily'},'2026-02-30','2026-03-01'),false);
  assert.equal(nextOccurrence(null,'2026-01-01','2026-01-01'),null);
  assert.equal(matches({frequency:'daily',interval:3},'2026-01-01','2026-01-04'),true);
});

test('multiple monthly dates recur independently and skip dates absent from a month',()=>{
  const r={frequency:'monthly',days:[25,7,31],interval:1};
  assert.equal(matches(r,'2026-01-01','2026-01-07'),true);
  assert.equal(matches(r,'2026-01-01','2026-01-25'),true);
  assert.equal(matches(r,'2026-01-01','2026-01-08'),false);
  assert.equal(nextOccurrence(r,'2026-01-01','2026-01-08'),'2026-01-25');
  assert.equal(nextOccurrence(r,'2026-01-01','2026-01-26'),'2026-01-31');
  assert.equal(nextOccurrence(r,'2026-01-01','2026-02-26'),'2026-03-07');
  assert.equal(nextOccurrence({...r,until:'2026-02-10'},'2026-01-01','2026-02-08'),null);
});
test('multiple dates respect yearly months and legacy single dates still work',()=>{
  const r={frequency:'yearly',months:[3,6],days:[2,15]};
  assert.equal(nextOccurrence(r,'2026-01-01','2026-03-03'),'2026-03-15');
  assert.equal(nextOccurrence(r,'2026-01-01','2026-03-16'),'2026-06-02');
  assert.equal(nextOccurrence({frequency:'monthly',day:12},'2026-01-01','2026-01-13'),'2026-02-12');
  assert.equal(nextOccurrence({frequency:'monthly',days:[1,10],monthMode:'weekday',ordinal:2,weekday:3},'2026-01-01','2026-01-02'),'2026-01-08');
});
