import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ArrowDownUp, CalendarDays, Check, CheckCircle2, ChevronDown, ChevronRight, ClipboardList, Clock3, LayoutGrid, LogIn, LogOut, Menu, MoreHorizontal, Plus, Search, Trash2, X, Pencil, ListTodo, PanelLeftClose, UserRound } from 'lucide-react';
import { supabase, colors, dateKey, dateLabel, readLocal, writeLocal, loadRemote, saveRemote, deleteRemote } from './data';
import { Modal } from './ui';
import { HabitForm, HabitCard, DayForm, CourseForm, CourseCard, CourseDetail, ActivityDetail, PlanForm } from './features';
import { kindOf, doneOn, scheduledOn, withLog, logsOf, courseStats, dueVideoAssignments, assignmentDone, assignmentKey, toggleAssignment } from './planning';
import { VideoAssignmentRow, VideoWatchModal } from './video-player';
import { useReminders, removePush } from './reminders';
import { ReminderPage } from './reminder-page';
import { Repeat2, Play, Bell, History } from 'lucide-react';
import './style.css';

const uid = () => crypto.randomUUID();
const navItems = [
  { id: 'all', label: 'All tasks', icon: LayoutGrid },
  { id: 'today', label: 'Today', icon: CalendarDays },
  { id: 'upcoming', label: 'Upcoming', icon: Clock3 },
  { id: 'completed', label: 'Completed', icon: CheckCircle2 },
  { id: 'habits', label: 'Habits', icon: Repeat2 },
  { id: 'courses', label: 'Course challenges', icon: Play },
  { id: 'reminders', label: 'Reminders', icon: Bell },
];
const blankTask = () => ({ kind: 'task', activity: {}, reminder_time: null, reminder_lead: 0, title: '', project_id: 'work', priority: 'Medium', due_date: dateKey(), notes: '', completed: false });

function Brand() {
  return <div className="brand"><span className="brand-mark"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 16.5l5.4 5.2L24 10.5" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 9h8" stroke="white" strokeOpacity=".65" strokeWidth="2.5" strokeLinecap="round"/></svg></span><span>Taskflow<span className="brand-period">.</span></span></div>;
}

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
  return <Modal title={task.id ? 'Edit task' : 'Add a task'} subtitle="Give your task a few details." onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (form.title.trim()) onSave({ ...form, title: form.title.trim(), project_id: form.project_id || null, due_date: form.due_date || null, reminder_time: form.reminder_time || null, reminder_lead: Number(form.reminder_lead)||0 }); }}>
      <label>Task name<input name="title" value={form.title} onChange={change} placeholder="What needs to get done?" maxLength={200} required autoFocus/></label>
      <div className="form-grid"><label>Project<select name="project_id" value={form.project_id || ''} onChange={change}><option value="">No project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Priority<select name="priority" value={form.priority} onChange={change}>{['Low','Medium','High'].map(p => <option key={p}>{p}</option>)}</select></label></div>
      <label>Due date<input type="date" name="due_date" value={form.due_date || ''} onChange={change}/></label>
      <div className="form-grid"><label>Reminder time <span className="optional">optional</span><input type="time" name="reminder_time" value={form.reminder_time||''} onChange={change}/></label>
      <label>Remind before<select name="reminder_lead" value={form.reminder_lead||0} onChange={change}><option value="0">At time</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hour</option></select></label></div>
      <label>Notes <span className="optional">optional</span><textarea name="notes" value={form.notes || ''} onChange={change} rows="3" placeholder="Add a note"/></label>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : task.id ? 'Save changes' : 'Add task'}</button></div>
    </form>
  </Modal>;
}

function ProjectForm({ onSave, onClose, busy }) {
  const [name, setName] = useState('');
  const [color, setColor] = useState('violet');
  return <Modal title="Add project" subtitle="Group related tasks together." onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) onSave({ id: uid(), name: name.trim(), color }); }}>
      <label>Project name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Home projects" maxLength={80} required autoFocus/></label>
      <fieldset><legend>Color</legend><div className="color-options">{colors.map(c => <button type="button" key={c} className={'color-option ' + c + (color === c ? ' selected' : '')} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}>{color === c && <Check size={16}/>}</button>)}</div></fieldset>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : 'Add project'}</button></div>
    </form>
  </Modal>;
}

