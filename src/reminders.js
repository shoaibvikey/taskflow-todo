import { useEffect, useRef, useState } from 'react';
import { supabase } from './data';
import { dateKey, shiftDate, kindOf, logsOf, courseStats } from './planning';

const publicKey=import.meta.env.VITE_VAPID_PUBLIC_KEY;
const endpointKey='taskflow.push.endpoint';
function decodeKey(s) {
  const raw=atob((s+'='.repeat((4-s.length%4)%4)).replace(/-/g,'+').replace(/_/g,'/'));
  return Uint8Array.from(raw,c=>c.charCodeAt(0));
}
export async function removePush(user) {
  if(!('serviceWorker' in navigator)) return;
  const reg=await navigator.serviceWorker.getRegistration();
  const sub=await reg?.pushManager?.getSubscription();
  if(!sub) return;
  if(user&&supabase) await supabase.from('push_subscriptions').delete().eq('user_id',user.id).eq('endpoint',sub.endpoint);
  await sub.unsubscribe();
  localStorage.removeItem(endpointKey);
}
async function showNotice(title,body,taskId) {
  const reg=await navigator.serviceWorker?.getRegistration();
  if(reg) await reg.showNotification(title,{body,icon:new URL('icon-192.png',document.baseURI).href,data:{taskId}});
  else if('Notification' in window) new Notification(title,{body});
}
function dueOccurrences(task) {
  if(!task.reminder_time||!task.due_date) return [];
  const kind=kindOf(task), today=dateKey();
  const dates=kind==='task'?[task.due_date]:[today,shiftDate(today,1)].filter(d=>d>=task.due_date);
  return dates.filter(day=>kind==='task'?!task.completed:kind==='habit'?!logsOf(task)[day]:!courseStats(task).done)
    .map(day=>({day,at:new Date(day+'T'+task.reminder_time+':00').getTime()-(task.reminder_lead||0)*60000}));
}
export function useReminders(tasks,user,notify) {
  const [installedPrompt,setInstalledPrompt]=useState(null);
  const [pushEnabled,setPushEnabled]=useState(false);
  const [permission,setPermission]=useState('Notification' in window?Notification.permission:'unsupported');
  const notifyRef=useRef(notify); notifyRef.current=notify;
  useEffect(()=>{
    const onPrompt=e=>{e.preventDefault();setInstalledPrompt(e);};
    window.addEventListener('beforeinstallprompt',onPrompt);
    return ()=>window.removeEventListener('beforeinstallprompt',onPrompt);
  },[]);
  useEffect(()=>{
    let active=true;
    async function init() {
      if(!('serviceWorker' in navigator)) return;
      try {
        const reg=await navigator.serviceWorker.register(new URL('./sw.js',document.baseURI));
        const sub=await reg.pushManager?.getSubscription();
        if(active) setPushEnabled(!!sub&&!!user&&localStorage.getItem(endpointKey)===sub.endpoint);
      } catch { /* The app remains usable without a service worker. */ }
    }
    init();return ()=>{active=false;};
  },[user]);
  useEffect(()=>{
    if(permission!=='granted'||pushEnabled) return;
    async function check() {
      const now=Date.now();
      let sent={};
      try{sent=JSON.parse(localStorage.getItem('taskflow.foreground.sent')||'{}');}catch{}
      for(const task of tasks) for(const {day,at} of dueOccurrences(task)) {
        const key=task.id+':'+day;
        if(!sent[key]&&now>=at&&now<at+300000) {
          sent[key]=now;
          try{await showNotice('Taskflow reminder',task.title,task.id);}catch{}
        }
      }
      for(const key of Object.keys(sent)) if(now-sent[key]>7*86400000) delete sent[key];
      try{localStorage.setItem('taskflow.foreground.sent',JSON.stringify(sent));}catch{}
    }
    check();const timer=setInterval(check,30000);return ()=>clearInterval(timer);
  },[tasks,permission,pushEnabled]);
  async function enable() {
    try {
      if(!('Notification' in window)) throw new Error('Notifications are unavailable in this browser.');
      const p=await Notification.requestPermission();setPermission(p);
      if(p!=='granted') throw new Error('Allow notifications in your browser settings first.');
      if(!supabase||!user||!publicKey) {notifyRef.current('Foreground reminders enabled. Configure Supabase push for closed-app alerts.');return;}
      const reg=await navigator.serviceWorker.ready;
      const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:decodeKey(publicKey)});
      const json=sub.toJSON();
      const {error}=await supabase.from('push_subscriptions').upsert({user_id:user.id,endpoint:sub.endpoint,keys:json.keys,timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'UTC',updated_at:new Date().toISOString()},{onConflict:'user_id,endpoint'});
      if(error) throw error;
      localStorage.setItem(endpointKey,sub.endpoint);setPushEnabled(true);notifyRef.current('Push subscription saved. Send a test after setting up the scheduler.');
    } catch(e){notifyRef.current(e.message||'Could not enable notifications.');}
  }
  async function disable() {
    try{await removePush(user);setPushEnabled(false);notifyRef.current('Background push disabled.');}
    catch(e){notifyRef.current(e.message||'Could not disable push.');}
  }
  async function test() {
    try {
      if(!('Notification' in window)||Notification.permission!=='granted') throw new Error('Enable notifications first.');
      await showNotice('Taskflow test','Your notification display is working.');
    }catch(e){notifyRef.current(e.message);}
  }
  async function install() {
    if(!installedPrompt) return;
    await installedPrompt.prompt();setInstalledPrompt(null);
  }
  return {permission,pushEnabled,canPush:!!(supabase&&user&&publicKey),canInstall:!!installedPrompt,enable,disable,test,install};
}
