import { useHeatmapRange } from './responsive';
import React, { useState } from 'react';
import { CalendarDays, Check, CircleAlert, Clock3, Flame, History, Import, LoaderCircle, Play, Plus, Repeat2, Target, Pencil, Trash2, X } from 'lucide-react';
import { Modal, OptionalMark } from './ui';
import { supabase } from './data';
import { importErrorMessage } from './function-errors';
import { VideoAssignmentRow } from './video-player';
import { dateKey, fullDateLabel, heatmapWindow, logsOf, withLog, streak, courseStats, formatDuration, parseYoutubeUrl, manualItems, videoSchedule, assignmentKey } from './planning';

export function Heatmap({ task, onDay }) {
  const {months:monthCount}=useHeatmapRange();
  const {days,weeks}=heatmapWindow(dateKey(),monthCount);
  const logs=logsOf(task);
  const start=task.kind==='course' ? task.course?.start_date : task.due_date;
  const stats=task.kind==='course'?courseStats(task):null;
  function level(day) {
    const log=logs[day];
    if(!log) return 0;
    if(log.status==='slip') return -1;
    if(stats) {
      const amount=(log.seconds||0)+stats.items.filter(i=>(log.video_ids||[]).includes(i.id)).reduce((n,i)=>n+i.seconds,0);
      const target=stats.byVideos ? stats.target* (stats.totalSeconds/Math.max(1,stats.items.length)) : stats.target;
      return amount ? Math.max(1,Math.min(4,Math.ceil(amount/Math.max(1,target)*4))) : 0;
    }
    return log.status==='success'?4:0;
  }
  let previousMonth='';
  const months=Array.from({length:weeks},(_,i)=>{
    const week=days.slice(i*7,i*7+7).filter(Boolean);
    const d=(i && week.find(day=>day.endsWith('-01'))) || week[0];
    const month=d.slice(0,7);
    if (month===previousMonth) return '';
    previousMonth=month;
    return new Date(d+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',timeZone:'UTC'});
  });
  return <div className="heatmap" role="group" aria-label={'Activity over the past '+monthCount+' months'}>
    <div className="heat-scroll"><div className="heat-inner" style={{'--heat-weeks':weeks}}>
      <div className="heat-months">{months.map((m,i)=><span key={i}>{m}</span>)}</div>
      <div className="heat-body"><div className="heat-weekdays"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div className="heat-grid">{days.map((day,index)=>{
        if (!day) return <span key={'padding-'+index} className="heat-empty" aria-hidden="true"/>;
        const l=level(day), future=day>dateKey(), editable=!!onDay&&!future&&(!start||day>=start);
        const label=day+' · '+(l===-1?'Slip':l?'Activity':'No activity');
        return editable ? <button key={day} className={'heat-cell level-'+l} title={label} aria-label={label} onClick={()=>onDay(day)}/> :
          <span key={day} className={'heat-cell level-'+l+(future?' future':'')} title={label}/>;
      })}</div></div>
    </div></div>
    <div className="heat-legend"><span>Less</span>{[0,1,2,3,4].map(n=><i key={n} className={'heat-cell level-'+n}/>)}<span>More</span>{days.some(day=>day&&logs[day]?.status==='slip')&&<><i className="heat-cell level--1"/><span>Slip</span></>}</div>
  </div>;
}

export function HabitForm({task, projects, onSave, onClose, busy}) {
  const [f,setF]=useState(task || {title:'',kind:'habit',habit_mode:'build',project_id:projects[0]?.id||'',priority:'Medium',due_date:dateKey(),notes:'',completed:false,activity:{},reminder_time:'',reminder_lead:0});
  const change=e=>setF(v=>({...v,[e.target.name]:e.target.value}));
  return <Modal title={task?'Edit habit':'New habit'} className="habit-form-modal" onClose={onClose}>
    <form onSubmit={e=>{e.preventDefault();if(f.title.trim())onSave({...f,title:f.title.trim(),project_id:f.project_id||null,reminder_time:f.reminder_time||null,reminder_lead:0});}}>
      <label>Habit name<input name="title" value={f.title} onChange={change} required maxLength={200} placeholder="e.g. Avoid cigarettes"/></label>
      <div className="form-grid"><label>Habit type<select name="habit_mode" value={f.habit_mode} onChange={change}><option value="build">Build a habit</option><option value="quit">Quit a habit</option></select></label>
      <label>Project <OptionalMark/><select name="project_id" value={f.project_id||''} onChange={change}><option value="">No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label></div>
      <div className="form-grid"><label>Start date<input type="date" name="due_date" value={f.due_date||''} onChange={change} required/></label>
      <label>Daily reminder <OptionalMark/><input type="time" name="reminder_time" value={f.reminder_time||''} onChange={change}/></label></div>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{task?'Save':'Create'}</button></div>
    </form>
  </Modal>;
}

export function HabitCard({task,onUpdate,onEdit,onDelete,onDay,busy,editMode}) {
  const log=logsOf(task)[dateKey()];
  function mark(status) { onUpdate(withLog(task,dateKey(),log?.status===status?null:{status})); }
  return <article className="feature-card">
    <div className="feature-card-head"><div className="feature-title"><span className="feature-icon"><Repeat2 size={20}/></span><div><h3>{task.title}</h3><span className="muted">{task.habit_mode==='quit'?'Quit habit':'Build habit'} · Daily</span></div></div>
    {editMode&&<div className="card-tools"><button className="icon-button" aria-label={'Edit habit: '+task.title} title="Edit habit" onClick={()=>onEdit(task)}><Pencil size={17}/></button><button className="icon-button card-delete" aria-label={'Delete habit: '+task.title} title="Delete habit" onClick={()=>onDelete(task)}><Trash2 size={17}/></button></div>}</div>
    <div className="streak"><Flame size={16}/>{streak(task)} day streak</div>
    <Heatmap task={task} onDay={day=>onDay(task,day)}/>
    <div className="feature-actions"><span className="muted">Today</span><button className={log?.status==='success'?'primary':'secondary'} disabled={busy||!!task.due_date&&task.due_date>dateKey()} onClick={()=>mark('success')}><Check size={16}/>{task.habit_mode==='quit'?'Stayed clear':'Done'}</button>
    <button className={log?.status==='slip'?'slip-active':'secondary'} disabled={busy||!!task.due_date&&task.due_date>dateKey()} onClick={()=>mark('slip')}><CircleAlert size={16}/>{task.habit_mode==='quit'?'Slip':'Missed'}</button></div>
    <button className="secondary mobile-log-day" onClick={()=>onDay(task,dateKey())}><History size={16}/> Log another date</button>
  </article>;
}

export function DayForm({task,day,onSave,onClose,busy}) {
  const [selectedDay,setSelectedDay]=useState(day);
  const [status,setStatus]=useState(logsOf(task)[day]?.status||'success');
  return <Modal title="Log habit activity" onClose={onClose}>
    <form onSubmit={e=>{e.preventDefault();onSave(withLog(task,selectedDay,status==='clear'?null:{status}));}}>
      <label>Date<input type="date" value={selectedDay} min={task.due_date||undefined} max={dateKey()} required onChange={e=>{setSelectedDay(e.target.value);setStatus(logsOf(task)[e.target.value]?.status||'success');}}/></label>
      <label>Result<select value={status} onChange={e=>setStatus(e.target.value)}><option value="success">{task.habit_mode==='quit'?'Stayed clear':'Done'}</option><option value="slip">{task.habit_mode==='quit'?'Slip':'Missed'}</option><option value="clear">Clear entry</option></select></label>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Save entry</button></div>
    </form>
  </Modal>;
}

export function CourseForm({projects,onSave,onClose,busy,user}) {
  const [source,setSource]=useState(''), [url,setUrl]=useState(''), [title,setTitle]=useState(''), [items,setItems]=useState(null);
  const [count,setCount]=useState(10), [hours,setHours]=useState(5);
  const [pace,setPace]=useState('days'), [target,setTarget]=useState(50), [start,setStart]=useState(dateKey());
  const [time,setTime]=useState(''), [project,setProject]=useState(projects[0]?.id||''), [error,setError]=useState(''), [loading,setLoading]=useState(false);
  const manual=source==='manual';
  function changeSource(value) {
    setSource(value); setUrl(''); setTitle(''); setItems(null); setError('');
  }
  async function fetchCourse() {
    setError('');
    try {
      parseYoutubeUrl(url.trim());
      if(!supabase||!user) throw new Error('Sign in to import videos automatically, or select Other platforms.');
      setLoading(true);
      const {data,error}=await supabase.functions.invoke('youtube-import',{body:{url:url.trim()}});
      if(error) throw new Error(await importErrorMessage(error));
      if(!data?.items?.length) throw new Error(data?.error||'No accessible videos found.');
      setTitle(data.title); setItems(data.items);
    } catch(e) { setError(e.message); } finally {setLoading(false);}
  }
  function submit(e) {
    e.preventDefault(); setError('');
    try {
      if(!source) throw new Error('Select a course source.');
      if(!manual) parseYoutubeUrl(url.trim());
      else if(url.trim()) {
        let link;
        try { link=new URL(url.trim()); } catch { throw new Error('Enter a valid URL.'); }
        if(!['http:','https:'].includes(link.protocol)) throw new Error('Enter a valid web URL.');
      }
      const n=Number(count), h=Number(hours), goal=Number(target);
      if(!title.trim()) throw new Error('Enter a course name.');
      if(!manual&&!items) throw new Error('Import the YouTube link first.');
      if(manual&&(!Number.isInteger(n)||n<1||n>1000||!Number.isFinite(h)||h<=0)) throw new Error('Enter 1–1,000 videos and a positive number of hours.');
      if(!Number.isFinite(goal)||goal<=0||pace!=='hours'&&!Number.isInteger(goal)) throw new Error('Enter a valid daily pace or number of days.');
      const course={url:url.trim(),title:title.trim(),items:manual?manualItems(n,h):items,pace,target:goal,start_date:start,estimated:manual};
      const stats=courseStats({course,due_date:start});
      if(stats.days>3650) throw new Error('Choose a plan of ten years or less.');
      onSave({title:title.trim(),kind:'course',course,project_id:project||null,priority:'Medium',due_date:start,completed:false,activity:{},notes:'',reminder_time:time||null,reminder_lead:0});
    } catch(e){setError(e.message);}
  }
  return <Modal title="New course" className="course-form-modal" onClose={onClose}>
    <form onSubmit={submit}>
      <div className="course-form-source">
      <label>Import<select value={source} onChange={e=>changeSource(e.target.value)} disabled={loading} required>
        <option value="" disabled>Select a source</option><option value="youtube">YouTube</option><option value="manual">Other platforms</option>
      </select></label>
      {source==='youtube'&&<>
        <div className="course-url-field">
          <label htmlFor="course-youtube-url">URL</label>
          <div className="course-url-input">
            <input id="course-youtube-url" type="url" value={url} onChange={e=>{setUrl(e.target.value);setItems(null);setTitle('');setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!loading&&url.trim()) fetchCourse();}}} disabled={loading} required placeholder="https://youtube.com/playlist?list=…"/>
            <button type="button" className="course-import-icon" aria-label={loading?'Importing from YouTube':items?'Import from YouTube again':'Import from YouTube'} title={items?'Import again':'Import from YouTube'} disabled={loading||!url.trim()} onClick={fetchCourse}>
              {loading?<LoaderCircle size={18} className="spin"/>:<Import size={18}/>}
            </button>
          </div>
        </div>
        {items&&<p className="muted">{items.length} videos · {formatDuration(items.reduce((n,i)=>n+i.seconds,0))}</p>}
      </>}
      {(manual||items)&&<label>Course name<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200}/></label>}
      {manual&&<>
        <div className="form-grid"><label>Video count<input type="number" min="1" max="1000" value={count} onChange={e=>setCount(e.target.value)} required/></label>
        <label>Total hours<input type="number" min=".01" max="100000" step="any" value={hours} onChange={e=>setHours(e.target.value)} required/></label></div>
        <label>URL <OptionalMark/><input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…"/></label>
      </>}
      </div>
      <div className="course-form-schedule">
      <fieldset className="course-pace"><legend>Plan by</legend>
        <div className="pace-options">{[['days','Finish in days'],['videos','Videos per day'],['hours','Hours per day']].map(([value,label])=>
          <label key={value}><input type="radio" name="course-pace" value={value} checked={pace===value}
            onChange={()=>{setPace(value);setTarget(value==='days'?50:value==='hours'?1:2);}}/><span>{label}</span></label>)}</div>
      </fieldset>
      <label>{pace==='days'?'Number of days':pace==='videos'?'Daily videos':'Daily hours'}<input type="number" min={pace==='hours'?'.01':'1'} max={pace==='days'?'3650':pace==='videos'?'1000':'24'} step={pace==='hours'?'any':'1'} value={target} onChange={e=>setTarget(e.target.value)} required/></label>
      <div className="form-grid"><label>Start date<input type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label>
      <label>Daily reminder <OptionalMark/><input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label></div>
      <label>Project <OptionalMark/><select value={project} onChange={e=>setProject(e.target.value)}><option value="">No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy||loading}>Create</button></div>
    </form>
  </Modal>;
}

