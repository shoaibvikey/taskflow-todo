import React, { useCallback, useMemo, useState } from 'react';
import { LoadingSkeleton } from './loading-skeleton';
import {
  CalendarDays, CalendarRange, Check, ChevronLeft, ChevronRight, CircleCheck,
  CirclePlay, Flame, Repeat2, Timer, X,
} from 'lucide-react';
import { dateKey, formatDuration, fullDateLabel, kindOf, habitStatus } from './planning';
import { activitySeries, weekDays } from './workspace-tools';
import { calendarPeriod, completionBars, habitStats, learningStats, taskSnapshot } from './analytics';
import { activityDays, dsaActivitySeries, localDay, platforms, streak } from './dsa-practice';
import { EmptyList, Modal, PanelHeading } from './ui';
import codechefLogo from './assets/codechef.svg';
import leetcodeLogo from './assets/leetcode.svg';
import './analytics.css';

const dayDate = day => new Date(day + 'T12:00:00');
const shortDate = day => dayDate(day).toLocaleDateString('en-GB', { day:'numeric', month:'short' });
const weekday = day => dayDate(day).toLocaleDateString('en-US', { weekday:'short' });
const rangeLabel = (start, end) => new Intl.DateTimeFormat('en-GB', {day:'numeric', month:'short', year:'numeric'})
  .formatRange(dayDate(start), dayDate(end));
const sum = (rows, key) => rows.reduce((n, row) => n + row[key], 0);
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

function Metric({ icon: Icon, tone, title, value, children }) {
  return <div className={'tool-card insight ' + tone}>
    <div><span><Icon size={17} aria-hidden="true"/></span>{title}</div>
    <strong>{value}</strong>
    <p>{children}</p>
  </div>;
}

function Overview({ snapshot, habits, weekly, sessions }) {
  const longest = habits.reduce((top, habit) => habit.current > (top?.current || 0) ? habit : top, null);
  return <section className="insight-grid" aria-label="Current progress">
    <Metric icon={CalendarDays} tone="violet" title="Completed this week" value={snapshot.week}>
      {plural(snapshot.lastWeek, 'task')} last week
    </Metric>
    <Metric icon={CalendarRange} tone="teal" title="Completed this month" value={snapshot.month}>
      {plural(snapshot.lastMonth, 'task')} last month
    </Metric>
    <Metric icon={Flame} tone="amber" title="Top habit streak" value={plural(longest?.current || 0, 'day')}>
      {longest?.task.title || 'No active streak'}
    </Metric>
    <Metric icon={Timer} tone="blue" title="Focus this week" value={formatDuration(60 * sum(weekly, 'focusMinutes'))}>
      {plural(sessions, 'session')} completed
    </Metric>
  </section>;
}

function TaskStatus({ snapshot }) {
  const { total, completed, pending, overdue } = snapshot;
  const groups = [['Completed', completed, '#7057dc'], ['Pending', pending, '#b5a9ef'], ['Overdue', overdue, '#ed955d']];
  let offset = 0;
  return <section className="tool-card task-status">
    <PanelHeading title="Task status" subtitle={plural(total, 'task') + ' in your workspace'}/>
    <div className="task-distribution">
      <div className="completion-ring">
        <svg viewBox="0 0 120 120" aria-hidden="true">
          <circle cx="60" cy="60" r="52" stroke="#eeedf6"/>
          {total > 0 && groups.map(([label, count, color]) => {
            const percent = 100 * count / total;
            const start = offset;
            offset += percent;
            if (!count) return null;
            const gap = count === total ? 0 : Math.min(0.8, percent / 4);
            return <circle key={label} cx="60" cy="60" r="52" pathLength="100" stroke={color}
              strokeDasharray={(percent - gap) + ' 100'} strokeDashoffset={-start}/>;
          })}
        </svg>
        <strong>{total ? Math.round(100 * completed / total) + '%' : '—'}</strong><span>complete</span>
      </div>
      <div className="status-legend">{groups.map(([label, count, color]) =>
        <div key={label}><i style={{background:color}}/>{label}<strong>{count}</strong></div>)}</div>
    </div>
  </section>;
}

