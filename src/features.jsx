import { ActivityCalendar } from './activity-calendar';
import React, { useState } from 'react';
import { CalendarDays, Check, CircleAlert, CirclePlay, Flame, History, Import, Play, Plus, Repeat2, Pencil, Trash2 } from 'lucide-react';
import { LoadingSkeleton } from './loading-skeleton';
import { Modal, OptionalMark } from './ui';
import { supabase } from './data';
import { importErrorMessage } from './function-errors';
import { VideoAssignmentRow } from './video-player';
import { CODING_PLATFORMS, codingCoursePlan, codingFinishDate } from './coding-course';
import { CodingCourseDetail, CodingPlanForm, CodingScheduleFields } from './coding-course-view';
import codechefLogo from './assets/codechef.svg';
import leetcodeLogo from './assets/leetcode.svg';
import { dateKey, fullDateLabel, habitProgress, habitStatus, logsOf, withLog, courseStats, formatDuration, parseYoutubeUrl, manualItems, videoSchedule, assignmentKey } from './planning';

function Heatmap({ task, onDay }) {
  const today = dateKey();
  const logs = logsOf(task);
  const stats = task.kind === 'course' ? courseStats(task) : null;
  const habit = task.kind === 'habit';
  const durations = new Map(stats?.items.map(video => [video.id, video.seconds]));
  function describe(day) {
    const log = logs[day];
    const status = habit ? habitStatus(task, day, today) : log?.status;
    if (status === 'slip') return { level: -1, label: task.habit_mode === 'quit' ? 'Slip' : 'Missed' };
    if (status === 'success') {
      const label = task.habit_mode === 'quit' ? 'Stayed clear' : 'Done';
      return { level: 4, label: log?.status ? label : label + ' (auto)' };
    }
    if (habit && day < task.due_date) return { level: 0, label: 'Not started' };
    if (habit && task.due_date && day === today) return { level: 0, label: 'Pending until midnight' };
    if (stats && log) {
      if (task.course?.type === 'coding') {
        const count = (log.video_ids || []).length;
        if (count) return { level: Math.min(4, Math.ceil(count / Math.max(1, stats.target) * 4)), label: count + (count === 1 ? ' question' : ' questions') };
        return { level: 0, label: 'No activity' };
      }
      const seconds = (log.seconds || 0) + (log.video_ids || []).reduce((sum, id) => sum + (durations.get(id) || 0), 0);
      const goal = stats.byVideos ? stats.target * stats.totalSeconds / Math.max(1, stats.items.length) : stats.target;
      if (seconds) return { level: Math.min(4, Math.ceil(seconds / Math.max(1, goal) * 4)), label: formatDuration(seconds) };
    }
    return { level: 0, label: 'No activity' };
  }
  return <ActivityCalendar name={task.title} today={today} describe={describe} start={task.due_date}
    binary={!stats} onDay={habit ? onDay : undefined}/>;
}

function CollectionHeading({ task, editMode, onEdit, onDelete, children }) {
  const course = task.kind === 'course';
  const Icon = course ? CirclePlay : Repeat2;
  const type = course ? 'course' : 'habit';
  const platform = task.course?.type === 'coding' ? task.course.platform : null;
  return <div className="collection-heading">
    <span className="tool-icon">{platform ? <img className="course-platform-logo" src={platform==='codechef'?codechefLogo:leetcodeLogo} alt=""/> : <Icon size={19}/>}</span>
    <div><h2>{task.title}</h2><p>{children}</p></div>
    {editMode && <div className="card-tools">
      <button className="icon-button" aria-label={'Edit ' + type + ': ' + task.title} title={'Edit ' + type}
        onClick={() => onEdit(task)}><Pencil size={16}/></button>
      <button className="icon-button card-delete" aria-label={'Delete ' + type + ': ' + task.title} title={'Delete ' + type}
        onClick={() => onDelete(task)}><Trash2 size={16}/></button>
    </div>}
  </div>;
}