export function CourseCard({task,onOpen,onEdit,onDelete,editMode}) {
  const s=courseStats(task);
  return <article className="feature-card course-card"><div className="feature-card-head"><div className="feature-title"><span className="feature-icon"><Play size={20}/></span><div><h3>{task.title}</h3><span className="muted">{s.items.length} videos · {formatDuration(s.totalSeconds)}</span></div></div>{editMode&&<div className="card-tools"><button className="icon-button" aria-label={'Edit course: '+task.title} title="Edit course" onClick={()=>onEdit(task)}><Pencil size={17}/></button><button className="icon-button card-delete" aria-label={'Delete course: '+task.title} title="Delete course" onClick={()=>onDelete(task)}><Trash2 size={17}/></button></div>}</div>
    <div className="course-progress"><span style={{width:s.percent+'%'}}/></div>
    <div className="course-stats"><strong>{s.percent}% complete</strong><span>Finish {fullDateLabel(s.end)}</span></div>
    <p className="muted"><Target size={15}/> {task.course?.pace==='hours'?formatDuration(s.target)+'/day':Math.ceil(s.items.length/s.days)+' videos/day'}</p>
    <button className="secondary" onClick={()=>onOpen(task)}>View challenge <Play size={15}/></button>
    <Heatmap task={task}/>
  </article>;
}