function AuthForm({ onClose, notify }) {
  const [mode, setMode] = useState('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    try {
      const result = mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin + window.location.pathname } });
      if (result.error) throw result.error;
      if (mode === 'signup' && !result.data.session) notify('Check your email to confirm your account.');
      onClose();
    } catch (error) { notify(error.message || 'Could not sign in.'); } finally { setBusy(false); }
  }
  async function signInWithGithub() {
    setBusy(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'github',
      options: { redirectTo: window.location.origin + window.location.pathname },
    });
    if (error) { notify(error.message); setBusy(false); }
  }
  return <Modal title={supabase ? (mode === 'signin' ? 'Sign in' : 'Create account') : 'Connect Supabase'} subtitle={supabase ? 'Sync your tasks across devices.' : 'Your tasks are currently saved in this browser.'} onClose={onClose}>
    {supabase ? <form onSubmit={submit}>
      {import.meta.env.VITE_GITHUB_AUTH_ENABLED === 'true' && <><button type="button" className="secondary github-button" disabled={busy} onClick={signInWithGithub}>Continue with GitHub</button><div className="auth-divider">or use email</div></>}
      <label>Email<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com"/></label>
      <label>Password<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} placeholder="At least 6 characters"/></label>
      <div className="modal-actions"><button className="primary" disabled={busy}>{busy ? 'Please wait…' : mode === 'signin' ? 'Sign in' : 'Create account'}</button></div>
      <button type="button" className="text-button auth-switch" onClick={() => setMode(mode === 'signin' ? 'signup' : 'signin')}>{mode === 'signin' ? 'Create an account instead' : 'Already have an account? Sign in'}</button>
    </form> : <div className="setup-note"><p>Add your Supabase URL and publishable key to <code>.env.local</code>, then run the SQL in <code>supabase/schema.sql</code>.</p><p>See the README for deployment instructions.</p><div className="modal-actions"><button className="primary" onClick={onClose}>Got it</button></div></div>}
  </Modal>;
}

