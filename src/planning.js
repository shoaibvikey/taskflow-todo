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
  const watched = new Set(logs.flatMap(l => l.video_ids || []));
  const totalSeconds = items.reduce((n,i)=>n+(i.seconds||0),0);
  const seconds = Math.min(totalSeconds, logs.reduce((n,l)=>n+(l.seconds||0),0) + items.filter(i=>watched.has(i.id)).reduce((n,i)=>n+(i.seconds||0),0));
  const videos = items.filter(i=>watched.has(i.id)).length;
  const byVideos = c.pace === 'videos';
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
export function doneOn(t, day = dateKey()) {
  if (kindOf(t)==='habit') return logsOf(t)[day]?.status === 'success';
  if (kindOf(t)==='course') { const s=courseStats(t); return s.done || s.today >= s.target; }
  return !!t.completed;
}
export function scheduledOn(t, day = dateKey()) {
  if (kindOf(t)==='habit') return !t.due_date || t.due_date <= day;
  if (kindOf(t)==='course') return (!t.due_date || t.due_date <= day) && !courseStats(t).done;
  return t.due_date === day;
}
export function heatDays(weeks=16, end=dateKey()) {
  const weekday = (new Date(end+'T12:00:00Z').getUTCDay()+6)%7;
  const first = shiftDate(end,-weekday-7*(weeks-1));
  return Array.from({length:weeks*7},(_,i)=>shiftDate(first,i));
}
export function streak(t, day=dateKey()) {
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
