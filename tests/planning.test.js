import test from 'node:test';
import assert from 'node:assert/strict';
import { dateKey, fullDateLabel, shiftDate, dayDiff, heatmapWindow, matchesTaskPeriod, withLog, streak, parseYoutubeUrl, manualItems, courseStats, planForDay, scheduledOn, doneOn } from '../src/planning.js';

test('finish dates show the day, month and year',()=>{
  assert.equal(fullDateLabel('2027-02-05'),'5 February 2027');
  assert.equal(fullDateLabel(''),'');
});

test('calendar dates remain stable across month and DST boundaries',()=>{
  assert.equal(shiftDate('2026-03-08',1),'2026-03-09');
  assert.equal(dayDiff('2026-04-01','2026-03-30'),2);
});
test('heatmap shows only the last three calendar months, aligned to weeks',()=>{
  const {start,end,weeks,days}=heatmapWindow('2026-12-19');
  assert.equal(start,'2026-09-19');
  assert.equal(end,'2026-12-19');
  assert.equal(days.length,weeks*7);
  assert.equal(days.find(Boolean),start);
  assert.equal(days.filter(Boolean).at(-1),end);
  assert.ok(days.filter(Boolean).every(day=>day>=start&&day<=end));
  assert.equal(days.indexOf(start),5);
  assert.equal(heatmapWindow('2024-05-31').start,'2024-02-29');
  assert.equal(heatmapWindow('2026-05-31').start,'2026-02-28');
});
test('compact heatmaps cover two calendar months and align to weeks',()=>{
  const {start,end,weeks,days}=heatmapWindow('2026-12-19',2);
  assert.equal(start,'2026-10-19');
  assert.equal(end,'2026-12-19');
  assert.equal(days.length,weeks*7);
  assert.equal(days.find(Boolean),start);
  assert.equal(days.filter(Boolean).at(-1),end);
  assert.ok(weeks<=10);
  assert.equal(heatmapWindow('2026-04-30',2).start,'2026-02-28');
});
test('habit history supports successes, slips and undo',()=>{
  let t={kind:'habit',due_date:dateKey(-5),activity:{}};
  t=withLog(t,dateKey(-1),{status:'success'});
  t=withLog(t,dateKey(),{status:'success'});
  assert.equal(streak(t),6);assert.equal(doneOn(t),true);assert.equal(scheduledOn(t),true);
  t=withLog(t,dateKey(),{status:'slip'});assert.equal(doneOn(t),false);
  assert.equal(streak(t),0);
  t=withLog(t,dateKey(),null);assert.equal(t.activity[dateKey()],undefined);
  assert.equal(streak(t),5);
});
test('task periods include today, future, and completed work',()=>{
  const day='2026-12-19';
  const task={kind:'task',due_date:day,completed:false};
  assert.equal(matchesTaskPeriod(task,'Today',day),true);
  assert.equal(matchesTaskPeriod({...task,completed:true},'Completed',day),true);
  assert.equal(matchesTaskPeriod({...task,due_date:'2026-12-20'},'Upcoming',day),true);
  assert.equal(matchesTaskPeriod({...task,due_date:null},'All tasks',day),true);
  assert.equal(matchesTaskPeriod({...task,kind:'habit'},'Today',day),true);
  const course={kind:'course',course:{pace:'days',target:2,start_date:day,items:manualItems(2,2)},activity:{}};
  assert.equal(matchesTaskPeriod(course,'Today',day),true);
  assert.equal(matchesTaskPeriod(course,'Upcoming',day),true);
  assert.equal(matchesTaskPeriod(course,'Completed',day),false);
});
test('YouTube parser validates hosts and supports playlist and short links',()=>{
  assert.deepEqual(parseYoutubeUrl('https://youtu.be/dQw4w9WgXcQ'),{type:'video',id:'dQw4w9WgXcQ'});
  assert.equal(parseYoutubeUrl('https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PLabcdefghijk').type,'playlist');
  assert.throws(()=>parseYoutubeUrl('https://youtube.com.evil.example/watch?v=dQw4w9WgXcQ'));
});
test('100 hours over 50 days produces a two-hour daily schedule',()=>{
  const t={kind:'course',due_date:'2026-01-01',course:{items:manualItems(100,100),pace:'days',target:50,start_date:'2026-01-01'},activity:{}};
  const s=courseStats(t);assert.equal(s.target,7200);assert.equal(s.end,'2026-02-19');
  assert.equal(planForDay(t,'2026-01-01').items.length,2);
  assert.equal(planForDay(t,'2026-01-01').amount,7200);
  assert.equal(planForDay(t,'2026-02-20').items.length,0);
});
test('video pace and logged progress are counted once',()=>{
  const t={kind:'course',course:{items:manualItems(5,5),pace:'videos',target:2,start_date:'2026-01-01'},activity:{'2026-01-01':{video_ids:['manual-1']}}};
  assert.equal(courseStats(t).videos,1);assert.equal(courseStats(t).days,3);
  assert.equal(planForDay(t,'2026-01-03').items.length,1);
});