export function HabitForm({task, projects, onSave, onClose, busy}) {
  const [f,setF]=useState(task || {title:'',kind:'habit',habit_mode:'build',project_id:projects[0]?.id||'',priority:'Medium',due_date:dateKey(),notes:'',completed:false,activity:{},reminder_time:'',reminder_lead:0});
  const change=e=>setF(v=>({...v,[e.target.name]:e.target.value}));
  return <Modal title={task?'Edit habit':'New habit'} className="habit-form-modal" onClose={onClose}
    subtitle={f.habit_mode === 'quit' ? 'Each day counts at midnight unless you mark a slip.' : 'Each day counts at midnight unless you mark it missed.'}>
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

export function HabitCard({ task, onMark, onDay, busy, ...actions }) {
  const today = dateKey();
  const status = habitStatus(task, today, today);
  const quit = task.habit_mode === 'quit';
  const upcoming = task.due_date && task.due_date > today;
  const progress = habitProgress(task, today);
  return <article className="tool-card collection-card">
    <div className="collection-info">
      <CollectionHeading task={task} {...actions}>{quit ? 'Quit habit' : 'Build habit'} · {task.due_date ? 'Counts at midnight' : 'Daily'}</CollectionHeading>
      <div className="summary-metrics">
        <div><strong>{progress.current}<Flame size={16} aria-hidden="true"/></strong><span>Day streak</span></div>
        <div><strong>{progress.lastSeven}<small>/ 7</small></strong><span>Last 7 days</span></div>
        <div><strong>{progress.total}</strong><span>Days done</span></div>
      </div>
    </div>
    <Heatmap task={task} onDay={day => onDay(task,day)}/>
    <div className="collection-actions">
      {upcoming ? <span>Starts {fullDateLabel(task.due_date)}</span> : <>
        <button className="icon-button" aria-label={'Log another date for ' + task.title} title="Log another date"
          onClick={() => onDay(task,today)}><History size={17}/></button>
        <span>Today</span>
        <button className={status === 'success' ? 'primary' : 'secondary'} aria-pressed={status === 'success'}
          disabled={busy} onClick={() => onMark(task, 'success')}><Check size={16}/>{quit ? 'Stayed clear' : 'Done'}</button>
        <button className="secondary miss-button" aria-pressed={status === 'slip'} disabled={busy}
          onClick={() => onMark(task, 'slip')}><CircleAlert size={15}/>{quit ? 'Slip' : 'Missed'}</button>
      </>}
    </div>
  </article>;
}

export function DayForm({task,day,onSave,onClose,busy}) {
  const today = dateKey();
  const quit = task.habit_mode === 'quit';
  const resultFor = date => logsOf(task)[date]?.status || (task.due_date ? 'clear' : 'success');
  const [selectedDay, setSelectedDay] = useState(day);
  const [status, setStatus] = useState(() => resultFor(day));
  const automatic = selectedDay === today ? 'Automatic at midnight' : quit ? 'Automatic (stayed clear)' : 'Automatic (done)';
  return <Modal title="Log habit activity" subtitle={task.title} onClose={onClose}>
    <form onSubmit={e=>{e.preventDefault();onSave(withLog(task,selectedDay,status==='clear'?null:{status}));}}>
      <label>Date<input type="date" value={selectedDay} min={task.due_date||undefined} max={today} required onChange={e=>{
        setSelectedDay(e.target.value);
        setStatus(resultFor(e.target.value));
      }}/></label>
      <label>Result<select value={status} onChange={e=>setStatus(e.target.value)}>
        <option value="clear">{task.due_date ? automatic : 'Clear entry'}</option>
        <option value="success">{quit ? 'Stayed clear' : 'Done'}</option>
        <option value="slip">{quit ? 'Slip' : 'Missed'}</option>
      </select></label>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>Save entry</button></div>
    </form>
  </Modal>;
}

export function CourseForm({projects,onSave,onClose,busy,user}) {
  const [source,setSource]=useState(''), [url,setUrl]=useState(''), [title,setTitle]=useState(''), [items,setItems]=useState(null);
  const [count,setCount]=useState(10), [hours,setHours]=useState(5);
  const [pace,setPace]=useState('days'), [target,setTarget]=useState(50), [start,setStart]=useState(dateKey());
  const [time,setTime]=useState(''), [project,setProject]=useState(projects[0]?.id||''), [error,setError]=useState(''), [loading,setLoading]=useState(false);
  const manual=source==='manual', coding=Object.hasOwn(CODING_PLATFORMS,source);
  const [codingMode,setCodingMode]=useState('end'), [end,setEnd]=useState(()=>codingFinishDate(dateKey(),10,1)), [daily,setDaily]=useState(2);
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
      if(coding) {
        const course=codingCoursePlan({platform:source,title,count,start,mode:codingMode,end,daily});
        onSave({title:course.title,kind:'course',course,project_id:project||null,priority:'Medium',due_date:start,completed:false,activity:{},notes:'',reminder_time:time||null,reminder_lead:0});
        return;
      }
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
      <label>Course source<select value={source} onChange={e=>changeSource(e.target.value)} disabled={loading} required>
        <option value="" disabled>Select a source</option><option value="youtube">YouTube</option><option value="manual">Other platforms</option>
        {Object.entries(CODING_PLATFORMS).map(([id,p])=><option key={id} value={id}>{p.name}</option>)}
      </select></label>
      {source==='youtube'&&<>
        <div className="course-url-field">
          <label htmlFor="course-youtube-url">URL</label>
          <div className="course-url-input">
            <input id="course-youtube-url" type="url" value={url} onChange={e=>{setUrl(e.target.value);setItems(null);setTitle('');setError('');}} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();if(!loading&&url.trim()) fetchCourse();}}} disabled={loading} required placeholder="https://youtube.com/playlist?list=…"/>
            <button type="button" className="course-import-icon" aria-label={loading?'Importing from YouTube':items?'Import from YouTube again':'Import from YouTube'} title={items?'Import again':'Import from YouTube'} disabled={loading||!url.trim()} onClick={fetchCourse}>
              <Import size={18}/>
            </button>
          </div>
        </div>
        {loading&&<LoadingSkeleton variant="rows" label="Importing course from YouTube"/>}
        {items&&<p className="muted">{items.length} videos · {formatDuration(items.reduce((n,i)=>n+i.seconds,0))}</p>}
      </>}
      {(manual||items||coding)&&<label>Course name<input value={title} onChange={e=>setTitle(e.target.value)} required maxLength={200}/></label>}
      {coding&&<label>Number of questions<input type="number" min="1" max="1000" step="1" value={count} onChange={e=>setCount(e.target.value)} required/></label>}
      {manual&&<>
        <div className="form-grid"><label>Video count<input type="number" min="1" max="1000" value={count} onChange={e=>setCount(e.target.value)} required/></label>
        <label>Total hours<input type="number" min=".01" max="100000" step="any" value={hours} onChange={e=>setHours(e.target.value)} required/></label></div>
        <label>URL <OptionalMark/><input type="url" value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://…"/></label>
      </>}
      </div>
      <div className="course-form-schedule">
      {coding ? <CodingScheduleFields {...{start,setStart,end,setEnd,daily,setDaily,mode:codingMode,setMode:setCodingMode}} count={count}/> : <>
      <fieldset className="course-pace"><legend>Plan by</legend>
        <div className="pace-options">{[['days','Finish in days'],['videos','Videos per day'],['hours','Hours per day']].map(([value,label])=>
          <label key={value}><input type="radio" name="course-pace" value={value} checked={pace===value}
            onChange={()=>{setPace(value);setTarget(value==='days'?50:value==='hours'?1:2);}}/><span>{label}</span></label>)}</div>
      </fieldset>
      <label>{pace==='days'?'Number of days':pace==='videos'?'Daily videos':'Daily hours'}<input type="number" min={pace==='hours'?'.01':'1'} max={pace==='days'?'3650':pace==='videos'?'1000':'24'} step={pace==='hours'?'any':'1'} value={target} onChange={e=>setTarget(e.target.value)} required/></label>
      <label>Start date<input type="date" value={start} onChange={e=>setStart(e.target.value)} required/></label>
      </>}
      <div className="form-grid"><label>Daily reminder <OptionalMark/><input type="time" value={time} onChange={e=>setTime(e.target.value)}/></label></div>
      <label>Project <OptionalMark/><select value={project} onChange={e=>setProject(e.target.value)}><option value="">No project</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      </div>
      {error&&<p className="form-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy||loading}>Create</button></div>
    </form>
  </Modal>;
}

