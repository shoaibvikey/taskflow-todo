import React, { useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, CircleCheck, Pencil, Plus, Repeat2 } from 'lucide-react';
import { dateKey, kindOf, shiftDate } from './planning';
import { calendarDays, calendarEntries, shiftMonth } from './task-calendar';
import { isRecurring } from './task-recurrence';
import './task-calendar.css';

const weekdayNames = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const format = (day, options) => new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {...options, timeZone:'UTC'});
const titleOf = entry => entry.video?.title || entry.task.title;
const kindLabel = task => kindOf(task) === 'habit' ? 'Habit' : kindOf(task) === 'course' ? 'Course' : isRecurring(task) ? 'Recurring' : 'Task';
const colorOf = (task, projects) => projects.find(p => p.id === task.project_id)?.color || 'violet';

export function TaskCalendarView({ tasks, projects, today, onAdd, onOpen, onToggle, busy }) {
  const [selected, setSelected] = useState(today);
  const [mode, setMode] = useState('month');
  const days = useMemo(() => calendarDays(selected, mode), [selected, mode]);
  const {entries, unscheduled} = useMemo(() => calendarEntries(tasks, days, today), [tasks, days, today]);
  const month = selected.slice(0,7);
  const selectedEntries = entries[selected] || [];
  function move(direction) {
    setSelected(day => mode === 'month' ? shiftMonth(day, direction) : shiftDate(day, direction * 7));
  }
  const period = mode === 'month' ? format(selected, {month:'long',year:'numeric'}) :
    format(days[0], {month:'short',day:'numeric'}) + ' – ' + format(days[6], {month:'short',day:'numeric',year:'numeric'});
  function agenda(list, day) {
    return list.length ? <div className="calendar-agenda-list">{list.map((entry, i) => {
      const {task, video, occurrence, complete} = entry;
      const kind = kindOf(task);
      const canToggle = kind === 'task' || !!video;
      return <div className="calendar-agenda-row" key={task.id + ':' + (video ? video.id + ':' + video.start : occurrence || i)}>
        <span className={'calendar-dot ' + colorOf(task, projects)}/>
        <button className="calendar-entry-open" onClick={() => onOpen(entry, day)}>
          <strong className={complete ? 'calendar-done' : ''}>{titleOf(entry)}</strong>
          <span>{kindLabel(task)}{video ? ' · ' + task.title : ''}{task.reminder_time ? ' · ' + task.reminder_time.slice(0,5) : ''}</span>
        </button>
        {canToggle && <button className="secondary calendar-row-action" disabled={busy} aria-label={(complete ? 'Reopen ' : 'Complete ') + titleOf(entry)}
          onClick={() => onToggle(task, video, occurrence)}><CircleCheck size={17}/><span>{complete ? 'Done' : 'Complete'}</span></button>}
        <button className="icon-button calendar-row-action" aria-label={'Open ' + titleOf(entry)} onClick={() => onOpen(entry, day)}><Pencil size={16}/></button>
      </div>;
    })}</div> : <p className="calendar-empty">Nothing scheduled for this day.</p>;
  }
  return <section className="task-calendar" aria-label="Task calendar">
    <div className="calendar-toolbar">
      <div className="calendar-period">
        <button className="icon-button" aria-label={'Previous ' + mode} onClick={() => move(-1)}><ChevronLeft size={19}/></button>
        <h2 aria-live="polite">{period}</h2>
        <button className="icon-button" aria-label={'Next ' + mode} onClick={() => move(1)}><ChevronRight size={19}/></button>
      </div>
      <div className="calendar-controls">
        <button className="secondary" onClick={() => setSelected(dateKey())}>Today</button>
        <div className="calendar-switch" role="group" aria-label="Calendar view">
          {['month','week'].map(value => <button key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>{value === 'month' ? 'Month' : 'Week'}</button>)}
        </div>
      </div>
    </div>
    {mode === 'month' ? <div className="calendar-month">
      {weekdayNames.map(name => <div className="calendar-weekday" key={name}>{name}</div>)}
      {days.map(day => <button key={day} className={'calendar-cell' + (day.slice(0,7) !== month ? ' outside' : '') +
        (day === selected ? ' selected' : '') + (day === today ? ' today' : '')}
        aria-label={format(day, {weekday:'long',month:'long',day:'numeric',year:'numeric'}) + ', ' + entries[day].length + ' scheduled'}
        aria-pressed={day === selected} onClick={() => setSelected(day)}>
        <span className="calendar-number">{Number(day.slice(-2))}</span>
        <span className="calendar-chips">{entries[day].slice(0,3).map((entry, i) =>
          <span key={i} className={'calendar-chip ' + colorOf(entry.task, projects)}>{isRecurring(entry.task) && <Repeat2 size={11}/>}<span>{titleOf(entry)}</span></span>)}
          {entries[day].length > 3 && <span className="calendar-more">+{entries[day].length-3} more</span>}</span>
        <span className="calendar-mobile-count">{entries[day].length > 0 && <><i/>{entries[day].length}</>}</span>
      </button>)}
    </div> : <div className="calendar-week">
      {days.map((day, i) => <section key={day} className={'calendar-week-section' + (day === today ? ' is-today' : '')}>
        <div className="calendar-week-heading">
          <h3>{weekdayNames[i]} <span>{format(day, {month:'short',day:'numeric'})}</span>{day === today && <small>Today</small>}</h3>
          <button className="icon-button" aria-label={'Add task on ' + day} onClick={() => onAdd(day)}><Plus size={17}/></button>
        </div>
        {agenda(entries[day], day)}
      </section>)}
    </div>}
    {mode === 'month' && <section className="calendar-agenda">
      <div className="calendar-agenda-header">
        <div><span className="calendar-eyebrow"><CalendarDays size={14}/> Selected day</span>
          <h3>{format(selected, {weekday:'long',month:'long',day:'numeric'})}</h3></div>
        <button className="secondary" onClick={() => onAdd(selected)}><Plus size={16}/>Add task</button>
      </div>
      {agenda(selectedEntries, selected)}
    </section>}
    {unscheduled.length > 0 && <section className="calendar-agenda">
      <div className="calendar-agenda-header"><h3>Unscheduled tasks</h3></div>
      {agenda(unscheduled, null)}
    </section>}
  </section>;
}