function App() {
  const [data, setData] = useState(readLocal);
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(!supabase);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState('all');
  const [tab, setTab] = useState('All tasks');
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState('Due date');
  const [modal, setModal] = useState(null);
  const [menu, setMenu] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);
  const searchRef = useRef(null);
  const activeUser = useRef(undefined);
  function notify(message) { setToast(message); clearTimeout(toastTimer.current); toastTimer.current = setTimeout(() => setToast(''), 4200); }
  const reminders = useReminders(data.tasks, user, notify);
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
    supabase.auth.getSession().then(({ data: sessionData, error }) => { if (!alive) return; if (error) notify(error.message); applySession(sessionData.session); });
    const { data: subscription } = supabase.auth.onAuthStateChange((_event, session) => { setTimeout(() => { if (alive) applySession(session); }, 0); });
    return () => { alive = false; subscription.subscription.unsubscribe(); };
  }, []);
  useEffect(() => { if (!user && ready) writeLocal(data); }, [data, user, ready]);
  useEffect(() => {
    const handler = e => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); searchRef.current?.focus(); }
      if (e.key === 'Escape') { setMenu(null); setDrawer(false); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, []);
  useEffect(() => {
    if (!menu) return;
    const close = () => setMenu(null);
    window.addEventListener('click', close); return () => window.removeEventListener('click', close);
  }, [menu]);
  const project = data.projects.find(p => 'project:' + p.id === view);
  const title = project?.name || navItems.find(n => n.id === view)?.label || 'All tasks';
  const visible = useMemo(() => {
    let tasks = data.tasks.filter(t => {
      if (view === 'today' && (kindOf(t)==='course'?!dueVideoAssignments(t).length:!scheduledOn(t))) return false;
      if (view === 'upcoming' && (!t.due_date || t.due_date <= dateKey() || t.completed)) return false;
      if (view === 'completed' && !(kindOf(t)==='course'?courseStats(t).done:kindOf(t)==='task'&&t.completed)) return false;
      if (view.startsWith('project:') && t.project_id !== view.slice(8)) return false;
      if (!(['today','all'].includes(view)&&kindOf(t)==='course'&&dueVideoAssignments(t).length)) {
        if (tab === 'Open' && doneOn(t)) return false;
        if (tab === 'Completed' && !doneOn(t)) return false;
      }
      const p = data.projects.find(p => p.id === t.project_id);
      const searchable=t.title+' '+(t.notes||'')+' '+(p?.name||'')+
        (['today','all'].includes(view)&&kindOf(t)==='course'?' '+dueVideoAssignments(t).map(v=>v.title).join(' '):'');
      return searchable.toLowerCase().includes(search.toLowerCase().trim());
    });
    const ranks = { High: 0, Medium: 1, Low: 2 };
    return tasks.sort((a,b) => {
      if (sort === 'Priority') return ranks[a.priority] - ranks[b.priority] || (a.due_date || '9999').localeCompare(b.due_date || '9999');
      if (sort === 'Name') return a.title.localeCompare(b.title);
      return (a.due_date || '9999').localeCompare(b.due_date || '9999') || (a.created_at || '').localeCompare(b.created_at || '');
    });
  }, [data, view, tab, search, sort]);
  const displayRows=visible.flatMap(task=>{
    const videos=['today','all'].includes(view)&&kindOf(task)==='course'?dueVideoAssignments(task):[];
    return videos.length?videos.filter(video=>tab==='All tasks'||(tab==='Completed')===assignmentDone(task,video)).map(video=>({task,video})):[{task}];
  });
  function navigate(id) { setView(id); setTab('All tasks'); setSearch(''); setDrawer(false); setMenu(null); }
  function newTask() {
    const projectId = project?.id || data.projects[0]?.id || '';
    setModal({ type: 'task', task: { ...blankTask(), project_id: projectId, due_date: view === 'upcoming' ? dateKey(1) : dateKey() } });
  }
  async function saveTask(form, keepOpen = false) {
    if (busy) return;
    setBusy(true);
    const item = { ...form, id: form.id || uid(), created_at: form.created_at || new Date().toISOString() };
    try {
      if (user) await saveRemote('tasks', item, user.id);
      setData(d => ({ ...d, tasks: d.tasks.some(t => t.id === item.id) ? d.tasks.map(t => t.id === item.id ? item : t) : [...d.tasks, item] }));
      if (!keepOpen) setModal(null); notify(form.id ? 'Activity saved.' : 'Task added.');
      return true;
    } catch (error) { notify(error.message || 'Could not save task.'); return false; } finally { setBusy(false); }
  }
  function openTask(task) {
    const kind=kindOf(task);
    setModal(kind==='course'?{type:'course',taskId:task.id}:kind==='habit'?{type:'habit',task}: {type:'task',task});
  }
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
      setModal(null); notify('Task deleted.');
    } catch (error) { notify(error.message || 'Could not delete task.'); } finally { setBusy(false); }
  }
  async function addProject(item) {
    if (busy) return;
    setBusy(true);
    try {
      if (user) await saveRemote('projects', item, user.id);
      setData(d => ({ ...d, projects: [...d.projects, item] })); setModal(null); notify('Project added.');
    } catch (error) { notify(error.message || 'Could not save project.'); } finally { setBusy(false); }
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
    if (error) notify(error.message); else { navigate('all'); notify('Signed out.'); }
  }
  const modalTask = modal?.taskId ? data.tasks.find(t=>t.id===modal.taskId) : null;
  const featureView=['habits','courses','reminders'].includes(view);
  const matchingKind = kind => data.tasks.filter(t=>kindOf(t)===kind && t.title.toLowerCase().includes(search.toLowerCase().trim()));
  const closeModal = React.useCallback(() => setModal(null), []);
  const displayDate = new Date().toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
  return <div className="app-shell">
    {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)}/>}
    <aside className={'sidebar' + (drawer ? ' sidebar-open' : '')}>
      <div className="sidebar-brand"><Brand/><button className="icon-button drawer-close" onClick={() => setDrawer(false)} aria-label="Close navigation"><PanelLeftClose size={20}/></button></div>
      <div className="sidebar-scroll">
        <div className="side-label">WORKSPACE</div>
        <nav aria-label="Workspace navigation" className="nav-list">{navItems.map(({ id, label, icon: Icon }) => <button key={id} className={'nav-item' + (view === id ? ' active' : '')} onClick={() => navigate(id)}><Icon size={19} strokeWidth={1.9}/><span>{label}</span>{id === 'today' && <span className="nav-count">{todayEntries(data.tasks).filter(e=>!entryDone(e)).length}</span>}</button>)}</nav>
        <div className="side-label projects-label"><span>PROJECTS</span><button className="side-add" aria-label="Add project" onClick={() => setModal({ type: 'project' })}><Plus size={17}/></button></div>
        <nav aria-label="Projects" className="nav-list">{data.projects.map(p => <button key={p.id} className={'nav-item project-nav' + (view === 'project:' + p.id ? ' active' : '')} onClick={() => navigate('project:' + p.id)}><span className={'project-dot ' + p.color}/><span>{p.name}</span></button>)}</nav>
      </div>
      <div className="sidebar-footer">
        <div className="account-avatar">{user ? (user.email?.[0] || 'U').toUpperCase() : <UserRound size={19}/>}</div>
        <div className="account-info"><strong>{user ? 'Your account' : 'Local workspace'}</strong><span>{user ? user.email : 'Saved on this device'}</span></div>
        <button className="icon-button account-action" aria-label={user ? 'Sign out' : 'Sign in'} title={user ? 'Sign out' : 'Sign in'} onClick={() => user ? signOut() : setModal({ type: 'auth' })}>{user ? <LogOut size={19}/> : <LogIn size={19}/>}</button>
      </div>
    </aside>
    <main className="main-area">
      <header className="topbar">
        <button className="icon-button mobile-menu" aria-label="Open navigation" onClick={() => setDrawer(true)}><Menu size={21}/></button>
        <div className="breadcrumb"><span>Workspace</span><ChevronRight size={15}/><strong>{title}</strong></div>
        <div className="topbar-right"><div className="search-box"><Search size={17}/><input ref={searchRef} value={search} onChange={e => setSearch(e.target.value)} placeholder="Search tasks" aria-label="Search tasks"/>{search ? <button aria-label="Clear search" onClick={() => setSearch('')}><X size={15}/></button> : <kbd>⌘ K</kbd>}</div><div className="header-date"><CalendarDays size={16}/><span>{displayDate}</span></div></div>
      </header>
      <div className="content">
        {loadError && <div className="load-error" role="alert">Could not load your Supabase workspace. Check the database setup. <button onClick={retryLoad}>Retry</button></div>}
        <div className="page-heading"><div><div className="heading-kicker"><span className="kicker-line"/> {featureView?'PERSONAL WORKSPACE':'TASK WORKSPACE'}</div><h1>{title}</h1><p>{view==='habits'?'Build or quit habits one day at a time.':view==='courses'?'Turn YouTube courses into daily challenges.':view==='reminders'?'Manage phone access and task alerts.':view === 'today' ? 'Focus on what’s due today.' : view === 'upcoming' ? 'See what’s coming up next.' : view === 'completed' ? 'Review the tasks you’ve finished.' : project ? 'Tasks organized in this project.' : 'Organize your work and keep track of what matters.'}</p></div>
        {view==='habits'?<button className="primary add-task" disabled={!ready} onClick={()=>setModal({type:'habit'})}><Plus size={19}/> Create habit</button>:view==='courses'?<button className="primary add-task" disabled={!ready} onClick={()=>setModal({type:'course-form'})}><Plus size={19}/> New challenge</button>:view!=='reminders'&&<button className="primary add-task" onClick={newTask} disabled={!ready}><Plus size={19}/> Add task</button>}</div>
        {view==='habits' && <div className="feature-stack">{matchingKind('habit').length?matchingKind('habit').map(task=><HabitCard key={task.id} task={task} busy={busy} onUpdate={t=>saveTask(t,true)} onEdit={t=>setModal({type:'habit',task:t})} onDay={(t,day)=>setModal({type:'day',taskId:t.id,day})}/>):<div className="feature-card empty"><Repeat2 size={28}/><strong>No habits yet</strong><span>Create a daily habit to start your calendar.</span></div>}</div>}
        {view==='courses' && <div className="feature-stack course-grid">{matchingKind('course').length?matchingKind('course').map(task=><CourseCard key={task.id} task={task} onOpen={openTask}/>):<div className="feature-card empty"><Play size={28}/><strong>No course challenges yet</strong><span>Add a YouTube link to create your first plan.</span></div>}</div>}
        {view==='reminders' && <ReminderPage reminders={reminders} user={user}/>}
        {!featureView && <>
        <ProgressCard tasks={data.tasks}/>
        <section className="task-panel">
          <div className="panel-heading"><div className="panel-title"><span className="panel-icon"><ListTodo size={20}/></span><h2>Task list</h2><span className="count-badge">{displayRows.length}</span></div>
            <div className="sort-control"><ArrowDownUp size={15}/><select value={sort} onChange={e => setSort(e.target.value)} aria-label="Sort tasks"><option>Due date</option><option>Priority</option><option>Name</option></select><ChevronDown size={14}/></div>
          </div>
          <div className="tabs" role="tablist" aria-label="Task status">{['All tasks','Open','Completed'].map(t => <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'selected' : ''} onClick={() => setTab(t)}>{t}</button>)}</div>
          <div className="task-list">
            {!ready ? <div className="empty">Loading your workspace…</div> : displayRows.length === 0 ? <div className="empty"><ClipboardList size={28}/><strong>No tasks found</strong><span>{search ? 'Try a different search.' : 'Add a task or change your filters.'}</span><button className="secondary" onClick={newTask}><Plus size={16}/> Add task</button></div> : displayRows.map(({task,video}) => {
              if(video)return <VideoAssignmentRow key={task.id+':'+assignmentKey(video)} task={task} video={video} onPlay={openVideo} onToggle={toggleVideoAssignment} busy={busy} showCourse/>;
              const p = data.projects.find(p => p.id === task.project_id);
              const complete=doneOn(task), kind=kindOf(task);
              return <div className={'task-row' + (complete ? ' is-complete' : '')} key={task.id}>
                <button className={'check-button' + (complete ? ' checked' : '')} onClick={() => toggleTask(task)} disabled={busy} aria-label={(complete ? 'Reopen ' : 'Complete ') + task.title}>{complete && <Check size={15} strokeWidth={3}/>}</button>
                <div className="task-details"><button className="task-name" onClick={() => openTask(task)}>{task.title}</button><div className="task-meta"><CalendarDays size={14}/><span className={task.due_date && task.due_date < dateKey() && !task.completed ? 'overdue' : ''}>{kind==='habit'?'Daily · '+(task.habit_mode==='quit'?'Quit':'Build'):kind==='course'?'Course challenge':dateLabel(task.due_date)}</span></div></div>
                {p && <span className={'project-tag ' + p.color}><span className={'tag-dot ' + p.color}/>{p.name}</span>}
                <span className={'priority priority-' + task.priority.toLowerCase()}><span/>{task.priority}</span>
                <div className="menu-wrap"><button className="icon-button more" aria-label={'Actions for ' + task.title} aria-expanded={menu === task.id} onClick={e => { e.stopPropagation(); setMenu(menu === task.id ? null : task.id); }}><MoreHorizontal size={19}/></button>
                {menu === task.id && <div className="action-menu" onClick={e => e.stopPropagation()}><button onClick={() => { openTask(task); setMenu(null); }}><Pencil size={15}/> {kind==='course'?'View plan':'Edit'}</button><button onClick={() => { setModal({type:'activity',taskId:task.id}); setMenu(null); }}><History size={15}/> Activity</button><button className="danger-text" onClick={() => { setModal({ type: 'delete', task }); setMenu(null); }}><Trash2 size={15}/> Delete</button></div>}</div>
              </div>;
            })}
          </div>
        </section>
        </>}
        <div className="content-footer"><span><span className="status-dot"/> {user ? 'Connected to Supabase' : 'Local workspace'}</span><span>Taskflow workspace</span></div>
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
    {modal?.type === 'project' && <ProjectForm onSave={addProject} onClose={closeModal} busy={busy}/>}
    {modal?.type === 'auth' && <AuthForm onClose={closeModal} notify={notify}/>}
    {modal?.type === 'delete' && <Modal title="Delete task?" subtitle="This will permanently remove the task." onClose={closeModal}><p className="delete-name">{modal.task.title}</p><div className="modal-actions"><button className="secondary" onClick={closeModal}>Cancel</button><button className="danger" disabled={busy} onClick={() => removeTask(modal.task)}>Delete task</button></div></Modal>}
    {toast && <div className="toast" role="status">{toast}<button aria-label="Dismiss notification" onClick={() => setToast('')}><X size={16}/></button></div>}
    { !user && supabase && ready && <button className="sync-prompt" onClick={() => setModal({ type: 'auth' })}><LogIn size={16}/> Sign in to sync</button> }
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