export function CourseCard({ task, onOpen, ...actions }) {
  const s = courseStats(task);
  const coding=task.course?.type==='coding';
  const videos = s.byVideos ? s.target : Math.ceil(s.items.length / s.days);
  const pace = coding ? (task.course.pace==='questions'?s.target:Math.ceil(s.items.length/s.days))+' questions' : task.course?.pace === 'hours' ? formatDuration(s.target) : videos + (videos === 1 ? ' video' : ' videos');
  return <article className="tool-card collection-card course-card">
    <div className="collection-info">
      <CollectionHeading task={task} {...actions}>{coding ? CODING_PLATFORMS[task.course.platform]?.name+' · '+s.items.length+' questions · '+pace+'/day' :
        <>{s.items.length} {s.items.length === 1 ? 'video' : 'videos'} · {formatDuration(s.totalSeconds)} · {pace}/day</>}</CollectionHeading>
      <div className={"summary-metrics" + (coding?" coding-metrics":"")}>
        <div><strong>{s.percent}%</strong><span>Complete</span></div>
        <div><strong>{s.videos}</strong><span>{coding?'Questions solved':'Videos done'}</span></div>
        {!coding&&<div><strong>{formatDuration(s.seconds)}</strong><span>Watched</span></div>}
      </div>
      <div className="course-progress" role="progressbar" aria-label={task.title + ' progress'} aria-valuenow={s.percent}>
        <span style={{width:s.percent+'%'}}/>
      </div>
    </div>
    <Heatmap task={task}/>
    <div className="collection-actions">
      <span><CalendarDays size={15}/>{s.done ? 'Complete' : 'Finish ' + fullDateLabel(s.end)}</span>
      <button className="secondary" onClick={() => onOpen(task)}><Play size={15}/>View challenge</button>
    </div>
  </article>;
}

export function CourseDetail(props) {
  return props.task.course?.type==='coding' ? <CodingCourseDetail {...props}/> : <VideoCourseDetail {...props}/>;
}

function VideoCourseDetail({task,onUpdate,onEdit,onClose,onPlay,onToggle,busy}) {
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

export function PlanForm(props) {
  return props.task.course?.type==='coding' ? <CodingPlanForm {...props}/> : <VideoPlanForm {...props}/>;
}

function VideoPlanForm({task,onSave,onClose,busy}) {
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
