import React, { useState } from 'react';
import {
  ArrowDownUp, CalendarDays, Check, ChevronRight, CircleCheck, CirclePlay,
  ClipboardList, Clock3, Flag, History, Pencil, Play, Plus, Repeat2, Search, SlidersHorizontal, Trash2, X,
} from 'lucide-react';
import { assignmentDone, assignmentKey, dateKey, dateLabel, doneOn, formatDuration, habitStatus, kindOf, scheduledOn } from './planning';
import { isRecurring } from './task-recurrence';
import { isPlayable } from './video-utils';

export function QuickAdd({ busy, onSave, onDetails, onCancel }) {
  const [title, setTitle] = useState('');
  return <form className="quick-add" onSubmit={e => {
    e.preventDefault();
    if (title.trim()) onSave(title.trim());
  }} onKeyDown={e => { if (e.key === 'Escape') onCancel(); }}>
    <input aria-label="Task name" placeholder="Task name" value={title} onChange={e => setTitle(e.target.value)}
      maxLength={200} required autoFocus disabled={busy}/>
    <button type="button" className="icon-button" title="More options" aria-label="More task options"
      disabled={busy} onClick={() => onDetails(title.trim())}><SlidersHorizontal size={18}/></button>
    <button className="primary" disabled={busy || !title.trim()}>Add</button>
    <button type="button" className="icon-button" aria-label="Cancel new task" onClick={onCancel}><X size={18}/></button>
  </form>;
}

function TodayProgress({ done, total }) {
  const percent = total ? Math.round(done / total * 100) : 0;
  return <div className="today-progress">
    <div className="progress-caption"><strong>Today’s progress</strong>
      <span>{total ? done+' of '+total+' complete' : 'No tasks scheduled'}</span></div>
    <div role="progressbar" aria-label="Today's progress" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100}>
      <span style={{width: percent + '%'}}/>
    </div>
    <strong className="progress-value">{percent}%</strong>
  </div>;
}

function Details({ task, video, occurrence, showPriority }) {
  const kind = kindOf(task);
  if (video) return <span className="task-meta">
    <CirclePlay size={14}/>
    {task.course?.type==='coding' ? <span>{task.title}{video.day !== dateKey() && ' · ' + dateLabel(video.day)}</span> :
    <span>{task.title} · {video.day !== dateKey() && dateLabel(video.day) + ' · '}
      {formatDuration(video.end - video.start)}{video.start > 0 || video.end < video.seconds ? ' segment' : ''}</span>}
  </span>;
  if (kind === 'course') return <span className="task-meta"><CirclePlay size={14}/>Course challenge</span>;
  const due = occurrence || task.due_date;
  const overdue = !isRecurring(task) && task.due_date && task.due_date < dateKey() && !task.completed;
  const time = task.reminder_time && new Date('2000-01-01T' + task.reminder_time)
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  if (kind === 'habit') return <span className="task-meta"><Repeat2 size={14}/>
    {task.habit_mode === 'quit' ? 'Quit habit' : 'Daily habit'}{time && ' · ' + time}
  </span>;
  return <span className="task-meta">
    {time ? <Clock3 size={14}/> : <CalendarDays size={14}/>}
    <span className={overdue ? 'overdue' : ''}>
      {isRecurring(task) && <Repeat2 size={14}/>}
      {time && due === dateKey() ? time : [dateLabel(due), time].filter(Boolean).join(' · ')}
    </span>
    {(showPriority || task.priority === 'High') && task.priority &&
      <span className={'task-flag' + (task.priority === 'High' ? ' high' : '')}><Flag size={12}/>{task.priority}</span>}
  </span>;
}

