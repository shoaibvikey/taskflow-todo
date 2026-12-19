import React, { useEffect, useState } from 'react';
import { BarChart3, Check, Clock3, Coffee, Pause, Play, RotateCcw, SkipForward, Timer, CalendarClock, ChevronLeft, ChevronRight, Flame, ListChecks, Repeat2, Video } from 'lucide-react';
import { dateKey, shiftDate, kindOf, fullDateLabel } from './planning';
import { activitySeries, overdueTasks, weekDays } from './workspace-tools';
import { activityDays, dsaActivitySeries, localDay, platforms, streak } from './dsa-practice';
import { supabase } from './data';
import { fetchDsaSnapshot, staleDsaProfiles, withDsaSnapshot } from './dsa-sync';

export const toolItems = [
  { id: 'focus', label: 'Focus timer', icon: Timer },
  { id: 'schedule', label: 'Smart scheduling', icon: CalendarClock },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
];

function formatTimer(ms) {
  const seconds = Math.ceil(ms / 1000);
  return String(Math.floor(seconds / 60)).padStart(2, '0') + ':' + String(seconds % 60).padStart(2, '0');
}
export function FocusView({ tools, tasks }) {
  const [selected, setSelected] = useState('');
  const timer = tools.timer;
  const locked = !!timer.endsAt || timer.remainingMs !== timer.durationMs;
  const options = tasks.filter(t => kindOf(t) === 'task' && !t.completed);
  const percent = timer.durationMs ? Math.min(100, (1 - tools.remaining / timer.durationMs) * 100) : 0;
  const phase = timer.phase === 'focus' ? 'Focus session' : 'Break';
  const taskName = locked ? timer.taskTitle : options.find(t => t.id === selected)?.title;
  const history = [...tools.sessions].sort((a,b) => b.completed_at.localeCompare(a.completed_at)).slice(0, 8);
  return <div className="tools-page">
    <section className="tool-card focus-card">
      <div className="tool-card-heading"><span className="tool-icon">{timer.phase === 'focus' ? <Timer size={21}/> : <Coffee size={21}/>}</span><div><h2>{phase}</h2><p>Work in focused intervals and take a break when the timer ends.</p></div></div>
      <div className="focus-clock" style={{ '--progress': percent + '%' }} aria-label={formatTimer(tools.remaining) + ' remaining'}>
        <div><strong>{formatTimer(tools.remaining)}</strong><span>{timer.endsAt ? 'Running' : locked ? 'Paused' : 'Ready'}</span></div>
      </div>
      {timer.phase === 'focus' && <label className="tool-field">Link to a task
        <select value={locked ? timer.taskId || '' : selected} disabled={locked} onChange={e => setSelected(e.target.value)}>
          <option value="">No task selected</option>
          {locked && timer.taskId && !options.some(t => t.id === timer.taskId) && <option value={timer.taskId}>{timer.taskTitle || 'Previous task'}</option>}
          {options.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
        </select>
      </label>}
      {taskName && locked && <p className="tool-muted">Task · {taskName}</p>}
      <div className="tool-actions">
        {timer.endsAt ? <button className="primary" onClick={tools.pause}><Pause size={17}/> Pause</button>
          : <button className="primary" onClick={() => tools.start(options.find(t => t.id === selected))}><Play size={17}/> {locked ? 'Resume' : 'Start'}</button>}
        <button className="secondary" onClick={tools.reset}><RotateCcw size={17}/> Reset</button>
        {timer.phase === 'break' && <button className="secondary" onClick={tools.skipBreak}><SkipForward size={17}/> Skip break</button>}
      </div>
      <div className="tool-divider"/>
      <div className="form-grid">
        <label className="tool-field">Focus length
          <select value={tools.focusMinutes} disabled={locked || timer.phase === 'break'} onChange={e => tools.configure(Number(e.target.value), tools.breakMinutes)}>
            {[15,25,30,45,60].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
        <label className="tool-field">Break length
          <select value={tools.breakMinutes} disabled={locked || timer.phase === 'break'} onChange={e => tools.configure(tools.focusMinutes, Number(e.target.value))}>
            {[5,10,15].map(n => <option key={n} value={n}>{n} minutes</option>)}
          </select>
        </label>
      </div>
    </section>
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><Clock3 size={20}/></span><div><h2>Recent sessions</h2><p>{tools.cloud ? 'Session history syncs with your account.' : 'Session history is saved on this device until cloud sync is configured.'}</p></div></div>
      {history.length ? <div className="tool-list">{history.map(s => <div key={s.id} className="tool-list-row"><div><strong>{s.task_title || 'Unlinked focus session'}</strong><small>{new Date(s.completed_at).toLocaleString()}</small></div><span>{Math.round(s.duration_seconds / 60)} min</span></div>)}</div>
        : <p className="tool-empty">Completed focus sessions will appear here.</p>}
    </section>
  </div>;
}
export function ScheduleView({ tools, tasks, onMove, moving, lastMove }) {
  const overdue = overdueTasks(tasks);
  return <div className="tools-page">
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><CalendarClock size={21}/></span><div><h2>Smart scheduling</h2><p>Move unfinished tasks with past due dates to today.</p></div></div>
      <div className="setting-row"><div><strong>Automatic rescheduling</strong><small>Checks while the workspace is open and when you return.</small></div>
        <button className={'switch-control' + (tools.autoReschedule ? ' on' : '')} role="switch" aria-checked={tools.autoReschedule} aria-label="Automatic rescheduling" onClick={() => tools.setAuto(!tools.autoReschedule)}><span/></button>
      </div>
      <p className="tool-muted">Habits, courses, completed tasks and tasks without a due date are left unchanged.</p>
      {!tools.cloud && <p className="tool-muted">This setting is saved on this device until cloud sync is configured.</p>}
    </section>
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><ListChecks size={20}/></span><div><h2>Overdue tasks</h2><p>{overdue.length ? overdue.length + ' task' + (overdue.length === 1 ? '' : 's') + ' can move to today.' : 'No unfinished tasks are overdue.'}</p></div></div>
      {overdue.length > 0 && <><div className="tool-list">{overdue.map(t => <div key={t.id} className="tool-list-row"><div><strong>{t.title}</strong><small>Due {fullDateLabel(t.due_date)}</small></div></div>)}</div>
        <div className="tool-actions"><button className="primary" disabled={moving} onClick={onMove}><CalendarClock size={17}/> {moving ? 'Moving…' : 'Move to today'}</button></div></>}
      {lastMove && <p className="tool-success"><Check size={16}/> {lastMove} task{lastMove === 1 ? '' : 's'} moved to today this session.</p>}
    </section>
  </div>;
}
const seriesInfo = [
  { key: 'tasks', label: 'Tasks', icon: ListChecks },
  { key: 'habits', label: 'Habits', icon: Repeat2 },
  { key: 'videos', label: 'Videos', icon: Video },
];
function DsaAnalytics({ practice, days, weekday }) {
  const state = practice.state;
  const [refreshErrors, setRefreshErrors] = useState([]);
  const loading = practice.status === 'loading';
  useEffect(() => {
    if (loading || !supabase) return;
    let live = true;
    for (const p of staleDsaProfiles(state)) {
      const username = state.profiles[p.id].username;
      fetchDsaSnapshot(supabase, p.id, username).then(snapshot => {
        practice.update(s => withDsaSnapshot(s, p.id, username, snapshot));
      }).catch(() => {
        if (live) setRefreshErrors(errors => [...errors, p.name]);
      });
    }
    return () => { live = false; };
  }, [loading]);
  const series = dsaActivitySeries(state, days);
  const max = Math.max(1, ...series.flatMap(d => platforms.map(p => d[p.id])));
  const total = id => series.reduce((sum,d) => sum + d[id], 0);
  const active = id => series.filter(d => d[id] > 0).length;
  return <section className="tool-card dsa-analytics">
    <div className="tool-card-heading"><span className="tool-icon"><BarChart3 size={21}/></span><div><h2>DSA practice analytics</h2><p>CodeChef and LeetCode activity for the selected week.</p></div></div>
    {practice.status === 'loading' ? <p className="tool-muted" role="status">Loading practice data…</p> : <>
      <div className="dsa-analytics-metrics">{platforms.map(p => <div className={'dsa-analytics-platform dsa-platform-' + p.id} key={p.id}>
        <strong><i className={'chart-color ' + p.id}/>{p.name}</strong>
        <div><span><b>{total(p.id)}</b> activity</span><span><b>{active(p.id)}</b> active days</span></div>
        <small>Current streak · {streak(activityDays(state,p.id),localDay())} days</small>
        <small>Total problems solved · {state.profiles[p.id]?.snapshot?.solved ?? 'Unavailable'}</small>
      </div>)}</div>
      <div className="chart-legend dsa-chart-legend">{platforms.map(p => <span key={p.id}><i className={'chart-color ' + p.id}/>{p.name}</span>)}</div>
      <div className="dsa-chart" role="img" aria-label={series.map(d => weekday(d.day) + ': ' + d.codechef + ' CodeChef, ' + d.leetcode + ' LeetCode activity').join('; ')}>
        {series.map(d => <div className="chart-column" key={d.day}><div className="dsa-chart-space">
          {platforms.map(p => <span key={p.id} className={'chart-color ' + p.id} style={{ height: (d[p.id] / max * 100) + '%' }} title={d.day + ' · ' + p.name + ': ' + d[p.id]}/>)}
        </div><small>{weekday(d.day)}</small></div>)}
      </div>
      {refreshErrors.length > 0 && <p className="tool-muted" role="status">Could not refresh {refreshErrors.join(' and ')}. Open DSA practice to retry.</p>}
      <p className="tool-muted">Activity includes platform submissions and manual logs. Platform calendars may include code runs.</p>
      <details className="analytics-details"><summary>DSA daily breakdown</summary><div className="tool-list">{series.map(d => <div className="tool-list-row" key={d.day}><strong>{fullDateLabel(d.day)}</strong><small>{d.codechef} CodeChef · {d.leetcode} LeetCode</small></div>)}</div></details>
    </>}
  </section>;
}
export function AnalyticsView({ tasks, tools, practice }) {
  const [weeksBack, setWeeksBack] = useState(0);
  const days = weekDays(shiftDate(dateKey(), -7 * weeksBack));
  const series = activitySeries(tasks, tools.sessions, days);
  const total = key => series.reduce((sum, d) => sum + d[key], 0);
  const max = Math.max(1, ...series.map(d => d.tasks + d.habits + d.videos));
  const weekday = day => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' });
  return <div className="tools-page">
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><BarChart3 size={21}/></span><div><h2>Weekly analytics</h2><p>Review activity across tasks, habits and courses.</p></div></div>
      <div className="week-picker"><button className="icon-button" aria-label="Previous week" onClick={() => setWeeksBack(n => n + 1)}><ChevronLeft size={19}/></button>
        <strong>{fullDateLabel(days[0])} – {fullDateLabel(days[6])}</strong>
        <button className="icon-button" aria-label="Next week" disabled={!weeksBack} onClick={() => setWeeksBack(n => Math.max(0,n - 1))}><ChevronRight size={19}/></button></div>
      <div className="metric-grid">{[...seriesInfo, { key: 'focusMinutes', label: 'Focus minutes', icon: Timer }].map(({key,label,icon: Icon}) =>
        <div className="metric" key={key}><Icon size={18}/><strong>{total(key)}</strong><span>{label}</span></div>)}</div>
    </section>
    <DsaAnalytics practice={practice} days={days} weekday={weekday}/>
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><Flame size={20}/></span><div><h2>Activity trends</h2><p>Daily completions and watched videos for this period.</p></div></div>
      <div className="chart-legend">{seriesInfo.map(({key,label}) => <span key={key}><i className={'chart-color ' + key}/>{label}</span>)}</div>
      <div className="activity-chart" role="img" aria-label={series.map(d => weekday(d.day) + ': ' + d.tasks + ' tasks, ' + d.habits + ' habits, ' + d.videos + ' videos').join('; ')}>
        {series.map(d => <div className="chart-column" key={d.day}><div className="chart-bar-space">
          <div className="chart-bar" style={{ height: ((d.tasks + d.habits + d.videos) / max * 100) + '%' }}>
            {seriesInfo.map(({key}) => d[key] > 0 && <span key={key} className={'chart-color ' + key} style={{ flex: d[key] }}/>)}
          </div></div><small>{weekday(d.day)}</small></div>)}
      </div>
      <p className="tool-muted">{total('slips')} missed or slipped habit {total('slips') === 1 ? 'entry' : 'entries'} in this period.</p>
      <details className="analytics-details"><summary>Daily breakdown</summary><div className="tool-list">{series.map(d => <div className="tool-list-row" key={d.day}><strong>{fullDateLabel(d.day)}</strong><small>{d.tasks} tasks · {d.habits} habits · {d.videos} videos · {d.focusMinutes} focus min · {d.slips} missed</small></div>)}</div></details>
    </section>
  </div>;
}
