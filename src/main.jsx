import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownUp, CalendarDays, Check, CheckCircle2, AlertCircle, Info, ChevronDown, ClipboardList, LayoutGrid, LogOut, Menu, Plus, Trash2, X, Pencil, ListTodo, PanelLeftClose } from 'lucide-react';
import { supabase, colors, dateKey, dateLabel, readLocal, writeLocal, loadRemote, saveRemote, deleteRemote, removeProjectRemote } from './data';
import { Modal, FormSection, OptionalMark } from './ui';
import { Brand, BrandLoader } from './brand';
import { AuthScreen } from './auth-screen';
import { HabitForm, HabitCard, DayForm, CourseForm, CourseCard, CourseDetail, ActivityDetail, PlanForm } from './features';
import { kindOf, doneOn, scheduledOn, matchesTaskPeriod, withLog, logsOf, courseStats, dueVideoAssignments, assignmentDone, assignmentKey, toggleAssignment } from './planning';
import { VideoAssignmentRow, VideoWatchModal } from './video-player';
import { useReminders, removePush } from './reminders';
import { ReminderPage } from './reminder-page';
import { Repeat2, Play, Bell, History, Code2 } from 'lucide-react';
import { useWorkspaceTools } from './use-workspace-tools';
import { useDsaPractice } from './use-dsa-practice';
import { useDsaSync } from './use-dsa-sync';
import { DsaPracticeView, GoalEditor } from './dsa-practice-view';
import { useSmartScheduling } from './use-smart-scheduling';
import { toolItems, FocusView, ScheduleView, AnalyticsView } from './workspace-tools-view';
import './style.css';
import './workspace-tools.css';
import './mobile.css';

const uid = () => crypto.randomUUID();
const navItems = [
  { id: 'all', label: 'All tasks', icon: LayoutGrid },
  { id: 'habits', label: 'Habits', icon: Repeat2 },
  { id: 'courses', label: 'Course', icon: Play },
  { id: 'dsa', label: 'Coding platform', icon: Code2 },
  { id: 'reminders', label: 'Reminders', icon: Bell },
];
const blankTask = () => ({ kind: 'task', activity: {}, reminder_time: null, reminder_lead: 0, title: '', project_id: 'work', priority: 'Medium', due_date: dateKey(), notes: '', completed: false });

function todayEntries(tasks) {
  return tasks.flatMap(task=>kindOf(task)==='course'
    ?dueVideoAssignments(task).map(video=>({task,video}))
    :scheduledOn(task)?[{task}]:[]);
}
function entryDone({task,video}) { return video?assignmentDone(task,video):doneOn(task); }
function ProgressCard({ tasks }) {
  const today = todayEntries(tasks);
  const done = today.filter(entryDone).length;
  const percent = today.length ? Math.round(done / today.length * 100) : 0;
  const circumference = 2 * Math.PI * 55;
  return <section className="progress-card" aria-label="Today's progress">
    <div className="progress-copy">
      <div className="eyebrow"><span className="eyebrow-dot"/> DAILY OVERVIEW</div>
      <h2>Today's progress</h2>
      <p>{today.length ? <><strong>{done} of {today.length}</strong> tasks completed today</> : 'No tasks scheduled for today yet'}</p>
      <div className="progress-track"><span style={{ width: percent + '%' }}/></div>
    </div>
    <div className="progress-art" aria-hidden="true">
      <svg className="orbit-art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice">
        <ellipse cx="177" cy="101" rx="145" ry="82" transform="rotate(-23 177 101)" />
        <ellipse cx="177" cy="101" rx="119" ry="69" transform="rotate(-23 177 101)" />
        <circle cx="57" cy="49" r="2.5" className="orbit-dot"/><circle cx="274" cy="148" r="3" className="orbit-dot"/>
        <path d="M278 32v12m-6-6h12M65 143v9m-4.5-4.5h9" className="orbit-star"/>
      </svg>
      <div className="ring-wrap"><svg viewBox="0 0 128 128" className="ring"><circle cx="64" cy="64" r="55" className="ring-base"/><circle cx="64" cy="64" r="55" className="ring-fill" strokeDasharray={circumference} strokeDashoffset={circumference * (1 - percent / 100)}/></svg><div className="ring-text"><strong>{percent}%</strong><span>complete</span></div></div>
    </div>
  </section>;
}

