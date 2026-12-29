import { isRecurring, recurrenceMatches, nextOccurrence } from './task-recurrence.js';
export function dateKey(offset = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offset);
  return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-');
}
export function shiftDate(key, days) {
  const d = new Date(key + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
export function dayDiff(a,b) { return Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000); }
export function dateLabel(value) {
  if (!value) return 'No due date';
  if (value === dateKey()) return 'Today';
  if (value === dateKey(1)) return 'Tomorrow';
  if (value === dateKey(-1)) return 'Yesterday';
  return new Date(value+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric'});
}
export function fullDateLabel(value) {
  if (!value) return '';
  return new Date(value+'T12:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'});
}
export function kindOf(t) { return t.kind || 'task'; }
export function logsOf(t) { return t.activity || {}; }
export function withLog(t, day, log) {
  const activity = {...logsOf(t)};
  if (log) activity[day] = log; else delete activity[day];
  return {...t, activity};
}
export function courseStats(t) {
  const c = t.course || {};
  const items = c.items || [];
  const logs = Object.values(logsOf(t));
  const coding = c.type === 'coding';
  // Course assignments share the existing video_ids storage format for compatibility with reminders.
  const watched = new Set(logs.flatMap(l => l.video_ids || []));
  const totalSeconds = items.reduce((n,i)=>n+(i.seconds||0),0);
  const seconds = Math.min(totalSeconds, logs.reduce((n,l)=>n+(l.seconds||0),0) + items.filter(i=>watched.has(i.id)).reduce((n,i)=>n+(i.seconds||0),0));
  const videos = items.filter(i=>watched.has(i.id)).length;
  const byVideos = coding || c.pace === 'videos';
  const total = byVideos ? items.length : totalSeconds;
  const progress = byVideos ? videos : seconds;
  const days = c.pace === 'days' ? Math.max(1, Math.ceil(c.target || 1)) : Math.max(1, Math.ceil(total / Math.max(1, (c.target||1)*(byVideos?1:3600))));
  const start = c.start_date || t.due_date || dateKey();
  const end = shiftDate(start,days-1);
  const dayIndex = Math.max(0,dayDiff(dateKey(),start));
  const remainingDays = Math.max(1,days-dayIndex);
  const target = c.pace === 'days' ? Math.ceil(total/days) : (c.target||1)*(byVideos?1:3600);
  const todayLog = logsOf(t)[dateKey()] || {};
  const today = byVideos ? (todayLog.video_ids||[]).length : (todayLog.seconds||0) + items.filter(i=>(todayLog.video_ids||[]).includes(i.id)).reduce((n,i)=>n+i.seconds,0);
  return {items,watched,totalSeconds,seconds,videos,byVideos,total,progress,days,start,end,target,today,remainingDays,catchUp:Math.ceil(Math.max(0,total-progress)/remainingDays),percent:total?Math.min(100,Math.round(progress/total*100)):0,done:total>0&&progress>=total};
}
// Only explicit check-ins and exceptions are stored. A finished local day
// defaults to success, even if the app was closed when the day ended.
export function habitStatus(task, day, today = dateKey()) {
  if (!day || day > today || (task.due_date && day < task.due_date)) return null;
  return logsOf(task)[day]?.status || (task.due_date && day < today ? 'success' : null);
}

export function toggleHabit(task, day, status) {
  return withLog(task, day, logsOf(task)[day]?.status === status ? null : { status });
}

export function habitProgress(task, today = dateKey()) {
  const start = task.due_date;
  const logs = logsOf(task);
  const end = habitStatus(task, today, today) ? today : shiftDate(today, -1);
  const since = shiftDate(today, -6);
  let current = 0, best = 0, total = 0, lastSeven = 0;

  if (!start) {
    // Legacy records without a start date can only establish explicit days.
    let previous;
    for (const day of Object.keys(logs).sort()) {
      if (day > today || logs[day]?.status !== 'success') continue;
      current = previous && dayDiff(day, previous) === 1 ? current + 1 : 1;
      previous = day;
      best = Math.max(best, current);
      total++;
      if (day >= since) lastSeven++;
    }
    if (previous !== end) current = 0;
  } else if (start <= end) {
    // Measure runs between breaks so even decades of history need no daily loop.
    const slips = Object.keys(logs).filter(day =>
      day >= start && day <= end && logs[day]?.status === 'slip').sort();
    let runStart = start;
    for (const day of slips) {
      best = Math.max(best, dayDiff(day, runStart));
      runStart = shiftDate(day, 1);
    }
    current = dayDiff(end, runStart) + 1;
    best = Math.max(best, current);
    total = dayDiff(end, start) + 1 - slips.length;
    lastSeven = dayDiff(end, start > since ? start : since) + 1 - slips.filter(day => day >= since).length;
  }
  return { current, best, total, lastSeven };
}

export function doneOn(t, day = dateKey(), today = dateKey()) {
  if (kindOf(t)==='habit') return habitStatus(t, day, today) === 'success';
  if (kindOf(t)==='course') { const s=courseStats(t); return s.done || s.today >= s.target; }
  if (isRecurring(t)) return t.activity?.[day]?.status === 'success';
  return !!t.completed;
}
export function scheduledOn(t, day = dateKey()) {
  if (isRecurring(t)) return recurrenceMatches(t.recurrence, t.due_date, day);
  if (kindOf(t)==='habit') return !t.due_date || t.due_date <= day;
  if (kindOf(t)==='course') return (!t.due_date || t.due_date <= day) && !courseStats(t).done;
  return t.due_date === day;
}
export function matchesTaskPeriod(t, period, day=dateKey()) {
  const kind=kindOf(t);
  if (period==='Today') return kind==='course' ? dueVideoAssignments(t,day).length>0 : scheduledOn(t,day);
  if (isRecurring(t)) {
    if (period==='Upcoming') return !!nextOccurrence(t.recurrence,t.due_date,shiftDate(day,1));
    if (period==='Completed') return Object.values(t.activity || {}).some(log=>log?.status==='success');
    return true;
  }
  if (period==='Upcoming') {
    if (kind==='course') return videoSchedule(t).some(a=>a.day>day&&!assignmentDone(t,a));
    return !!t.due_date && t.due_date>day && !t.completed;
  }
  if (period==='Completed') return kind==='course' ? courseStats(t).done : kind==='task' && !!t.completed;
  return true;
}
export function heatmapWindow(end=dateKey(), months=3) {
  const date = new Date(end+'T12:00:00Z');
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth()-months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth()+1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  const start = date.toISOString().slice(0,10);
  const weekday = (date.getUTCDay()+6)%7;
  const first = shiftDate(start,-weekday);
  const weeks = Math.ceil((dayDiff(end,first)+1)/7);
  const days = Array.from({length:weeks*7},(_,i)=>{
    const day = shiftDate(first,i);
    return day < start || day > end ? null : day;
  });
  return {start,end,weeks,days};
}
export function streak(t, day=dateKey()) {
  if (kindOf(t) === 'habit') return habitProgress(t, day).current;
  let cursor = logsOf(t)[day]?.status === 'success' ? day : shiftDate(day,-1);
  let count=0;
  while(logsOf(t)[cursor]?.status==='success' && count<10000){count++;cursor=shiftDate(cursor,-1);}
  return count;
}
export function parseYoutubeUrl(raw) {
  let u;
  try { u=new URL(raw); } catch { throw new Error('Enter a valid YouTube URL.'); }
  const host=u.hostname.toLowerCase().replace(/^www\./,'');
  if (!['https:','http:'].includes(u.protocol) || !['youtube.com','m.youtube.com','music.youtube.com','youtu.be'].includes(host)) throw new Error('Use a YouTube video or playlist link.');
  const list=u.searchParams.get('list');
  const parts=u.pathname.split('/').filter(Boolean);
  const video=host==='youtu.be'?parts[0]:u.searchParams.get('v') || (['shorts','live','embed'].includes(parts[0])?parts[1]:null);
  if (list && /^[A-Za-z0-9_-]{10,150}$/.test(list)) return {type:'playlist',id:list};
  if (video && /^[A-Za-z0-9_-]{11}$/.test(video)) return {type:'video',id:video};
  throw new Error('This link has no valid video or playlist ID.');
}
export function formatDuration(seconds) {
  const minutes=Math.round(seconds/60);
  if(minutes>=60) return Math.floor(minutes/60)+'h'+(minutes%60?' '+minutes%60+'m':'');
  return minutes+'m';
}
export function manualItems(count, hours) {
  const total=Math.max(count,Math.round(hours*3600));
  return Array.from({length:count},(_,i)=>({id:'manual-'+(i+1),title:'Video '+(i+1),seconds:Math.floor(total/count)+(i<total%count?1:0)}));
}
export function planForDay(task, day) {
  const s=courseStats(task);
  const index=dayDiff(day,s.start);
  if(index<0||index>=s.days)return {items:[],amount:0};
  if(s.byVideos) {
    const items=s.items.slice(index*s.target,(index+1)*s.target);
    return {items:items.map(i=>({...i,planned:i.seconds})),amount:items.length};
  }
  const start=index*s.target, end=Math.min(s.totalSeconds,(index+1)*s.target);
  let position=0;
  const items=[];
  for(const item of s.items) {
    const next=position+item.seconds;
    const planned=Math.max(0,Math.min(next,end)-Math.max(position,start));
    if(planned>0)items.push({...item,planned});
    position=next;
    if(position>=end)break;
  }
  return {items,amount:Math.max(0,end-start)};
}

// Keep video assignments in playlist order. Hour-based plans can split a video
// across days, while day- and video-based plans keep each video intact.
export function videoSchedule(task) {
  const s=courseStats(task), pace=task.course?.pace;
  const result=[];
  let position=0;
  const perDay=pace==='videos'||pace==='questions'?Math.max(1,Math.ceil(task.course.target||1)):null;
  const secondsPerDay=pace==='hours'?Math.max(1,Math.round((task.course.target||1)*3600)):null;
  for(let i=0;i<s.items.length;i++) {
    const item=s.items[i], duration=Math.max(0,Math.round(item.seconds||0));
    if(secondsPerDay&&duration) {
      let start=0;
      while(start<duration) {
        const dayIndex=Math.floor((position+start)/secondsPerDay);
        const end=Math.min(duration,start+secondsPerDay-((position+start)%secondsPerDay));
        result.push({...item,day:shiftDate(s.start,dayIndex),start,end});
        start=end;
      }
    } else {
      const dayIndex=perDay?Math.floor(i/perDay):
        s.items.length>1&&s.items.length<s.days?Math.floor(i*(s.days-1)/(s.items.length-1)):
        Math.floor(i*s.days/Math.max(1,s.items.length));
      result.push({...item,day:shiftDate(s.start,dayIndex),start:0,end:duration});
    }
    position+=duration;
  }
  return result;
}
export function assignmentKey(a) { return a.id+':'+a.start+':'+a.end; }
export function assignmentDone(task, assignment) {
  return Object.values(logsOf(task)).some(log=>
    (log.video_ids||[]).includes(assignment.id) || (log.segments||[]).includes(assignmentKey(assignment)));
}
export function completeAssignment(task, assignment, day=dateKey()) {
  if(assignmentDone(task,assignment))return task;
  const log=logsOf(task)[day]||{};
  if(task.course?.pace==='hours') {
    return withLog(task,day,{...log,seconds:(log.seconds||0)+Math.max(0,assignment.end-assignment.start),
      segments:[...(log.segments||[]),assignmentKey(assignment)]});
  }
  return withLog(task,day,{...log,video_ids:[...(log.video_ids||[]),assignment.id]});
}
export function toggleAssignment(task, assignment, day=dateKey()) {
  if(!assignmentDone(task,assignment))return completeAssignment(task,assignment,day);
  const activity={...logsOf(task)}, key=assignmentKey(assignment);
  for(const [date,log] of Object.entries(activity)) {
    const next={...log};
    if((log.video_ids||[]).includes(assignment.id))
      next.video_ids=log.video_ids.filter(id=>id!==assignment.id);
    if((log.segments||[]).includes(key)) {
      next.segments=log.segments.filter(id=>id!==key);
      next.seconds=Math.max(0,(log.seconds||0)-(assignment.end-assignment.start));
    }
    activity[date]=next;
  }
  return {...task,activity};
}
export function dueVideoAssignments(task, day=dateKey()) {
  return videoSchedule(task).filter(a=>a.day===day || a.day<day&&!assignmentDone(task,a));
}