function TaskRow({ entry, project, busy, editMode, showPriority, onToggle, onMark, onPlay, onEdit, onHistory, onDelete }) {
  const { task, video, occurrence } = entry;
  const complete = video ? assignmentDone(task, video) : doneOn(task, occurrence || dateKey());
  const title = video ? video.title : task.title;
  const futureHabit = kindOf(task) === 'habit' && !scheduledOn(task);
  const missLabel = task.habit_mode === 'quit' ? 'Slip' : 'Missed';
  const action = video ? (task.course?.type==='coding' ? (complete?'Mark unsolved: ':'Mark solved: ') : (complete ? 'Mark unwatched: ' : 'Mark watched: '))
    : kindOf(task) === 'course' ? 'Open course ' : futureHabit ? 'Not scheduled today: ' : complete ? 'Reopen ' : 'Complete ';
  const check = <span className={'check-button' + (complete ? ' checked' : '')} aria-hidden="true">
    {complete && <Check size={14} strokeWidth={3}/>}
  </span>;
  const copy = <span className="task-details">
    <span className="task-name">{title}</span>
    <Details task={task} video={video} occurrence={occurrence} showPriority={showPriority}/>
  </span>;
  const tag = project && <span className={'project-tag ' + project.color}><span className="tag-dot"/>{project.name}</span>;
  const toggle = () => onToggle(task, video, occurrence);
  return <div className={'task-row' + (complete ? ' is-complete' : '') + (editMode ? ' editing' : '')}>
    {editMode ? <>
      <button className="task-check" disabled={busy || futureHabit} aria-label={action + title} onClick={toggle}>{check}</button>
      <button className="task-edit" onClick={() => onEdit(task)}>{copy}{tag}</button>
      <div className="card-tools">
        <button className="icon-button" aria-label={'Edit ' + title} title="Edit" onClick={() => onEdit(task)}><Pencil size={16}/></button>
        <button className="icon-button" aria-label={'Activity for ' + title} title="Activity" onClick={() => onHistory(task)}><History size={16}/></button>
        <button className="icon-button card-delete" aria-label={'Delete ' + title} title="Delete" onClick={() => onDelete(task)}><Trash2 size={16}/></button>
      </div>
    </> : <>
      <button className={'task-toggle' + (futureHabit ? ' unscheduled' : '')} disabled={busy || futureHabit} onClick={toggle} aria-label={action + title}>
        {check}{copy}{tag}
      </button>
      {onMark && kindOf(task) === 'habit' && !futureHabit &&
        <button className="secondary miss-button" disabled={busy} aria-label={missLabel + ' today: ' + title}
          aria-pressed={habitStatus(task, dateKey()) === 'slip'} onClick={() => onMark(task, 'slip')}>{missLabel}</button>}
      {video && isPlayable(task, video) && <button className="icon-button task-play" title="Play"
        aria-label={'Play ' + title} onClick={() => onPlay(task, video)}><Play size={16}/></button>}
    </>}
  </div>;
}

export function TaskPanel({ model, projects, view, tab, onTab, sort, onSort, onNew, onMark, ...actions }) {
  const [query,setQuery]=useState('');
  const [searching,setSearching]=useState(false);
  const filter=query.trim().toLowerCase();
  const matches=({task,video})=>!filter || [task.title,video?.title,projects.find(p=>p.id===task.project_id)?.name]
    .some(value=>value?.toLowerCase().includes(filter));
  const rows=model.rows.filter(matches), completedRows=model.completedRows.filter(matches);
  const count=rows.length + completedRows.length;
  function clearSearch(){setQuery('');setSearching(false);}
  const periods = view === 'all' ? ['Today','Upcoming','Completed','All tasks'] : ['All tasks','Open','Completed'];
  const renderRow = entry => <TaskRow key={entry.task.id + (entry.video ? ':' + assignmentKey(entry.video) : entry.occurrence ? ':' + entry.occurrence : '')}
    entry={entry} project={projects.find(p => p.id === entry.task.project_id)}
    onMark={tab === 'Today' ? onMark : undefined}
    showPriority={actions.editMode || sort === 'Priority'} {...actions}/>;
  return <>
    {tab==='Today' && <TodayProgress done={model.done} total={model.total}/>}
    <section className="task-panel" aria-label="Task list">
      <div className="list-toolbar" data-summary={count + (count===1 ? " item" : " items")}>
        <div className="task-periods" role="group" aria-label={view === 'all' ? 'Task period' : 'Task status'}>
          {periods.map(t => <button key={t} aria-pressed={tab === t} onClick={() => onTab(t)}>{t}</button>)}
        </div>
        <button className="icon-button task-search-toggle" aria-expanded={searching} aria-label="Search this list"
          title="Search this list" onClick={()=>searching?clearSearch():setSearching(true)}><Search size={17}/></button>
        <label className="task-sort" title={'Sort by ' + sort}>
          <ArrowDownUp size={15} aria-hidden="true"/><span>{sort}</span>
          <select aria-label="Sort tasks" value={sort} onChange={e => onSort(e.target.value)}>
            <option>Due date</option><option>Priority</option><option>Name</option>
          </select>
        </label>
      </div>
      {searching&&<div className="task-search"><Search size={17}/>
        <input autoFocus type="search" aria-label="Find task or project" placeholder="Find a task or project" value={query}
          onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')clearSearch();}}/>
        <button className="icon-button" aria-label="Close search" onClick={clearSearch}><X size={16}/></button></div>}
      <div className="task-list">
        {rows.length ? rows.map(renderRow) : filter ? (!completedRows.length && <div className="empty"><strong>No matches in this list</strong>
            <button className="secondary" onClick={clearSearch}>Clear search</button></div>) : completedRows.length ?
          <div className="caught-up"><CircleCheck size={18}/> All caught up for today</div> :
          <div className="empty"><ClipboardList size={28}/><strong>No tasks found</strong>
            <span>Add a task or change your filters.</span>
            <button className="secondary" onClick={onNew}><Plus size={16}/>Add task</button>
          </div>}
      </div>
      {completedRows.length > 0 && <details key={Boolean(filter)} open={filter?true:undefined} className="completed-group">
        <summary><ChevronRight size={16}/>Completed ({completedRows.length})</summary>
        <div className="task-list">{completedRows.map(renderRow)}</div>
      </details>}
    </section>
  </>;
}