function CompletionChart({ snapshot, today, unit, period, label, changeUnit, back, setBack }) {
  const [selected, select] = useState(null);
  const close = useCallback(() => select(null), []);
  const bars = completionBars(snapshot, period, unit);
  const week = unit === 'week';
  const total = bars.reduce((n, bar) => n + bar.items.length, 0);
  const max = Math.max(1, ...bars.map(bar => bar.items.length));
  const active = bars.find(bar => bar.first === selected);
  const description = bar => bar.first === bar.last ? fullDateLabel(bar.first) : rangeLabel(bar.first, bar.last);
  return <section className="tool-card completion-trend">
    <div className="trend-head">
      <h2>Task completions</h2>
      <div className="trend-toggle" role="group" aria-label="Chart interval">
        {['week','month'].map(key => <button key={key} aria-pressed={key === unit} onClick={() => changeUnit(key)}>
          {key === 'week' ? 'Weekly' : 'Monthly'}
        </button>)}
      </div>
    </div>
    <div className="trend-range">
      <div className="range-navigation">
        <button className="icon-button" aria-label={'Previous ' + unit} onClick={() => setBack(back + 1)}><ChevronLeft size={16}/></button>
        <span aria-live="polite">{label}</span>
        <button className="icon-button" aria-label={'Next ' + unit} disabled={!back} onClick={() => setBack(back - 1)}><ChevronRight size={16}/></button>
      </div>
      <strong>{plural(total, 'task')}</strong>
    </div>
    <div className="completion-plot" role="group" aria-label={'Completed tasks for ' + label}>
      {bars.map(bar => {
        const count = bar.items.length;
        const current = bar.first <= today && bar.last >= today;
        const from = Number(bar.first.slice(-2));
        const caption = week ? weekday(bar.first) : from + (bar.first === bar.last ? '' : '–' + Number(bar.last.slice(-2)));
        return <button key={bar.first} className={'completion-column' + (current ? ' current' : '')}
          disabled={!count} onClick={() => select(bar.first)} aria-haspopup={count ? 'dialog' : undefined}
          aria-label={description(bar) + (bar.future ? ', upcoming' : ', ' + plural(count, 'completed task'))}>
          <span className="bar-space">
            <b>{bar.future ? '–' : count}</b>
            <span style={{height: count ? 80 * count / max + '%' : '0'}}/>
          </span>
          <span>{caption}</span>
        </button>;
      })}
    </div>
    <div className="trend-note">
      <span>{total ? 'Select a bar to see completed tasks.' : 'No tasks completed in this ' + unit + '.'}</span>
      {!!back && <button onClick={() => setBack(0)}>This {unit}</button>}
    </div>
    {active && <Modal title="Completed tasks" subtitle={description(active)} onClose={close}>
      <div className="completed-records">{active.items.map(item =>
        <div className="tool-list-row" key={item.id}>
          <CircleCheck size={17}/><div><strong>{item.title}</strong></div>
          <span>{shortDate(item.day)}{item.estimated ? ' (est.)' : ''}</span>
        </div>)}</div>
    </Modal>}
  </section>;
}

function StreakLabel({ count }) {
  return <span className={'streak-label' + (count ? ' active' : '')}>
    <Flame size={14} aria-hidden="true"/>{count ? count + '-day streak' : 'No streak'}
  </span>;
}

