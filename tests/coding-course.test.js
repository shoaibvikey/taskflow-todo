import test from 'node:test';
import assert from 'node:assert/strict';
import { codingCoursePlan, codingFinishDate, codingProblemUrl } from '../src/coding-course.js';
import { courseStats, videoSchedule, assignmentDone, toggleAssignment, dueVideoAssignments } from '../src/planning.js';
import { calendarEntries } from '../src/task-calendar.js';
import { taskListModel } from '../src/task-list.js';
import { activitySeries } from '../src/workspace-tools.js';
import { learningStats } from '../src/analytics.js';
import { isPlayable } from '../src/video-utils.js';

const input={platform:'leetcode',title:'Arrays',count:5,start:'2026-12-29',mode:'end',end:'2027-01-02',daily:2};
const taskFor = options => ({id:'course',kind:'course',title:'Arrays',due_date:input.start,
  course:codingCoursePlan({...input,...options}),activity:{}});

test('finish-date plans distribute whole questions across inclusive dates',()=>{
  const task=taskFor(), schedule=videoSchedule(task);
  assert.equal(courseStats(task).end,'2027-01-02');
  assert.deepEqual(schedule.map(q=>q.day),['2026-12-29','2026-12-30','2026-12-31','2027-01-01','2027-01-02']);
  assert.equal(new Set(schedule.map(q=>q.id)).size,5);
  assert.equal(schedule[0].title,'Question 1');
});

test('daily pace calculates the finish and handles a partial final day',()=>{
  const task=taskFor({mode:'daily'}), schedule=videoSchedule(task);
  assert.equal(codingFinishDate(input.start,5,2),'2026-12-31');
  assert.equal(courseStats(task).end,'2026-12-31');
  assert.deepEqual(schedule.map(q=>q.day),['2026-12-29','2026-12-29','2026-12-30','2026-12-30','2026-12-31']);
});

test('question completion flows through tasks, calendar, analytics and reminders',()=>{
  let task=taskFor({platform:'codechef',mode:'daily'});
  const [q]=videoSchedule(task);
  task=toggleAssignment(task,q,'2026-12-29');
  assert.equal(assignmentDone(task,q),true);
  assert.equal(courseStats(task).percent,20);
  assert.equal(learningStats(task,'2026-12-29').current,1);
  assert.equal(activitySeries([task],[],['2026-12-29'])[0].questions,1);
  assert.equal(activitySeries([task],[],['2026-12-29'])[0].videos,0);
  assert.equal(calendarEntries([task],['2026-12-29'],'2026-12-29').entries['2026-12-29'][0].complete,true);
  assert.equal(taskListModel([task],{day:'2026-12-29'}).done,1);
  assert.equal(dueVideoAssignments(task,'2026-12-30').some(v=>v.id===q.id),false);
  for (const item of videoSchedule(task)) if(!assignmentDone(task,item)) task=toggleAssignment(task,item,'2026-12-30');
  assert.equal(courseStats(task).done,true);
  task=toggleAssignment(task,q,'2026-12-31');
  assert.equal(courseStats(task).videos,4);
  assert.equal(isPlayable(task,task.course.items[9]||{id:'question-10'}),false);
});

test('validate limits, dates, platform and safe problem links',()=>{
  for (const change of [{count:0},{count:1001},{count:1.5},{platform:'other'},{title:' '},
    {start:'2026-02-30'},{end:'2026-12-28'},{mode:'daily',daily:0},{end:'2040-01-01'}])
    assert.throws(()=>codingCoursePlan({...input,...change}));
  assert.ok(codingProblemUrl('leetcode','https://leetcode.com/problems/two-sum/'));
  assert.equal(codingProblemUrl('leetcode','https://leetcode.com.evil.test/'),null);
  assert.equal(codingProblemUrl('leetcode','javascript:alert(1)'),null);
  assert.equal(codingProblemUrl('codechef','https://leetcode.com/problems/two-sum/'),null);
  assert.equal(codingProblemUrl('codechef','https://www.codechef.com/problems/TEST'), 'https://www.codechef.com/problems/TEST');
});
