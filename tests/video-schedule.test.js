import test from 'node:test';
import assert from 'node:assert/strict';
import { videoSchedule, dueVideoAssignments, assignmentDone, completeAssignment, toggleAssignment, shiftDate, courseStats } from '../src/planning.js';
import { isPlayable, videoEmbedUrl, playerErrorMessage } from '../src/video-utils.js';

function course(count, pace, target) {
  return {kind:'course',course:{pace,target,start_date:'2026-01-01',
    items:Array.from({length:count},(_,i)=>({id:'video-'+i,title:'Lesson '+(i+1),seconds:60+i}))},activity:{}};
}

test('100 videos in 100 days assigns exactly one whole video each day',()=>{
  const t=course(100,'days',100), schedule=videoSchedule(t);
  assert.equal(schedule.length,100);
  schedule.forEach((v,i)=>{
    assert.equal(v.day,shiftDate('2026-01-01',i));
    assert.equal(v.start,0);assert.equal(v.end,v.seconds);
    assert.equal(dueVideoAssignments(t,v.day).filter(x=>x.day===v.day).length,1);
  });
});

test('day and video paces preserve order and distribute whole videos',()=>{
  const days=videoSchedule(course(5,'days',2));
  assert.deepEqual(days.map(v=>v.day),['2026-01-01','2026-01-01','2026-01-01','2026-01-02','2026-01-02']);
  const videos=videoSchedule(course(5,'videos',2));
  assert.deepEqual(videos.map(v=>v.day),['2026-01-01','2026-01-01','2026-01-02','2026-01-02','2026-01-03']);
  const spread=videoSchedule(course(2,'days',5));
  assert.deepEqual(spread.map(v=>v.day),['2026-01-01','2026-01-05']);
});

test('missed videos stay available and marking and undoing updates progress',()=>{
  const t=course(3,'days',3), [first]=videoSchedule(t);
  let updated=completeAssignment(t,first,'2026-01-02');
  assert.equal(assignmentDone(updated,first),true);
  assert.equal(courseStats(updated).videos,1);
  assert.equal(dueVideoAssignments(updated,'2026-01-02').some(v=>v.id===first.id),false);
  assert.equal(dueVideoAssignments(t,'2026-01-02').length,2);
  updated=toggleAssignment(updated,first,'2026-01-02');
  assert.equal(assignmentDone(updated,first),false);
  assert.equal(courseStats(updated).videos,0);
});

test('hour plans split videos into playable segments and track each once',()=>{
  const t={kind:'course',course:{pace:'hours',target:1,start_date:'2026-01-01',items:[{id:'abcdefghijk',title:'Long',seconds:5400}]},activity:{}};
  const [a,b]=videoSchedule(t);
  assert.deepEqual([a.day,a.start,a.end,b.day,b.start,b.end],['2026-01-01',0,3600,'2026-01-02',3600,5400]);
  let updated=completeAssignment(t,a,'2026-01-01');
  updated=completeAssignment(updated,a,'2026-01-01');
  assert.equal(courseStats(updated).seconds,3600);
  assert.equal(assignmentDone(updated,b),false);
  updated=completeAssignment(updated,b,'2026-01-02');
  assert.equal(courseStats(updated).done,true);
  updated=toggleAssignment(updated,a,'2026-01-02');
  assert.equal(courseStats(updated).seconds,1800);
});

test('embeds only validated IDs on the privacy-enhanced HTTPS host',()=>{
  const url=new URL(videoEmbedUrl('RJ733wzbNoA',30,90,120));
  assert.equal(url.origin,'https://www.youtube-nocookie.com');
  assert.equal(url.pathname,'/embed/RJ733wzbNoA');
  assert.equal(url.searchParams.get('start'),'30');
  assert.equal(url.searchParams.get('end'),'90');
  assert.equal(videoEmbedUrl('../evil'),null);
  assert.equal(isPlayable({course:{estimated:true}},{id:'RJ733wzbNoA'}),false);
  const apiUrl=new URL(videoEmbedUrl('RJ733wzbNoA',0,0,0,'https://example.com'));
  assert.equal(apiUrl.searchParams.get('enablejsapi'),'1');
  assert.equal(apiUrl.searchParams.get('origin'),'https://example.com');
});

test('player errors explain unavailable and embedding-restricted videos',()=>{
  assert.match(playerErrorMessage(101),/does not allow/);
  assert.equal(playerErrorMessage(150),playerErrorMessage(101));
  assert.match(playerErrorMessage(100),/unavailable or private/);
  assert.match(playerErrorMessage(153),/verify/);
});