function HabitList({ habits, today }) {
  const days = weekDays(today);
  return <section className="tool-card progress-list">
    <PanelHeading icon={Repeat2} title="Habit streaks" subtitle="Last 7 days"/>
    {!habits.length && <EmptyList icon={Repeat2} title="No habits yet">Days count automatically from each habit’s start date.</EmptyList>}
    {habits.map(({task, current, best}) => <div key={task.id} className="progress-item">
      <div className="progress-name"><strong>{task.title}</strong><StreakLabel count={current}/></div>
      <div className="habit-history">
        <div className="habit-week">{days.map(day => {
          const result = habitStatus(task, day, today);
          const status = result === 'success' ? 'Done' : result === 'slip' ? 'Missed' : day < task.due_date ? 'Not started' : day === today ? 'Pending' : 'No entry';
          const title = shortDate(day) + ' · ' + status;
          return <span key={day} title={title} role="img" aria-label={title} className={day === today ? 'today' : ''}>
            {weekday(day)[0]}<i className={status === 'Done' ? 'done' : status === 'Missed' ? 'missed' : ''}>
              {status === 'Done' ? <Check size={12} strokeWidth={3}/> : status === 'Missed' ? <X size={12}/> : null}
            </i>
          </span>;
        })}</div>
        <span>Best <b>{plural(best, 'day')}</b></span>
      </div>
    </div>)}
  </section>;
}

function CourseList({ courses }) {
  return <section className="tool-card progress-list">
    <PanelHeading icon={CirclePlay} title="Course progress" subtitle={courses.length ? courses.filter(c => c.stats.done).length + ' of ' + courses.length + ' complete' : null}/>
    {!courses.length && <EmptyList icon={CirclePlay} title="No courses yet">Your courses and study streaks will appear here.</EmptyList>}
    {courses.map(({task, stats, current}) =>
      <div className="progress-item" key={task.id}>
        <div className="progress-name"><strong>{task.title}</strong><b>{stats.percent}%</b></div>
        <div className="learning-track" role="progressbar" aria-label={task.title} aria-valuenow={stats.percent}>
          <div style={{width: stats.percent + '%'}}/>
        </div>
        <div className="course-numbers">
          <span>{stats.byVideos ? stats.videos + ' of ' + stats.items.length + (task.course?.type==='coding'?' questions':' videos') :
            formatDuration(stats.seconds) + ' of ' + formatDuration(stats.totalSeconds)}
            {stats.byVideos && stats.seconds > 0 && ' · ' + formatDuration(stats.seconds)}
          </span>
          {stats.done ? <b>Completed</b> : <StreakLabel count={current}/>}
        </div>
      </div>)}
  </section>;
}

function ActivityHistory({ rows, practice, dsaSync, label, today }) {
  const errors = platforms.filter(p => dsaSync.errors[p.id]).map(p => p.name);
  const loading = practice.status === 'loading';
  return <section className="tool-card activity-history">
    <PanelHeading title="Activity breakdown" subtitle={label}/>
    <div className="history-totals">
      {[
        ['Tasks completed', sum(rows, 'tasks')], ['Habit successes', sum(rows, 'habits')], ['Logged misses', sum(rows, 'slips')],
        ['Videos completed', sum(rows, 'videos')], ['Questions solved', sum(rows, 'questions')], ['Focus time', formatDuration(60 * sum(rows, 'focusMinutes'))],
      ].map(([title, value]) => <div key={title}><span>{title}</span><strong>{value}</strong></div>)}
    </div>
    {loading ? <LoadingSkeleton variant="rows" label="Loading coding activity"/> :
      <div className="coding-breakdown">{platforms.map(({id, name}) => {
        const active = rows.filter(day => day[id] > 0).length;
        const current = streak(activityDays(practice.state, id), today);
        return <div key={id}>
          <img src={id === 'codechef' ? codechefLogo : leetcodeLogo} alt=""/>
          <div><strong>{name}</strong><p>{plural(active, 'active day')} · {sum(rows, id)} {sum(rows, id) === 1 ? 'activity' : 'activities'}</p></div>
          <div><strong>{practice.state.profiles[id]?.snapshot?.solved?.toLocaleString() ?? '—'} solved overall</strong>
            <p>Current streak · {plural(current, 'day')}</p></div>
        </div>;
      })}</div>}
    {errors.length > 0 && <p role="status" className="tool-muted">Could not refresh {errors.join(' and ')}. Open Coding platform to retry.</p>}
    <details className="analytics-details">
      <summary><ChevronRight size={16}/>Daily breakdown</summary>
      <div className="breakdown">
        <div className="breakdown-header"><span>Day</span><span>Tasks</span><span>Habits</span><span>Missed</span><span>Videos</span><span>Questions</span><span>Focus</span><span>CodeChef</span><span>LeetCode</span></div>
        {rows.map(row => <div key={row.day}>
          <strong>{shortDate(row.day)}</strong>
          <span><small>Tasks</small>{row.tasks}</span><span><small>Habits</small>{row.habits}</span>
          <span><small>Missed</small>{row.slips}</span><span><small>Videos</small>{row.videos}</span><span><small>Questions</small>{row.questions}</span>
          <span><small>Focus</small>{row.focusMinutes} min</span>
          {platforms.map(({id,name}) => <span key={id}><small>{name}</small>{loading ? '—' : row[id]}</span>)}
        </div>)}
      </div>
    </details>
  </section>;
}