function TaskForm({ task, projects, onSave, onClose, busy }) {
  const [form, setForm] = useState(task);
  const change = e => setForm(v => ({ ...v, [e.target.name]: e.target.value }));
  return <Modal title={task.id ? 'Edit task' : 'New task'} subtitle="Organize your task and set its schedule." onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (form.title.trim()) onSave({ ...form, title: form.title.trim(), project_id: form.project_id || null, due_date: form.due_date || null, reminder_time: form.reminder_time || null, reminder_lead: Number(form.reminder_lead)||0 }); }}>
      <FormSection title="Task details">
      <label>Task name<input name="title" value={form.title} onChange={change} placeholder="e.g. Review project proposal" maxLength={200} required autoFocus/></label>
      <div className="form-grid"><label>Project <OptionalMark/><select name="project_id" value={form.project_id || ''} onChange={change}><option value="">No project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Priority<select name="priority" value={form.priority} onChange={change}>{['Low','Medium','High'].map(p => <option key={p}>{p}</option>)}</select></label></div>
      <label>Notes <OptionalMark/><textarea name="notes" value={form.notes || ''} onChange={change} rows="3" placeholder="Add context or next steps"/></label>
      </FormSection>
      <FormSection title="Schedule" description="Set a due date and reminder time.">
      <label>Due date <OptionalMark/><input type="date" name="due_date" value={form.due_date || ''} onChange={change}/></label>
      <div className="form-grid"><label>Reminder time <OptionalMark/><input type="time" name="reminder_time" value={form.reminder_time||''} onChange={change}/></label>
      <label>Remind before<select name="reminder_lead" value={form.reminder_lead||0} onChange={change}><option value="0">At time</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hour</option></select></label></div>
      </FormSection>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : task.id ? 'Save' : 'Add task'}</button></div>
    </form>
  </Modal>;
}

function ProjectForm({ project, onSave, onDelete, onClose, busy }) {
  const [name, setName] = useState(project?.name || '');
  const [color, setColor] = useState(project?.color || 'violet');
  return <Modal title={project?'Edit project':'Add project'} subtitle="Group related tasks together." onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) onSave({ ...(project || {id:uid()}), name: name.trim(), color }); }}>
      <FormSection title="Project details">
      <label>Project name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Home projects" maxLength={80} required autoFocus/></label>
      <fieldset><legend>Color</legend><div className="color-options">{colors.map(c => <button type="button" key={c} className={'color-option ' + c + (color === c ? ' selected' : '')} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}>{color === c && <Check size={16}/>}</button>)}</div></fieldset>
      </FormSection>
      <div className="modal-actions">{project&&<button type="button" className="project-delete-action" disabled={busy} onClick={()=>onDelete(project)}><Trash2 size={16}/> Delete project</button>}<button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : project?'Save':'Add project'}</button></div>
    </form>
  </Modal>;
}