export function CourseDetail({task,onUpdate,onEdit,onClose,onPlay,onToggle,busy}) {
  const s=courseStats(task);
  const [minutes,setMinutes]=useState(30), [day,setDay]=useState(dateKey());
  const [planDay,setPlanDay]=useState(dateKey()<s.start?s.start:dateKey()>s.end?s.end:dateKey());
  const schedule=videoSchedule(task), plan=schedule.filter(v=>v.day===planDay);
  const dayLog=logsOf(task)[day]||{};
  function addMinutes(e) {
    e.preventDefault();const n=Number(minutes)*60;
    if(n>0&&Number.isFinite(n)) onUpdate(withLog(task,day,{...dayLog,seconds:(dayLog.seconds||0)+Math.min(n,Math.max(0,s.totalSeconds-s.seconds))}));
  }
  return <Modal title={task.title} subtitle={'Challenge ends '+fullDateLabel(s.end)} className="course-detail-modal" onClose={onClose}>
    <div className="course-progress"><span style={{width:s.percent+'%'}}/></div>
    <div className="course-stats"><strong>{s.percent}% complete</strong><span>{task.course?.pace!=='hours'?s.videos+' / '+s.items.length+' videos':formatDuration(s.seconds)+' / '+formatDuration(s.totalSeconds)}</span></div>
    {s.done&&<p className="muted">Challenge complete.</p>}
    <details className="plan-preview" open><summary>Daily video schedule</summary>
      <label className="date-field">Plan date<input type="date" value={planDay} min={s.start} max={s.end} onChange={e=>setPlanDay(e.target.value)}/></label>
      {plan.length?<div className="video-list">{plan.map(v=><VideoAssignmentRow key={assignmentKey(v)} task={task} video={v} onPlay={onPlay} onToggle={onToggle} busy={busy}/>)}</div>:<p className="muted">No videos planned for this date.</p>}
    </details>
    {!s.byVideos&&<details className="plan-preview"><summary>Log time manually</summary>
      <label className="date-field">Log date<input type="date" value={day} min={s.start} max={dateKey()} onChange={e=>setDay(e.target.value)}/></label>
      <form onSubmit={addMinutes}><label>Minutes watched<input type="number" min="1" max="1440" value={minutes} onChange={e=>setMinutes(e.target.value)} required/></label><button className="primary" disabled={busy||!day||day<s.start||s.done}><Plus size={16}/> Log time</button></form>
    </details>}
    {task.course?.pace!=='hours'&&<details className="plan-preview"><summary>All videos</summary>
      <div className="video-list">{schedule.map(v=><VideoAssignmentRow key={assignmentKey(v)} task={task} video={v} onPlay={onPlay} onToggle={onToggle} busy={busy}/>)}</div>
    </details>}
    <div className="modal-actions"><button className="secondary" onClick={()=>onEdit(task)}>Edit plan</button><button className="primary" onClick={onClose}>Close</button></div>
  </Modal>;
}

export function ActivityDetail({task,onClose}) {
  return <Modal title={task.title} subtitle="Recent activity" onClose={onClose}><Heatmap task={task}/><div className="modal-actions"><button className="secondary" onClick={onClose}>Close</button></div></Modal>;
}

export function PlanForm({task,onSave,onClose,busy}) {
  const [target,setTarget]=useState(task.course.target);
  const [title,setTitle]=useState(task.title);
  return <Modal title="Edit course" className="course-form-modal" onClose={onClose}>
    <form onSubmit={e=>{e.preventDefault();const n=Number(target);if(n>0&&title.trim())onSave({...task,title:title.trim(),course:{...task.course,target:n}});}}>
      <label>Course name<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={200} required/></label>
      <label>{task.course.pace==='days'?'Number of days':task.course.pace==='videos'?'Videos per day':'Hours per day'}<input type="number" min={task.course.pace==='hours'?'.01':'1'} max={task.course.pace==='days'?'3650':task.course.pace==='videos'?'1000':'24'} step={task.course.pace==='hours'?'any':'1'} value={target} onChange={e=>setTarget(e.target.value)} required/></label>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Save</button></div>
    </form>
  </Modal>;
}
