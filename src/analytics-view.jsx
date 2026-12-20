import React, { useState } from 'react';
import { ChevronLeft, ChevronRight, CirclePlay, ListChecks, Repeat2, Timer } from 'lucide-react';
import { dateKey, fullDateLabel, shiftDate } from './planning';
import { activitySeries, weekDays } from './workspace-tools';
import { activityDays, dsaActivitySeries, localDay, platforms, streak } from './dsa-practice';
import { PanelHeading } from './ui';

const work = [
  { key: 'tasks', label: 'Tasks', icon: ListChecks },
  { key: 'habits', label: 'Habits', icon: Repeat2 },
  { key: 'videos', label: 'Videos', icon: CirclePlay },
];
const coding = platforms.map(p => ({ key: p.id, label: p.name }));
const sum = (series, key) => series.reduce((total, day) => total + day[key], 0);
const shortDate = day => new Date(day + 'T12:00:00').toLocaleDateString('en-GB', {day:'numeric', month:'short'});
const weekday = day => new Date(day + 'T12:00:00').toLocaleDateString('en-US', {weekday:'short'});

function WeekChart({ series, groups, title }) {
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const current = series.find(row => row.day === (hovered || selected));
  const totals = series.map(row => groups.reduce((n, group) => n + row[group.key], 0));
  const max = Math.max(1, ...totals);
  return <>
    <div className="chart-legend" aria-live="polite">
      {current && <strong>{shortDate(current.day)}</strong>}
      {groups.map(({ key, label }) => <span key={key}><i className={'chart-color ' + key}/>{label} <b>{current ? current[key] : sum(series, key)}</b></span>)}
    </div>
    <div className="activity-chart" role="group" aria-label={title + ' by day'} onPointerLeave={() => setHovered(null)}>
      {series.map((row, i) => <button key={row.day} className="chart-column"
        aria-label={fullDateLabel(row.day) + ', ' + groups.map(({key,label}) => row[key] + ' ' + label).join(', ')}
        aria-pressed={selected === row.day} onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(row.day); }}
        onClick={() => { setHovered(null); setSelected(selected === row.day ? null : row.day); }}>
        <span className="chart-bar-space">
          <strong>{totals[i]}</strong>
          <span className="chart-bar" style={{height: (totals[i] / max * 82) + '%'}}>
            {groups.map(({key}) => row[key] > 0 && <span key={key} className={'chart-color ' + key} style={{flex:row[key]}}/>)}
          </span>
        </span>
        <small>{weekday(row.day)}</small>
      </button>)}
    </div>
  </>;
}

function CodingSummary({ practice, dsaSync, days }) {
  const { state } = practice;
  const errors = platforms.filter(p => dsaSync.errors[p.id]).map(p => p.name);
  const series = dsaActivitySeries(state, days);
  return <section className="tool-card">
    <PanelHeading title="Coding activity"/>
    {practice.status === 'loading' ? <p className="tool-muted" role="status">Loading practice data…</p> : <>
      <WeekChart series={series} groups={coding} title="Coding activity"/>
      <p className="tool-muted">Includes platform activity and manual logs.</p>
      <div className="platform-totals">{platforms.map(({ id, name }) => {
        const active = series.filter(row => row[id] > 0).length;
        const current = streak(activityDays(state, id), localDay());
        return <div key={id}><strong><i className={'chart-color ' + id}/>{name}</strong>
          <span>{active} active {active === 1 ? 'day' : 'days'}</span>
          <span>Current streak · {current} {current === 1 ? 'day' : 'days'}</span>
          <span>{state.profiles[id]?.snapshot?.solved?.toLocaleString() ?? '—'} solved overall</span>
        </div>;
      })}</div>
      {errors.length > 0 && <p className="tool-muted" role="status">Could not refresh {errors.join(' and ')}. Open Coding platform to retry.</p>}
    </>}
  </section>;
}

export function AnalyticsView({ tasks, tools, practice, dsaSync }) {
  const [weeksBack, setWeeksBack] = useState(0);
  const days = weekDays(shiftDate(dateKey(), -7 * weeksBack));
  const series = activitySeries(tasks, tools.sessions, days);
  const code = dsaActivitySeries(practice.state, days);
  const misses = sum(series, 'slips');
  const range = new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric'})
    .formatRange(new Date(days[0] + 'T12:00:00'), new Date(days[6] + 'T12:00:00'));
  return <div className="tools-page analytics-page">
    <section className="tool-card analytics-overview">
      <PanelHeading title="Weekly overview">
        <div className="week-picker">
          <button className="icon-button" aria-label="Previous week" onClick={() => setWeeksBack(n => n + 1)}><ChevronLeft size={17}/></button>
          <strong aria-live="polite">{range}</strong>
          <button className="icon-button" aria-label="Next week" disabled={!weeksBack} onClick={() => setWeeksBack(n => Math.max(0,n - 1))}><ChevronRight size={17}/></button>
        </div>
      </PanelHeading>
      <div className="summary-metrics">
        {[...work, { key: 'focusMinutes', label: 'Focus minutes', icon: Timer }].map(({key, label, icon: Icon}) =>
          <div key={key}><strong><Icon size={18}/>{sum(series,key)}</strong><span>{label}</span></div>)}
      </div>
    </section>
    <div className="tools-page tools-pair analytics-charts">
      <section className="tool-card">
        <PanelHeading title="Daily completions"/>
        <WeekChart series={series} groups={work} title="Completions"/>
        <p className="tool-muted">{misses} missed habit {misses === 1 ? 'entry' : 'entries'} in this period.</p>
        <div className="platform-totals">
          <div><strong>Active days</strong><span>{series.filter(d => d.tasks + d.habits + d.videos > 0).length} of 7 days</span></div>
          <div><strong>Focus sessions</strong><span>{tools.sessions.filter(s => days.includes(localDay(new Date(s.completed_at)))).length} completed</span></div>
        </div>
      </section>
      <CodingSummary practice={practice} dsaSync={dsaSync} days={days}/>
    </div>
    <details className="tool-card analytics-details">
      <summary><ChevronRight size={17}/>Daily breakdown</summary>
      <div className="breakdown">
        <div className="breakdown-header"><span>Day</span><span>Tasks</span><span>Habits</span><span>Missed</span><span>Videos</span><span>Focus</span><span>CodeChef</span><span>LeetCode</span></div>
        {series.map((row,i) => <div key={row.day}>
          <strong>{shortDate(row.day)}</strong>
          <span><small>Tasks</small>{row.tasks}</span><span><small>Habits</small>{row.habits}</span>
          <span><small>Missed</small>{row.slips}</span><span><small>Videos</small>{row.videos}</span>
          <span><small>Focus</small>{row.focusMinutes} min</span>
          {coding.map(({key,label}) => <span key={key}><small>{label}</small>{practice.status === 'loading' ? '—' : code[i][key]}</span>)}
        </div>)}
      </div>
    </details>
  </div>;
}
