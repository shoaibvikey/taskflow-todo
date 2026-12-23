import React, { useMemo, useState } from 'react';
import {
  BarChart3, CalendarClock, CalendarDays, Check, CheckCircle2, Clock3, Coffee,
  ListChecks, Pause, Play, RotateCcw, SkipForward, Timer,
} from 'lucide-react';
import { dateKey, dateLabel, fullDateLabel, kindOf } from './planning';
import { focusTotals, overdueTasks, taskWeek } from './workspace-tools';
import { localDay, practiceDateLabel } from './dsa-practice';
import { EmptyList, PanelHeading } from './ui';
import { LoadingSkeleton } from './loading-skeleton';

const FocusMusic = React.lazy(() => import('./focus-music.jsx').catch(() => ({
  default: () => <section className="tool-card" role="status">Focus music is unavailable. Reconnect and refresh to try again.</section>,
})));

export { AnalyticsView } from './analytics-view';

export const toolItems = [
  { id: 'focus', label: 'Focus timer', icon: Timer },
  { id: 'schedule', label: 'Smart scheduling', icon: CalendarClock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

function formatTimer(ms) {
  const seconds = Math.ceil(ms / 1000);
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}

function SessionHistory({ sessions, cloud }) {
  const today = dateKey();
  const totals = useMemo(() => focusTotals(sessions, today), [sessions, today]);
  const history = useMemo(() => [...sessions].sort((a, b) => Date.parse(b.completed_at) - Date.parse(a.completed_at)).slice(0, 8), [sessions]);
  return <section className="tool-card session-history">
    <PanelHeading icon={Clock3} title="Recent sessions" subtitle={cloud ? 'Synced with your account' : 'Saved on this device'}/>
    <div className="summary-metrics">
      <div><strong>{totals.todayCount}</strong><span>Sessions today</span></div>
      <div><strong>{totals.todayMinutes}</strong><span>Minutes today</span></div>
      <div><strong>{totals.weekMinutes}</strong><span>Minutes in 7 days</span></div>
    </div>
    {history.length ? <div className="tool-list">{history.map(session => {
      const time = new Date(session.completed_at);
      return <div key={session.id} className="tool-list-row">
        <CheckCircle2 size={16} aria-hidden="true"/>
        <div><strong>{session.task_title || 'Focus session'}</strong>
          <small>{practiceDateLabel(localDay(time), today)} · {time.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'})}</small>
        </div>
        <span>{Math.round(session.duration_seconds / 60)} min</span>
      </div>;
    })}</div> : <EmptyList icon={Timer} title="No sessions yet">Finish a focus session to see it here.</EmptyList>}
  </section>;
}

export function FocusView({ tools, tasks, userId }) {
  const [selected, setSelected] = useState('');
  const timer = tools.timer;
  const locked = !!timer.endsAt || timer.remainingMs !== timer.durationMs;
  const isFocus = timer.phase === 'focus';
  const options = tasks.filter(t => kindOf(t) === 'task' && !t.completed);
  const percent = timer.durationMs ? Math.min(100, (1 - tools.remaining / timer.durationMs) * 100) : 0;
  return <div className="tools-page tools-pair">
    <section className="tool-card focus-card">
      <PanelHeading icon={isFocus ? Timer : Coffee} title={isFocus ? 'Focus session' : 'Break'}
        subtitle={isFocus ? tools.breakMinutes + ' min break afterwards' : tools.focusMinutes + ' min focus session next'}/>
      <div className="focus-clock" style={{ '--progress': percent + '%' }} role="timer" aria-label="Time remaining">
        <div><strong>{formatTimer(tools.remaining)}</strong><span>{timer.endsAt ? 'Running' : locked ? 'Paused' : 'Ready'}</span></div>
      </div>
      <div className="tool-actions">
        {timer.endsAt ? <button className="primary" onClick={tools.pause}><Pause size={16}/>Pause</button>
          : <button className="primary" onClick={() => tools.start(options.find(t => t.id === selected))}><Play size={16}/>{locked ? 'Resume' : 'Start'}</button>}
        <button className="secondary" onClick={tools.reset}><RotateCcw size={16}/>Reset</button>
        {!isFocus && <button className="secondary" onClick={tools.skipBreak}><SkipForward size={16}/>Skip break</button>}
      </div>
      <div className="timer-settings">
        {isFocus && <label className="tool-field">Link to a task
          <select value={locked ? timer.taskId || '' : selected} disabled={locked} onChange={e => setSelected(e.target.value)}>
            <option value="">No task selected</option>
            {locked && timer.taskId && !options.some(t => t.id === timer.taskId) && <option value={timer.taskId}>{timer.taskTitle || 'Previous task'}</option>}
            {options.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>}
        <div className="form-grid">
          <label className="tool-field">Focus length
            <select value={tools.focusMinutes} disabled={locked || !isFocus} onChange={e => tools.configure(Number(e.target.value), tools.breakMinutes)}>
              {[15,25,30,45,60].map(n => <option key={n} value={n}>{n} min</option>)}
            </select>
          </label>
          <label className="tool-field">Break length
            <select value={tools.breakMinutes} disabled={locked || !isFocus} onChange={e => tools.configure(tools.focusMinutes, Number(e.target.value))}>
              {[5,10,15].map(n => <option key={n} value={n}>{n} min</option>)}
            </select>
          </label>
        </div>
      </div>
    </section>
    <React.Suspense fallback={<LoadingSkeleton variant="rows" label="Loading focus music"/>}>
      <FocusMusic key={userId} userId={userId} timer={timer}/>
    </React.Suspense>
    <SessionHistory sessions={tools.sessions} cloud={tools.cloud}/>
  </div>;
}

function WeekPreview({ tasks }) {
  const [selected, setSelected] = useState(0);
  const week = taskWeek(tasks);
  const day = week[selected];
  return <section className="tool-card">
    <PanelHeading icon={CalendarDays} title="Next 7 days" subtitle="Open tasks by due date"/>
    <div className="schedule-days" role="group" aria-label="Choose a day">
      {week.map(({ day, tasks }, index) => <button key={day} aria-pressed={index === selected}
        aria-label={fullDateLabel(day) + ', ' + tasks.length + ' open tasks'} onClick={() => setSelected(index)}>
        <span>{new Date(day + 'T12:00:00').toLocaleDateString('en-US', {weekday:'short'})}</span>
        <strong>{Number(day.slice(-2))}</strong>
        <span className={'schedule-dot' + (tasks.length ? ' has-tasks' : '')}/>
      </button>)}
    </div>
    <h3 className="list-caption">{dateLabel(day.day)} <span>{day.tasks.length}</span></h3>
    {day.tasks.length ? <div className="tool-list">
      {day.tasks.map(task => <div className="tool-list-row" key={task.id}>
        <ListChecks size={17} aria-hidden="true"/><div><strong>{task.title}</strong></div>
        <span>{task.priority}</span></div>)}
    </div> : <EmptyList icon={CalendarDays} title="No open tasks due"/>}
  </section>;
}

export function ScheduleView({ tools, tasks, onMove, moving, lastMove }) {
  const overdue = overdueTasks(tasks).sort((a, b) => a.due_date.localeCompare(b.due_date));
  return <div className="tools-page tools-pair">
    <div className="tools-page">
      <section className="tool-card">
        <PanelHeading icon={CalendarClock} title="Automatic rescheduling" subtitle={tools.autoReschedule ? 'On' : 'Off'}>
          <button className="switch-control" role="switch" aria-checked={tools.autoReschedule}
            aria-label="Automatic rescheduling" onClick={() => tools.setAuto(!tools.autoReschedule)}><span/></button>
        </PanelHeading>
        <p className="tool-muted">Move overdue tasks to today when you open Taskflow and while it’s open. Habits and courses keep their schedules.</p>
        {!tools.cloud && <p className="tool-muted">This setting is saved on this device.</p>}
      </section>
      <section className="tool-card">
        <PanelHeading title="Overdue tasks">
          {!!overdue.length && <button className="primary" disabled={moving} onClick={onMove}>{moving ? 'Moving…' : 'Move to today'}</button>}
        </PanelHeading>
        {overdue.length ? <div className="tool-list">{overdue.map(t =>
          <div key={t.id} className="tool-list-row"><Clock3 size={16}/><div><strong>{t.title}</strong>
            <small className="due-warning">Due {fullDateLabel(t.due_date)}</small></div></div>)}</div>
          : <EmptyList icon={CheckCircle2} title="No overdue tasks"/>}
        {lastMove > 0 && <p className="tool-success" role="status"><Check size={16}/>{lastMove} {lastMove === 1 ? 'task' : 'tasks'} moved to today.</p>}
      </section>
    </div>
    <WeekPreview tasks={tasks}/>
  </div>;
}