export function AnalyticsView({ tasks, tools, practice, dsaSync }) {
  const today = dateKey();
  const [unit, setUnit] = useState('week');
  const [back, setBack] = useState(0);
  const snapshot = useMemo(() => taskSnapshot(tasks, today), [tasks, today]);
  const habits = useMemo(() => tasks.filter(t => kindOf(t) === 'habit').map(t => habitStats(t, today)), [tasks, today]);
  const courses = useMemo(() => tasks.filter(t => kindOf(t) === 'course').map(t => learningStats(t, today))
    .sort((a, b) => Number(a.stats.done) - Number(b.stats.done)), [tasks, today]);
  const week = useMemo(() => calendarPeriod(today, 'week'), [today]);
  const weekly = useMemo(() => activitySeries(tasks, tools.sessions, week.elapsed, today), [tasks, tools.sessions, week, today]);
  const sessions = tools.sessions.filter(s => week.elapsed.includes(localDay(new Date(s.completed_at)))).length;
  const period = useMemo(() => calendarPeriod(today, unit, back), [today, unit, back]);
  const label = unit === 'week' ? rangeLabel(period.start, period.end) :
    dayDate(period.start).toLocaleDateString('en-GB', {month:'long', year:'numeric'});
  const rows = useMemo(() => {
    const coding = dsaActivitySeries(practice.state, period.elapsed);
    const series = unit === 'week' && !back ? weekly : activitySeries(tasks, tools.sessions, period.elapsed, today);
    return series.map((row, i) => ({...row, ...coding[i]}));
  }, [period, practice.state, unit, back, weekly, tasks, tools.sessions, today]);
  function changeUnit(next) {
    if (unit !== next) { setUnit(next); setBack(0); }
  }
  return <div className="tools-page analytics-page">
    <Overview snapshot={snapshot} habits={habits} weekly={weekly} sessions={sessions}/>
    <div className="trend-grid">
      <CompletionChart {...{snapshot, today, period, label, unit, changeUnit, back, setBack}}/>
      <TaskStatus snapshot={snapshot}/>
    </div>
    {(snapshot.estimated > 0 || snapshot.undated > 0) && <p className="analytics-footnote">
      {snapshot.estimated > 0 && 'Older completions without a log use the task’s due date. '}
      {snapshot.undated > 0 && 'Completions without a usable date only count toward task status.'}
    </p>}
    <div className="tools-page tools-pair progress-pair">
      <HabitList habits={habits} today={today}/><CourseList courses={courses}/>
    </div>
    <ActivityHistory {...{rows, practice, dsaSync, label, today}}/>
  </div>;
}
