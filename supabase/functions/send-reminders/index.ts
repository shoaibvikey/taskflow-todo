import { isRecurring, recurrenceMatches, occurrenceDone } from '../_shared/task-recurrence.js';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { sendNotification } from 'npm:web-push-neo@0.1.2';

function parts(date:Date,zone:string) {
  const p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'}).formatToParts(date);
  const o=Object.fromEntries(p.map(x=>[x.type,x.value]));
  return {day:o.year+'-'+o.month+'-'+o.day,stamp:Date.UTC(+o.year,+o.month-1,+o.day,+o.hour,+o.minute,+o.second)};
}
function shift(day:string,n:number) {
  const d=new Date(day+'T12:00:00Z');d.setUTCDate(d.getUTCDate()+n);return d.toISOString().slice(0,10);
}
function zoned(day:string,time:string,zone:string) {
  const want=Date.parse(day+'T'+time+':00Z');
  let guess=want;
  for(let i=0;i<3;i++)guess+=want-parts(new Date(guess),zone).stamp;
  return guess;
}
function allowedEndpoint(s:string) {
  try {
    const u=new URL(s), h=u.hostname;
    return u.protocol==='https:'&&!u.username&&!u.password&&(!u.port||u.port==='443')&&
      (h==='fcm.googleapis.com'||h==='updates.push.services.mozilla.com'||h==='web.push.apple.com'||h.endsWith('.notify.windows.com'));
  }catch{return false;}
}
function completedCourse(t:any) {
  const items=t.course?.items||[], logs=Object.values(t.activity||{}) as any[];
  const ids=new Set(logs.flatMap(l=>l.video_ids||[]));
  if(t.course?.pace==='videos')return items.length>0&&items.every((i:any)=>ids.has(i.id));
  const total=items.reduce((n:number,i:any)=>n+(i.seconds||0),0);
  return total>0&&logs.reduce((n,l)=>n+(l.seconds||0),0)+items.filter((i:any)=>ids.has(i.id)).reduce((n:number,i:any)=>n+(i.seconds||0),0)>=total;
}
Deno.serve(async req=>{
  if(req.method!=='POST')return Response.json({error:'Method not allowed'}, {status:405});
  const secret=Deno.env.get('CRON_SECRET');
  if(!secret||req.headers.get('x-cron-secret')!==secret)return Response.json({error:'Unauthorized'}, {status:401});
  const publicKey=Deno.env.get('VAPID_PUBLIC_KEY'),privateKey=Deno.env.get('VAPID_PRIVATE_KEY'),subject=Deno.env.get('VAPID_SUBJECT');
  if(!publicKey||!privateKey||!subject)return Response.json({error:'Push is not configured'}, {status:503});
  const db=createClient(Deno.env.get('SUPABASE_URL')!,Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}});
  const now=Date.now();
  const {data:subs,error}=await db.from('push_subscriptions').select('*');
  if(error)return Response.json({error:'Could not load subscriptions'}, {status:500});
  let sent=0,failed=0;
  for(const sub of subs||[]) {
    if(!allowedEndpoint(sub.endpoint))continue;
    let today:string;
    try{today=parts(new Date(now),sub.timezone).day;}catch{continue;}
    const {data:tasks,error:taskError}=await db.from('tasks').select('id,title,kind,completed,due_date,reminder_time,reminder_lead,activity,course,recurrence').eq('user_id',sub.user_id).not('reminder_time','is',null).not('due_date','is',null);
    if(taskError){failed++;continue;}
    for(const t of tasks||[]) {
      if(!/^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(t.reminder_time))continue;
      const kind=t.kind||'task';
      if(kind==='task'&&!isRecurring(t)&&t.completed||kind==='course'&&completedCourse(t))continue;
      const days=isRecurring(t)?[shift(today,-1),today,shift(today,1)].filter(d=>recurrenceMatches(t.recurrence,t.due_date,d)):kind==='task'?[t.due_date]:[shift(today,-1),today,shift(today,1)].filter(d=>d>=t.due_date);
      for(const day of days) {
        if(kind==='habit'&&t.activity?.[day]||isRecurring(t)&&occurrenceDone(t,day))continue;
        let at:number;
        try{at=zoned(day,t.reminder_time,sub.timezone)-Math.min(1440,Math.max(0,t.reminder_lead||0))*60000;}catch{continue;}
        if(now<at||now>=at+300000)continue;
        const claim={user_id:sub.user_id,endpoint:sub.endpoint,task_id:t.id,occurrence:day};
        const {error:claimError}=await db.from('notification_deliveries').insert(claim);
        if(claimError)continue;
        try {
          await sendNotification({endpoint:sub.endpoint,keys:sub.keys},JSON.stringify({title:'Taskflow reminder',body:t.title,taskId:t.id,tag:t.id+':'+day}),{
            vapidDetails:{subject,publicKey,privateKey},TTL:300,urgency:'normal',signal:AbortSignal.timeout(10000)
          });
          sent++;
        }catch(e) {
          failed++;
          const code=(e as any)?.statusCode;
          if(code===404||code===410) await db.from('push_subscriptions').delete().eq('user_id',sub.user_id).eq('endpoint',sub.endpoint);
          else await db.from('notification_deliveries').delete().match(claim);
        }
      }
    }
  }
  return Response.json({sent,failed});
});
