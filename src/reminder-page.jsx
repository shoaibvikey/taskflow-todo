import React from 'react';
import { Bell, Smartphone, ShieldCheck } from 'lucide-react';
export function ReminderPage({reminders,user}) {
  return <div className="feature-stack reminder-layout">
    <article className="feature-card"><div className="feature-title"><span className="feature-icon"><Bell size={20}/></span><div><h3>Notifications</h3><span className="muted">Remind me when a task is approaching</span></div></div>
      <p>Set a reminder time on any task, habit, or course. Background alerts need a signed-in account, VAPID keys, and the Supabase scheduler.</p>
      <div className="feature-actions">{reminders.pushEnabled?<button className="secondary" onClick={reminders.disable}>Disable background push</button>:<button className="primary" onClick={reminders.enable}>{reminders.canPush?'Enable background push':'Enable notifications'}</button>}
      <button className="secondary" onClick={reminders.test} disabled={reminders.permission!=='granted'}>Test display</button></div>
      <p className="muted"><ShieldCheck size={15}/> {reminders.pushEnabled?'Push subscription registered on this device.':user?'Background push is not registered on this device.':'Sign in to use background push. Local reminders work while the app is open.'}</p>
    </article>
    <article className="feature-card"><div className="feature-title"><span className="feature-icon"><Smartphone size={20}/></span><div><h3>Nothing Phone</h3><span className="muted">Home screen access</span></div></div>
      <p>Install Taskflow from your browser for a home screen shortcut. For a launcher widget showing today’s tasks, install the Android companion described in the repository’s android folder.</p>
      {reminders.canInstall?<button className="secondary" onClick={reminders.install}>Install Taskflow</button>:<p className="muted">In Chrome, open the menu and choose Add to Home screen or Install app.</p>}
    </article>
  </div>;
}