function App() {
  const [data, setData] = useState(readLocal);
  const [user, setUser] = useState(null);
  const [authResolved, setAuthResolved] = useState(!supabase);
  const [ready, setReady] = useState(!supabase);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState('all');
  const [tab, setTab] = useState('Today');
  const [sort, setSort] = useState('Due date');
  const [modal, setModal] = useState(null);
  const [editMode, setEditMode] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimer = useRef(null);
  const activeUser = useRef(undefined);
  function notify(message, tone='info') {
    const notice=typeof message==='string'?{title:message,tone}:message;
    if (!notice?.title) return;
    setToast(notice); clearTimeout(toastTimer.current);
    toastTimer.current=setTimeout(()=>setToast(null),notice.tone==='error'?7000:5000);
  }
  const reminders = useReminders(data.tasks, user, notify);
  const tools = useWorkspaceTools(user, notify);
  const dsa = useDsaPractice(user);
  const dsaSync = useDsaSync(dsa, user);
  const scheduling = useSmartScheduling({ tasks: data.tasks, user, ready: ready && tools.loaded, enabled: tools.autoReschedule, setData, notify });
  useEffect(() => {
    if (!ready) return;
    const id = new URLSearchParams(window.location.search).get('task');
    const task = data.tasks.find(t => t.id === id);
    if (task) {
      setModal({type: kindOf(task)==='course'?'course':kindOf(task)==='habit'?'habit':'activity', taskId:task.id});
      const url = new URL(window.location.href); url.searchParams.delete('task'); window.history.replaceState({},'',url);
    }
  }, [ready, data.tasks]);
  useEffect(() => {
    if (!supabase) return;
    let alive = true;
    let generation = 0;
    async function applySession(session) {
      setAuthResolved(true);
      const next = session?.user || null;
      if (activeUser.current === (next?.id || null)) return;
      const current = ++generation;
      activeUser.current = next?.id || null;
      setUser(next); setReady(false); setLoadError(false);
      if (!next) { setData(readLocal()); setReady(true); return; }
      try {
        const remote = await loadRemote(next.id);
        if (alive && current === generation) { setData(remote); setReady(true); }
      } catch (error) {
        if (alive && current === generation) { setData({ tasks: [], projects: [] }); setLoadError(true); }
      }
    }
    supabase.auth.getSession().then(({ data: sessionData, error }) => { if (!alive) return; if (error) notify(error.message); applySession(sessionData.session); }).catch(() => { if (alive) applySession(null); });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => { setTimeout(() => { if (alive) applySession(session); }, 0); });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, []);
  useEffect(() => { if (!user && ready) writeLocal(data); }, [data, user, ready]);
  useEffect(() => {
    const handler = e => {
      if (e.key === 'Escape') { setDrawer(false); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, []);
  const project = data.projects.find(p => 'project:' + p.id === view);
  const title = project?.name || (navItems.find(n => n.id === view) || toolItems.find(n => n.id === view))?.label || 'All tasks';
  const visible = useMemo(() => {
    let tasks = data.tasks.filter(t => {
      if (view === 'all' && !matchesTaskPeriod(t,tab)) return false;
      if (view.startsWith('project:') && t.project_id !== view.slice(8)) return false;
      if (view.startsWith('project:')) {
        const complete=kindOf(t)==='course'?courseStats(t).done:doneOn(t);
        if (tab === 'Open' && complete) return false;
        if (tab === 'Completed' && !complete) return false;
      }
      return true;
    });
    const ranks = { High: 0, Medium: 1, Low: 2 };
    return tasks.sort((a,b) => {
      if (sort === 'Priority') return ranks[a.priority] - ranks[b.priority] || (a.due_date || '9999').localeCompare(b.due_date || '9999');
      if (sort === 'Name') return a.title.localeCompare(b.title);
      return (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.created_at || '').localeCompare(b.created_at || '');
    });
  }, [data, view, tab, sort]);
  const displayRows=visible.flatMap(task=>{
    const videos=!editMode&&view==='all'&&['Today','All tasks'].includes(tab)&&kindOf(task)==='course'?dueVideoAssignments(task):[];
    return videos.length?videos.map(video=>({task,video})):[{task}];
  });
  function navigate(id) { setView(id); setTab(id==='all'?'Today':'All tasks'); setDrawer(false); setEditMode(false); }
  function newTask() {
    const projectId = project?.id || data.projects[0]?.id || '';
    setModal({ type: 'task', task: { ...blankTask(), project_id: projectId, due_date: view === 'all' && tab === 'Upcoming' ? dateKey(1) : dateKey() } });
  }
  async function saveTask(form, keepOpen = false) {
    if (busy) return;
    setBusy(true);
    const item = { ...form, id: form.id || uid(), created_at: form.created_at || new Date().toISOString() };
    try {
      if (user) await saveRemote('tasks', item, user.id);
      setData(d => ({ ...d, tasks: d.tasks.some(t => t.id === item.id) ? d.tasks.map(t => t.id === item.id ? item : t) : [...d.tasks, item] }));
      if (!keepOpen) setModal(null);
      const name=kindOf(item)==='habit'?'Habit':kindOf(item)==='course'?'Course':'Task';
      notify({tone:'success',title:form.id?(keepOpen?'Activity saved':name+' updated'):name+' created'});
      return true;
    } catch (error) { notify(error.message || 'Unable to save changes. Please try again.','error'); return false; } finally { setBusy(false); }
  }
  function openTask(task) {
    const kind=kindOf(task);
    setModal(kind==='course'?{type:'course',taskId:task.id}:kind==='habit'?{type:'habit',task}: {type:'task',task});
  }
  function editItem(task) {
    if(kindOf(task)==='course')setModal({type:'plan-edit',taskId:task.id});
    else openTask(task);
  }
  function deleteItem(task) { setModal({type:'delete',task}); }
  function openVideo(task,video,returnToCourse=false) {
    setModal({type:'video',taskId:task.id,video,returnToCourse});
  }
  function toggleVideoAssignment(task,video) {
    return saveTask(toggleAssignment(task,video),true);
  }
  async function toggleTask(task) {
    if (busy) return;
    const kind=kindOf(task);
    if (kind==='course') {openTask(task);return;}
    if (kind==='habit') {
      if (!scheduledOn(task)) return;
      await saveTask(withLog(task,dateKey(),logsOf(task)[dateKey()]?.status==='success'?null:{status:'success'}),true);
      return;
    }
    const complete=!task.completed;
    const item=withLog({...task,completed:complete},dateKey(),complete?{status:'success'}:null);
    await saveTask(item,true);
  }
  async function removeTask(task) {
    if (busy) return;
    setBusy(true);
    try {
      if (user) await deleteRemote(task.id, user.id);
      setData(d => ({ ...d, tasks: d.tasks.filter(t => t.id !== task.id) }));
      setModal(null); notify({tone:'success',title:(kindOf(task)==='habit'?'Habit':kindOf(task)==='course'?'Course':'Task')+' deleted'});
    } catch (error) { notify(error.message || 'Unable to delete the task. Please try again.','error'); } finally { setBusy(false); }
  }
  async function addProject(item) {
    if (busy) return;
    const exists = data.projects.some(p => p.id === item.id);
    setBusy(true);
    try {
      if (user) await saveRemote('projects', item, user.id);
      setData(d => ({ ...d, projects: exists ? d.projects.map(p=>p.id===item.id?item:p) : [...d.projects, item] })); setModal(null); notify({tone:'success',title:exists?'Project updated':'Project created'});
    } catch (error) { notify(error.message || 'Unable to create the project. Please try again.','error'); } finally { setBusy(false); }
  }
  async function removeProject(projectToRemove) {
    if (busy) return;
    setBusy(true);
    try {
      if (user) await removeProjectRemote(projectToRemove.id);
      setData(d => ({
        ...d,
        projects: d.projects.filter(p => p.id !== projectToRemove.id),
        tasks: d.tasks.map(t => t.project_id === projectToRemove.id ? { ...t, project_id: null } : t),
      }));
      if (view === 'project:' + projectToRemove.id) navigate('all');
      setModal(null); notify({tone:'success',title:'Project removed',description:'Its tasks and activity remain in your workspace.'});
    } catch (error) { notify(error.message || 'Unable to remove the project. Please try again.','error'); } finally { setBusy(false); }
  }
  async function retryLoad() {
    if (!user) return;
    setLoadError(false);
    try { setData(await loadRemote(user.id)); setReady(true); }
    catch { setLoadError(true); }
  }
  async function signOut() {
    try { await removePush(user); } catch { /* Sign out even if push cleanup fails. */ }
    const { error } = await supabase.auth.signOut();
    if (error) notify(error.message,'error'); else { navigate('all'); notify({tone:'success',title:'Signed out'}); }
  }
  const modalTask = modal?.taskId ? data.tasks.find(t=>t.id===modal.taskId) : null;
  const toolView = toolItems.some(item => item.id === view);
  const wideToolsView = ['reminders', 'focus', 'schedule', 'analytics'].includes(view);
  const featureView=['habits','courses','reminders','dsa'].includes(view) || toolView;
  const matchingKind = kind => data.tasks.filter(t=>kindOf(t)===kind);
  const closeModal = React.useCallback(() => setModal(null), []);
  const today = new Date();
  const displayWeekday = today.toLocaleDateString('en-US', { weekday: 'long' });
  const displayDate = today.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  if (!authResolved || (user && !ready && !loadError)) return <BrandLoader/>;
  if (!user) return <AuthScreen supabase={supabase}/>;
  return <div className="app-shell">
    {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)}/>}
    <aside id="workspace-navigation" className={'sidebar' + (drawer ? ' sidebar-open' : '')}>
      <div className="sidebar-brand"><Brand/><button className="icon-button drawer-close" onClick={() => setDrawer(false)} aria-label="Close navigation"><PanelLeftClose size={20}/></button></div>
      <div className="sidebar-scroll">
        <div className="side-label">WORKSPACE</div>
        <nav aria-label="Workspace navigation" className="nav-list">{[...navItems, ...toolItems].map(({ id, label, icon: Icon }) => <button key={id} aria-current={view === id ? 'page' : undefined} className={'nav-item' + (view === id ? ' active' : '')} onClick={() => navigate(id)}><Icon size={19} strokeWidth={1.9}/><span>{label}</span></button>)}</nav>
        <div className="side-label projects-label"><span>PROJECTS</span><button className="side-add" aria-label="Add project" onClick={() => setModal({ type: 'project' })}><Plus size={17}/></button></div>
        <nav aria-label="Projects" className="nav-list">{data.projects.map(p => <div key={p.id} className="project-nav-row"><button className={'nav-item project-nav' + (view === 'project:' + p.id ? ' active' : '')} onClick={() => navigate('project:' + p.id)}><span className={'project-dot ' + p.color}/><span>{p.name}</span></button><button className="project-edit icon-button" aria-label={'Edit project ' + p.name} title={'Edit ' + p.name} onClick={() => setModal({ type: 'project', project: p })}><Pencil size={16}/></button></div>)}</nav>
      </div>
      <div className="sidebar-footer">
        <div className="account-avatar">{(user.email?.[0] || 'U').toUpperCase()}</div>
        <div className="account-info"><strong>Your account</strong><span>{user.email}</span></div>
        <button className="icon-button account-action" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={19}/></button>
      </div>
    </aside>
    <main className="main-area">
      <header className={'topbar workspace-topbar' + (view === 'dsa' ? ' dsa-topbar' : '') + (wideToolsView ? ' workspace-tools-topbar' : '')}>
        <button className="icon-button mobile-menu" aria-label="Open navigation" aria-expanded={drawer} aria-controls="workspace-navigation" onClick={() => setDrawer(true)}><Menu size={21}/></button>
        <div className={'workspace-header-title' + (view==='all'?' all-tasks-title':'')}><h1>{title}</h1></div>
        <time className="header-date" dateTime={dateKey()}><span className="header-weekday">{displayWeekday}</span><span className="header-month-day">{displayDate}</span></time>
        {view==='dsa' && <button className="secondary header-action header-icon" aria-label="Edit daily activity goal" title="Edit daily activity goal" disabled={dsa.status==='loading'} onClick={()=>setModal({type:'dsa-goal'})}><Pencil size={19}/></button>}
        {view!=='reminders'&&view!=='dsa'&&!toolView&&<button className="secondary header-action header-icon edit-mode-button" aria-label={editMode?'Done editing':'Edit'} title={editMode?'Done editing':'Edit'} aria-pressed={editMode} disabled={!ready} onClick={()=>setEditMode(v=>!v)}>{editMode?<Check size={19}/>:<Pencil size={19}/>}</button>}
        {view==='courses'?<button className="primary add-task header-action header-icon" aria-label="New course" title="New course" disabled={!ready} onClick={()=>setModal({type:'course-form'})}><Plus size={21}/></button>:view==='habits'?<button className="primary add-task header-action header-icon" aria-label="New habit" title="New habit" disabled={!ready} onClick={()=>setModal({type:'habit'})}><Plus size={21}/></button>:view!=='reminders'&&view!=='dsa'&&!toolView&&<button className="primary add-task header-action header-icon" aria-label="New task" title="New task" onClick={newTask} disabled={!ready}><Plus size={21}/></button>}
      </header>
      <div className={'content workspace-content' + (view === 'dsa' ? ' dsa-content' : '') + (wideToolsView ? ' wide-tools-content' : '')}>
        {loadError && <div className="load-error" role="alert">Could not load your Supabase workspace. Check the database setup. <button onClick={retryLoad}>Retry</button></div>}
        {view==='habits' && <div className="feature-stack feature-grid">{matchingKind('habit').length?matchingKind('habit').map(task=><HabitCard key={task.id} task={task} busy={busy} editMode={editMode} onUpdate={t=>saveTask(t,true)} onEdit={editItem} onDelete={deleteItem} onDay={(t,day)=>setModal({type:'day',taskId:t.id,day})}/>):<div className="feature-card empty"><Repeat2 size={28}/><strong>No habits yet</strong><span>Create a daily habit to start your calendar.</span></div>}</div>}
        {view==='courses' && <div className="feature-stack feature-grid course-grid">{matchingKind('course').length?matchingKind('course').map(task=><CourseCard key={task.id} task={task} editMode={editMode} onOpen={openTask} onEdit={editItem} onDelete={deleteItem}/>):<div className="feature-card empty"><Play size={28}/><strong>No courses yet</strong><span>Add a YouTube link to create your first plan.</span></div>}</div>}
        {view==='reminders' && <ReminderPage reminders={reminders} user={user}/>}
        {view==='dsa' && (dsa.status === 'loading' ? <p role="status">Loading practice data…</p> : <DsaPracticeView key={user.id} practice={dsa} dsaSync={dsaSync}/>)}
        {view==='focus' && <FocusView tools={tools} tasks={data.tasks}/>}
        {view==='schedule' && <ScheduleView tools={tools} tasks={data.tasks} onMove={scheduling.move} moving={scheduling.moving} lastMove={scheduling.lastMove}/>}
        {view==='analytics' && <AnalyticsView tasks={data.tasks} tools={tools} practice={dsa} dsaSync={dsaSync}/>}
        {!featureView && <>
        <ProgressCard tasks={data.tasks}/>
        <section className="task-panel">
          <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><ListTodo size={20}/></span><h2>Task list</h2><span className="count-badge">{displayRows.length}</span></div>
            <div className="sort-control"><ArrowDownUp size={15}/><select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort tasks"><option>Due date</option><option>Priority</option><option>Name</option></select><ChevronDown size={14}/></div>
          </div>
          <div className="tabs" role="tablist" aria-label={view==='all'?'Task period':'Task status'}>{(view==='all'?['Today','Upcoming','Completed','All tasks']:['All tasks','Open','Completed']).map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="task-list">
            {!ready ? <div className="empty">Loading your workspace…</div> : displayRows.length === 0 ? <div className="empty"><ClipboardList size={28}/><strong>No tasks found</strong><span>Add a task or change your filters.</span><button className="secondary" onClick={newTask}><Plus size={16}/> Add task</button></div> : displayRows.map(({task,video}) => {
              if(video)return <VideoAssignmentRow key={task.id+':'+assignmentKey(video)} task={task} video={video} onPlay={openVideo} onToggle={toggleVideoAssignment} busy={busy} showCourse/>;
              const p = data.projects.find(p => p.id === task.project_id);
              const complete=doneOn(task), kind=kindOf(task);
              return <div className={'task-row' + (complete ? ' is-complete' : '')} key={task.id}>
                <button className={'check-button' + (complete ? ' checked' : '')} onClick={() => toggleTask(task)} disabled={busy} aria-label={(complete ? 'Reopen ' : 'Complete ') + task.title}>{complete && <Check size={15} strokeWidth={3}/>}</button>
                <div className="task-details">{editMode?<button className="task-name" onClick={()=>editItem(task)}>{task.title}</button>:<span className="task-name">{task.title}</span>}<div className="task-meta"><CalendarDays size={14}/><span className={task.due_date && task.due_date < dateKey() && !task.completed ? 'overdue' : ''}>{kind==='habit'?'Daily · '+(task.habit_mode==='quit'?'Quit':'Build'):kind==='course'?'Course challenge':dateLabel(task.due_date)}</span></div></div>
                {p && <span className={'project-tag ' + p.color}><span className={'tag-dot ' + p.color}/>{p.name}</span>}
                <span className={'priority priority-' + task.priority.toLowerCase()}><span/>{task.priority}</span>
                {editMode&&<div className="card-tools">
                  <button className="icon-button" aria-label={'Edit '+task.title} title="Edit" onClick={()=>editItem(task)}><Pencil size={16}/></button>
                  <button className="icon-button" aria-label={'Activity for '+task.title} title="Activity" onClick={()=>setModal({type:'activity',taskId:task.id})}><History size={16}/></button>
                  <button className="icon-button card-delete" aria-label={'Delete '+task.title} title="Delete" onClick={()=>deleteItem(task)}><Trash2 size={16}/></button>
                </div>}
              </div>;
            })}
          </div>
        </section>
        </>}
      </div>
    </main>
    {modal?.type === 'task' && <TaskForm key={modal.task.id || 'new'} task={modal.task} projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='habit' && <HabitForm task={modal.task} projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='course-form' && <CourseForm projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy} user={user}/>}
    {modal?.type==='course' && modalTask && <CourseDetail key={modalTask.id} task={modalTask} onUpdate={t=>saveTask(t,true)} onEdit={t=>setModal({type:'plan-edit',taskId:t.id})} onClose={closeModal} onPlay={(t,v)=>openVideo(t,v,true)} onToggle={toggleVideoAssignment} busy={busy}/>}
    {modal?.type==='video' && modalTask && <VideoWatchModal task={modalTask} video={modal.video} onToggle={toggleVideoAssignment} busy={busy}
      onClose={()=>modal.returnToCourse?setModal({type:'course',taskId:modalTask.id}):closeModal()}/>}
    {modal?.type==='plan-edit' && modalTask && <PlanForm task={modalTask} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='day' && modalTask && <DayForm key={modal.day} task={modalTask} day={modal.day} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='activity' && modalTask && <ActivityDetail task={modalTask} onClose={closeModal}/>}
    {modal?.type==='dsa-goal' && <GoalEditor goal={dsa.state.goal} onClose={closeModal} onSave={goal=>{dsa.update(s=>({...s,goal})); closeModal();}}/>}
    {modal?.type === 'project' && <ProjectForm key={modal.project?.id||'new'} project={modal.project} onSave={addProject} onDelete={p=>setModal({type:'remove-project',project:p})} onClose={closeModal} busy={busy}/>}
    {modal?.type === 'remove-project' && <Modal title="Remove project?" subtitle="This removes the project from your workspace. Its tasks and activity will remain available without a project." onClose={closeModal}><p className="delete-name">{modal.project.name}</p><div className="modal-actions"><button className="secondary" onClick={closeModal}>Cancel</button><button className="danger" disabled={busy} onClick={() => removeProject(modal.project)}>Remove project</button></div></Modal>}
    {modal?.type === 'delete' && <Modal title={'Delete '+kindOf(modal.task)+'?'} className="delete-confirm-modal" onClose={closeModal}><p className="delete-name">{modal.task.title}</p><p className="delete-warning">This permanently deletes it and its recorded activity.</p><div className="modal-actions"><button className="secondary" onClick={closeModal}>Cancel</button><button className="danger" disabled={busy} onClick={() => removeTask(modal.task)}>Delete</button></div></Modal>}
    {toast && <div className={'toast toast-'+toast.tone} role={toast.tone==='error'?'alert':'status'}>
      <span className="toast-icon">{toast.tone==='success'?<CheckCircle2 size={20}/>:toast.tone==='error'?<AlertCircle size={20}/>:<Info size={20}/>}</span>
      <div className="toast-copy"><strong>{toast.title}</strong>{toast.description&&<span>{toast.description}</span>}</div>
      <button aria-label="Dismiss notification" onClick={()=>setToast(null)}><X size={16}/></button>
    </div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
