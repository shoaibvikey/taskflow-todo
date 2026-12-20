import React, { useEffect, useState } from 'react';
import { Bell, CalendarClock, CheckCircle2, CirclePlay, Download, ListChecks, Repeat2, Send, Smartphone } from 'lucide-react';
import { dateKey, kindOf } from './planning';
import { upcomingReminders } from './reminder-times';
import { PanelHeading, EmptyList } from './ui';

const types = {
  task: { icon: ListChecks, label: 'Task' },
  habit: { icon: Repeat2, label: 'Habit' },
  course: { icon: CirclePlay, label: 'Course' },
};

function Upcoming({ tasks }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const update = () => setNow(Date.now());
    const id = setInterval(update, 30000);
    document.addEventListener('visibilitychange', update);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', update); };
  }, []);
  const entries = upcomingReminders(tasks, now, dateKey());
  return <section className="tool-card">
    <PanelHeading icon={CalendarClock} title="Upcoming reminders" subtitle="Today and tomorrow"/>
    {entries.length ? <div className="tool-list">
      {entries.map(({ task, at, day }) => {
        const { icon: Icon, label } = types[kindOf(task)];
        const time = new Date(at);
        const when = time.toDateString() === new Date(now).toDateString() ? 'Today' : 'Tomorrow';
        return <div key={task.id + day} className="tool-list-row">
          <Icon size={17} aria-hidden="true"/>
          <div><strong>{task.title}</strong><small>{label}{task.reminder_lead > 0 && ' · ' + task.reminder_lead + ' min early'}</small></div>
          <time dateTime={time.toISOString()}>{when}<small>{time.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}</small></time>
        </div>;
      })}
    </div> : <EmptyList icon={CheckCircle2} title="No upcoming reminders">Set a reminder time on a task, habit or course.</EmptyList>}
  </section>;
}

export function ReminderPage({ reminders, tasks }) {
  const { permission, pushEnabled, canPush } = reminders;
  const allowed = permission === 'granted';
  const blocked = permission === 'denied' || permission === 'unsupported';
  const status = permission === 'unsupported' ? 'Unavailable in this browser'
    : permission === 'denied' ? 'Blocked by browser settings'
    : !allowed ? 'Off' : pushEnabled ? 'Background alerts on' : 'On while Taskflow is open';
  return <div className="tools-page tools-pair">
    <Upcoming tasks={tasks}/>
    <div className="tools-page">
      <section className="tool-card">
        <PanelHeading icon={Bell} title="Notifications" subtitle={status}/>
        <p className="tool-muted">{blocked ? (permission === 'denied' ?
          'Allow notifications for this site in your browser settings, then reload Taskflow.' :
          'Open Taskflow in a browser that supports notifications to receive alerts.') :
          pushEnabled ? 'This device is registered for alerts even when Taskflow is closed.' :
          canPush ? 'Enable background alerts to get reminders when Taskflow is closed.' :
          'Keep Taskflow open on this device to receive reminders.'}</p>
        {(!blocked || pushEnabled) && <div className="tool-actions">
          {pushEnabled ? <button className="secondary" onClick={reminders.disable}>Disable background alerts</button> :
            (!allowed || canPush) && <button className="primary" onClick={reminders.enable}>{canPush ? 'Enable background alerts' : 'Enable notifications'}</button>}
          <button className="secondary" onClick={reminders.test} disabled={!allowed}><Send size={15}/>Send test</button>
        </div>}
      </section>
      <section className="tool-card">
        <PanelHeading icon={Smartphone} title="Home screen"/>
        {reminders.canInstall ? <div className="tool-actions"><button className="secondary" onClick={reminders.install}><Download size={16}/>Install Taskflow</button></div> :
          <p className="tool-muted">Choose <strong>Add to Home Screen</strong> or <strong>Install app</strong> in your browser menu to open Taskflow from a shortcut.</p>}
        <p className="tool-muted">The Android companion also includes a widget for today’s tasks.</p>
      </section>
    </div>
  </div>;
}
