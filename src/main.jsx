import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  AlertCircle, Bell, CalendarDays, Check, CheckCircle2, CirclePlay, Code2, HeartPulse, Info, ListChecks, LogOut,
  Menu, PanelLeftClose, Pencil, Plus, RefreshCw, Repeat2, Target, Trash2, X,
} from 'lucide-react';
import { supabase, colors, dateKey, loadRemote, saveRemote, deleteRemote, removeProjectRemote } from './data';
import { Modal, OptionalMark } from './ui';
import { Brand, BrandLoader } from './brand';
import { LoadingSkeleton, skeletonForView } from './loading-skeleton';
import { AuthScreen } from './auth-screen';
import { Profile } from './profile';
import { MfaChallenge, MfaUnavailable, useMfaGate } from './mfa';
import { canRefresh, refreshDelay, retryDelay } from './sync-timing';
import { accountSession, authCallbackError, profileDetails } from './account';
import { HabitForm, HabitCard, DayForm, CourseForm, CourseCard, CourseDetail, ActivityDetail, PlanForm } from './features';
import { kindOf, scheduledOn, withLog, toggleHabit, toggleAssignment } from './planning';
import { taskListModel } from './task-list';
import { RecurrenceForm } from './recurrence-form';
import { isRecurring, occurrenceDone, nextOccurrence } from './task-recurrence';
import { TaskPanel, QuickAdd } from './task-panel';
import { TaskCalendarView } from './task-calendar-view';
import { VideoWatchModal } from './video-player';
import { useReminders, removePush } from './reminders';
import { ReminderPage } from './reminder-page';
import { useWorkspaceTools } from './use-workspace-tools';
import { useDsaPractice } from './use-dsa-practice';
import { useDsaSync } from './use-dsa-sync';
import { DsaPracticeView } from './dsa-practice-view';
import { HealthView } from './health-view';
import { useSmartScheduling } from './use-smart-scheduling';
import { toolItems, FocusView, ScheduleView, AnalyticsView } from './workspace-tools-view';
import './style.css';
import './workspace-tools.css';
import './collections.css';
import './dsa-practice.css';
import './mobile.css';
import './task-panel.css';
import './account.css';
import './loading-skeleton.css';
import './motion.css';
import './workspace-design.css';

const uid = () => crypto.randomUUID();
const navItems = [
  { id: 'all', label: 'All tasks', icon: ListChecks },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
  { id: 'habits', label: 'Habits', icon: Repeat2 },
  { id: 'courses', label: 'Courses', icon: CirclePlay },
  { id: 'dsa', label: 'Coding platform', icon: Code2 },
  { id: 'health', label: 'Health', icon: HeartPulse },
];
const toolsNav = [{ id: 'reminders', label: 'Reminders', icon: Bell }, ...toolItems];
const navigation = [...navItems, ...toolsNav];
const blankTask = () => ({ kind: 'task', activity: {}, reminder_time: null, reminder_lead: 0, title: '', project_id: 'work', priority: 'Medium', due_date: dateKey(), notes: '', completed: false });

const dailyNav = ['all','calendar','focus','reminders','schedule'].map(id=>navigation.find(item=>item.id===id));
const progressNav = navigation.filter(item=>!dailyNav.includes(item));
const shortcuts = ['all','calendar','habits','focus'].map(id=>navigation.find(item=>item.id===id));

function NavGroup({ label, items, view, navigate, remaining }) {
  return <>
    <div className="side-label">{label}</div>
    <nav className="nav-list" aria-label={label}>
      {items.map(({id, label, icon: Icon}) =>
        <button key={id} aria-current={view === id ? 'page' : undefined}
          className={'nav-item' + (view === id ? ' active' : '')} onClick={() => navigate(id)}>
          <Icon size={17}/><span>{label}</span>
          {id === 'all' && remaining != null && <span className="nav-count" aria-label={remaining + ' remaining today'}>{remaining}</span>}
        </button>)}
    </nav>
  </>;
}

function TaskForm({ task, projects, onSave, onClose, busy }) {
  const [form, setForm] = useState(task);
  const change = e => setForm(v => ({ ...v, [e.target.name]: e.target.value }));
  return <Modal title={task.id ? 'Edit task' : 'New task'} className="task-form-modal" onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (form.title.trim()) onSave({ ...form, title: form.title.trim(), ...(form.recurrence ? {completed:false} : {}), project_id: form.project_id || null, due_date: form.due_date || null, reminder_time: form.reminder_time || null, reminder_lead: Number(form.reminder_lead)||0 }); }}>
      <label>Task name<input name="title" value={form.title} onChange={change} placeholder="e.g. Review project proposal" maxLength={200} required/></label>
      <div className="form-grid"><label>Project <OptionalMark/><select name="project_id" value={form.project_id || ''} onChange={change}><option value="">No project</option>{projects.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label>Priority<select name="priority" value={form.priority} onChange={change}>{['Low','Medium','High'].map(p => <option key={p}>{p}</option>)}</select></label></div>
      <label>Notes <OptionalMark/><textarea name="notes" value={form.notes || ''} onChange={change} rows="3" placeholder="Add context or next steps"/></label>
      <label>{form.recurrence ? 'Start date' : 'Due date'} {!form.recurrence && <OptionalMark/>}<input type="date" name="due_date" required={!!form.recurrence} value={form.due_date || ''} onChange={change}/></label>
      <RecurrenceForm rule={form.recurrence} start={form.due_date} onChange={recurrence=>setForm(v=>({...v,recurrence, due_date:recurrence ? v.due_date || dateKey() : v.due_date}))}/>
      <div className="form-grid"><label>Reminder time <OptionalMark/><input type="time" name="reminder_time" value={form.reminder_time||''} onChange={change}/></label>
      <label>Remind before<select name="reminder_lead" value={form.reminder_lead||0} onChange={change}><option value="0">At time</option><option value="5">5 min</option><option value="15">15 min</option><option value="30">30 min</option><option value="60">1 hour</option></select></label></div>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : task.id ? 'Save' : 'Add task'}</button></div>
    </form>
  </Modal>;
}

function ProjectForm({ project, onSave, onDelete, onClose, busy }) {
  const [name, setName] = useState(project?.name || '');
  const [color, setColor] = useState(project?.color || 'violet');
  return <Modal title={project?'Edit project':'Add project'} onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); if (name.trim()) onSave({ ...(project || {id:uid()}), name: name.trim(), color }); }}>
      <label>Project name<input value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Home projects" maxLength={80} required autoFocus/></label>
      <fieldset><legend>Color</legend><div className="color-options">{colors.map(c => <button type="button" key={c} className={'color-option ' + c + (color === c ? ' selected' : '')} onClick={() => setColor(c)} aria-label={c} aria-pressed={color === c}>{color === c && <Check size={16}/>}</button>)}</div></fieldset>
      <div className="modal-actions">{project&&<button type="button" className="project-delete-action" disabled={busy} onClick={()=>onDelete(project)}><Trash2 size={16}/> Delete project</button>}<button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary" disabled={busy}>{busy ? 'Saving…' : project?'Save':'Add project'}</button></div>
    </form>
  </Modal>;
}

function useLocalDay() {
  const [day, setDay] = useState(() => dateKey());
  useEffect(() => {
    let timer;
    function refresh() {
      window.clearTimeout(timer);
      const now = new Date();
      const midnight = new Date(now);
      midnight.setHours(24, 0, 0, 0);
      setDay(dateKey());
      timer = window.setTimeout(refresh, midnight - now);
    }
    refresh();
    // A suspended tab may skip its midnight timer or resume in a new time zone.
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  return day;
}

const session = accountSession(supabase?.auth);
if (import.meta.hot) import.meta.hot.dispose(session.dispose);

function App() {
  const { loading, user, recovering, assurance } = React.useSyncExternalStore(session.subscribe, session.getSnapshot);
  const gate = useMfaGate(supabase?.auth, user, assurance);
  const signOut = () => supabase?.auth.signOut({scope:'local'});
  useEffect(() => {
    if (loading || !authCallbackError(window.location)) return;
    const url = new URL(window.location.href);
    for (const key of ['error', 'error_code', 'error_description']) url.searchParams.delete(key);
    url.hash = '';
    window.history.replaceState(window.history.state, '', url);
  }, [loading]);
  if (loading || (user && gate.status === 'loading')) return <BrandLoader/>;
  if (user && gate.status === 'error') return <MfaUnavailable retry={gate.retry} onSignOut={signOut}/>;
  if (user && gate.status === 'challenge') return <MfaChallenge auth={supabase.auth} onVerified={gate.retry} onSignOut={signOut}/>;
  if (!user || recovering) return <AuthScreen key={user?.id || 'guest'} supabase={supabase}
    recoveryUser={recovering ? user : null} onRecovered={session.finishRecovery}/>;
  return <Workspace key={user.id} user={user}/>;
}

function Workspace({ user }) {
  const [data, setDataState] = useState({ tasks: [], projects: [] });
  const revision = useRef(0);
  const writing = useRef(false);
  const setData = React.useCallback(update => { revision.current++; setDataState(update); }, []);
  const [refreshing, setRefreshing] = useState(false);
  const refreshFlight = useRef(false);
  const refreshTiming = useRef({ lastAttempt: Date.now(), nextAllowed: 0, failures: 0 });
  const [appUpdate, setAppUpdate] = useState(false);
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState(false);
  const [view, setView] = useState('all');
  const [tab, setTab] = useState('Today');
  const [sort, setSort] = useState('Due date');
  const [modal, setModal] = useState(null);
  const [adding, setAdding] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [drawer, setDrawer] = useState(false);
  const [busy, setBusyState] = useState(false);
  function setBusy(value) { writing.current = value; if (value) revision.current++; setBusyState(value); }
  const [toast, setToast] = useState(() => authCallbackError(window.location) === 'expired' ? {
    tone: 'error', title: 'This email link has expired or was already used.',
    description: 'Open My profile to request a new password reset link.',
  } : null);
  const toastTimer = useRef(null);
  useEffect(() => () => clearTimeout(toastTimer.current), []);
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
      if (kindOf(task) === 'habit' && scheduledOn(task)) {
        setModal({type:'day', taskId:task.id, day:dateKey()});
      } else {
        setModal({type: kindOf(task) === 'course' ? 'course' : 'activity', taskId:task.id});
      }
      const url = new URL(window.location.href); url.searchParams.delete('task'); window.history.replaceState({},'',url);
    }
  }, [ready, data.tasks]);
  useEffect(() => {
    let alive = true;
    loadRemote(user.id).then(remote => {
      if (alive) { setData(remote); setReady(true); }
    }).catch(() => { if (alive) setLoadError(true); });
    return () => { alive = false; };
  }, [user.id]);
  async function refreshWorkspace(manual = false) {
    if (refreshFlight.current || writing.current || !navigator.onLine) return;
    const timing = refreshTiming.current;
    if (!manual && !canRefresh(timing)) return;
    timing.lastAttempt = Date.now();
    const version = revision.current;
    refreshFlight.current = true;
    if (manual) setRefreshing(true);
    try {
      const remote = await loadRemote(user.id, { seedDefaults: false });
      timing.failures = 0; timing.nextAllowed = 0;
      if (revision.current === version && !writing.current) {
        setData(remote); setLoadError(false); setReady(true);
        if (manual) notify('Workspace is up to date.', 'success');
      }
    } catch {
      timing.failures++;
      timing.nextAllowed = Date.now() + retryDelay(timing.failures);
      if (manual) notify('Could not refresh. Your current workspace is still available.', 'error');
    } finally { refreshFlight.current = false; if (manual) setRefreshing(false); }
  }
  const refreshRef = useRef(refreshWorkspace);
  refreshRef.current = refreshWorkspace;
  useEffect(() => {
    if (!ready) return;
    const refresh = () => { if (document.visibilityState === 'visible') refreshRef.current(); };
    let timer;
    const schedule = () => { timer = setTimeout(() => { refresh(); schedule(); }, refreshDelay()); };
    schedule();
    document.addEventListener('visibilitychange', refresh);
    window.addEventListener('focus', refresh);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('online', refresh);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
      window.removeEventListener('focus', refresh);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('online', refresh);
    };
  }, [ready, user.id]);
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    let controlled = !!navigator.serviceWorker.controller;
    const changed = () => {
      if (controlled) setAppUpdate(true);
      controlled = true;
    };
    const check = () => {
      if (document.visibilityState === 'visible' && navigator.onLine)
        navigator.serviceWorker.getRegistration().then(reg => reg?.update()).catch(() => {});
    };
    navigator.serviceWorker.addEventListener('controllerchange', changed);
    window.addEventListener('focus', check);
    document.addEventListener('visibilitychange', check);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', changed);
      window.removeEventListener('focus', check);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);
  useEffect(() => {
    if (appUpdate && !modal && !adding && !busy && view !== 'focus') window.location.reload();
  }, [appUpdate, modal, adding, busy, view]);
  useEffect(() => {
    const handler = e => {
      if (e.key === 'Escape') { setDrawer(false); }
    };
    window.addEventListener('keydown', handler); return () => window.removeEventListener('keydown', handler);
  }, []);
  const project = data.projects.find(p => 'project:' + p.id === view);
  const title = project?.name || navigation.find(item => item.id === view)?.label || 'All tasks';
  const day = useLocalDay();
  const model = useMemo(() => taskListModel(data.tasks, {view, tab, sort, editMode, day}),
    [data.tasks, view, tab, sort, editMode, day]);

  function navigate(id) {
    setView(id);
    if (window.scrollY) window.scrollTo(0, 0);
    setTab(id === 'all' ? 'Today' : 'All tasks');
    setDrawer(false);
    setEditMode(false);
    setAdding(false);
  }
  function taskDraft(title = '') {
    return { ...blankTask(), title, project_id: project?.id || data.projects[0]?.id || null,
      due_date: view === 'all' && tab === 'Upcoming' ? dateKey(1) : day };
  }
  function newTask(title) {
    setAdding(false);
    setModal({ type: 'task', task: taskDraft(title) });
  }
  async function quickAdd(title) {
    if (await saveTask(taskDraft(title))) {
      setAdding(false);
      if (tab === 'Completed') setTab(project ? 'Open' : 'Today');
    }
  }
  async function saveTask(form, keepOpen = false, previous = null) {
    if (busy) return;
    setBusy(true);
    const item = { ...form, id: form.id || uid(), created_at: form.created_at || new Date().toISOString() };
    try {
      if (user) await saveRemote('tasks', item, user.id);
      setData(d => ({ ...d, tasks: d.tasks.some(t => t.id === item.id) ? d.tasks.map(t => t.id === item.id ? item : t) : [...d.tasks, item] }));
      if (!keepOpen) setModal(null);
      const name=kindOf(item)==='habit'?'Habit':kindOf(item)==='course'?'Course':'Task';
      if (previous) {
        notify({tone: 'success', title: name === 'Task' ? (isRecurring(item) ? 'Occurrence updated' : item.completed ? 'Task completed' : 'Task reopened') : 'Activity saved',
          undo: { before: previous, after: item, owner: user?.id }});
      } else {
        notify({tone:'success',title:form.id?(keepOpen?'Activity saved':name+' updated'):name+' created'});
      }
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
  function markHabit(task, status) {
    const today = dateKey();
    if (!busy && scheduledOn(task, today)) return saveTask(toggleHabit(task, today, status), true, task);
  }
  async function toggleTask(task, video, occurrence) {
    if (busy) return;
    if (isRecurring(task)) {
      occurrence ||= nextOccurrence(task.recurrence, task.due_date, day);
      if (!occurrence) return;
      const complete = !occurrenceDone(task, occurrence);
      return saveTask(withLog({ ...task, completed: false }, occurrence, complete ? { status: 'success' } : null), true, task);
    }
    if (video) return saveTask(toggleAssignment(task, video), true, task);
    const kind = kindOf(task);
    if (kind === 'course') return openTask(task);
    if (kind === 'habit') return markHabit(task, 'success');
    const completed = !task.completed;
    return saveTask(withLog({...task, completed}, day, completed ? {status: 'success'} : null), true, task);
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
    try {
      const { error } = await supabase.auth.signOut();
      if (error) throw error;
    } catch (e) { notify(e.message || 'Could not sign out. Please try again.', 'error'); }
  }
  const modalTask = modal?.taskId ? data.tasks.find(t=>t.id===modal.taskId) : null;
  const toolView = toolItems.some(item => item.id === view);
  const featureView=['calendar','habits','courses','reminders','dsa','health'].includes(view) || toolView;
  const openPracticeEditor = editor => setModal({ type: 'dsa', editor });
  const collection = view === 'habits' || view === 'courses'
    ? data.tasks.filter(task => kindOf(task) === (view === 'habits' ? 'habit' : 'course')) : null;
  const closeModal = React.useCallback(() => setModal(null), []);
  const displayDate = length => new Date(day + 'T12:00:00').toLocaleDateString('en-GB', { weekday: length, day: 'numeric', month: length });
  const contentPending = !ready || (['focus','schedule','analytics'].includes(view) && !tools.loaded);
  const { label, initials } = profileDetails(user);
  const openProfile = () => { setDrawer(false); setModal({type:'profile'}); };
  // Only offer Undo until another change replaces this exact saved item.
  const undo = toast?.undo;
  const canUndo = undo && undo.owner === user.id && data.tasks.includes(undo.after);
  const menu = <button className={shortcuts.some(item=>item.id===view)?"":"current"} aria-label="Open navigation" aria-expanded={drawer}
    aria-controls="workspace-navigation" onClick={() => setDrawer(true)}><Menu size={20}/>More</button>;
  return <div className="app-shell">
    {drawer && <div className="drawer-backdrop" onClick={() => setDrawer(false)}/>}
    <aside id="workspace-navigation" className={'sidebar' + (drawer ? ' sidebar-open' : '')}>
      <div className="sidebar-brand"><Brand/><button className="icon-button drawer-close" onClick={() => setDrawer(false)} aria-label="Close navigation"><PanelLeftClose size={20}/></button></div>
      <div className="sidebar-scroll">
        <NavGroup label="Plan" items={dailyNav} view={view} navigate={navigate} remaining={ready ? model.total - model.done : null}/>
        <NavGroup label="Track" items={progressNav} view={view} navigate={navigate}/>
        <div className="side-label projects-label"><span>PROJECTS</span><button className="side-add" aria-label="Add project" disabled={!ready} onClick={() => setModal({ type: 'project' })}><Plus size={17}/></button></div>
        <nav aria-label="Projects" className="nav-list">{data.projects.map(p => <div key={p.id} className="project-nav-row"><button className={'nav-item project-nav' + (view === 'project:' + p.id ? ' active' : '')} onClick={() => navigate('project:' + p.id)}><span className={'project-dot ' + p.color}/><span>{p.name}</span></button><button className="project-edit icon-button" aria-label={'Edit project ' + p.name} title={'Edit ' + p.name} onClick={() => setModal({ type: 'project', project: p })}><Pencil size={16}/></button></div>)}</nav>
      </div>
      <div className="sidebar-footer">
        <button className="profile-trigger" aria-haspopup="dialog" aria-label={'Open profile for ' + label}
          title="My profile" onClick={openProfile}>
          <span className="account-avatar" aria-hidden="true">{initials}</span>
          <span className="account-info"><strong>{label}</strong><span>My profile</span></span>
        </button>
        <button className="icon-button account-action" aria-label="Sign out" title="Sign out" onClick={signOut}><LogOut size={19}/></button>
      </div>
    </aside>
    <main className="main-area">
      <header className={'topbar workspace-topbar list-topbar' + (view === 'dsa' ? ' dsa-topbar' : '')}>
        <div className="workspace-header-title">
          <time dateTime={day}>
            <span className="full-date">{displayDate('long')}</span>
            <span className="short-date">{displayDate('short')}</span>
          </time>
          <h1>{title}</h1>
        </div>
        <button className="secondary header-action header-icon refresh-action" aria-label="Refresh workspace" title="Refresh workspace"
          disabled={refreshing || busy || !ready} onClick={()=>refreshWorkspace(true)}><RefreshCw size={19} className={refreshing?'refresh-spinning':''}/></button>
        {view === 'dsa' && <>
          <button className="secondary dsa-goal" aria-label="Edit daily activity goal" title="Edit daily activity goal"
            disabled={dsa.status === 'loading'} onClick={() => openPracticeEditor({ type: 'goal' })}>
            <Target size={17}/><span className="dsa-action-label">Daily goal</span>
          </button>
          <button className="primary list-add" aria-label="Log practice" disabled={dsa.status === 'loading'}
            onClick={() => openPracticeEditor({ type: 'log' })}>
            <Plus size={17}/><span>Log<span className="dsa-action-label"> practice</span></span>
          </button>
        </>}
        {(!featureView || collection)&&<button className="secondary header-action header-icon edit-mode-button" aria-label={editMode?'Done editing':'Edit'} title={editMode?'Done editing':'Edit'} aria-pressed={editMode} disabled={!ready} onClick={()=>setEditMode(v=>!v)}>{editMode?<Check size={19}/>:<Pencil size={19}/>}</button>}
        {(view === 'courses' || view === 'habits') && <button className="primary list-add"
          disabled={!ready}
          onClick={() => setModal({type: view === 'courses' ? 'course-form' : 'habit'})}>
          <Plus size={17}/>{view === 'courses' ? 'Add course' : 'Add habit'}
        </button>}
        {!featureView && <button className="primary list-add" aria-expanded={adding} disabled={!ready || busy}
          onClick={() => setAdding(open => !open)}>{adding?<X size={17}/>:<Plus size={17}/>}{adding?'Close':'Add task'}</button>}
      </header>
      <span className="sr-only" role="status" aria-live="polite">{title}</span>
      <div key={view} className="content workspace-content list-content page-enter">
        {appUpdate && <div className="load-error" role="status">A Taskflow update is ready. <button onClick={()=>window.location.reload()}>Reload app</button></div>}
        {loadError && <div className="load-error" role="alert">Could not load your Supabase workspace. Check the database setup. <button onClick={retryLoad}>Retry</button></div>}
        {contentPending ? (!loadError && <LoadingSkeleton variant={skeletonForView(view)}/>) : <>
        {view === 'calendar' && <TaskCalendarView tasks={data.tasks} projects={data.projects} today={day} busy={busy}
          onAdd={date => setModal({type:'task', task:{...taskDraft(), due_date:date}})}
          onOpen={(entry, date) => {
            if (kindOf(entry.task) === 'habit' && date && date <= day) setModal({type:'day',taskId:entry.task.id,day:date});
            else if (kindOf(entry.task) === 'course') openTask(entry.task);
            else if (kindOf(entry.task) === 'habit') openTask(entry.task);
            else openTask(entry.task);
          }}
          onToggle={toggleTask}/>}
        {view === 'habits' && <div className="feature-grid">
          {collection.map(task => <HabitCard key={task.id} task={task} busy={busy} editMode={editMode}
            onMark={markHabit} onEdit={editItem} onDelete={deleteItem}
            onDay={(t, day) => setModal({type:'day', taskId:t.id, day})}/>)}
          {!collection.length && <div className="tool-card empty"><Repeat2 size={25}/>
            <strong>No habits yet</strong><span>Create a daily habit to start your calendar.</span></div>}
        </div>}
        {view === 'courses' && <div className="feature-grid">
          {collection.map(task => <CourseCard key={task.id} task={task} editMode={editMode}
            onOpen={openTask} onEdit={editItem} onDelete={deleteItem}/>)}
          {!collection.length && <div className="tool-card empty"><CirclePlay size={25}/>
            <strong>No courses yet</strong><span>Import a YouTube playlist, add a coding course, or enter a course manually.</span></div>}
        </div>}
        {view==='health' && <HealthView user={user}/>}
        {view==='reminders' && <ReminderPage reminders={reminders} tasks={data.tasks}/>}
        {view === 'dsa' && (dsa.status === 'loading' ? <LoadingSkeleton variant="coding" label="Loading coding activity"/> :
          <DsaPracticeView key={user.id} practice={dsa} dsaSync={dsaSync} editor={modal?.type === 'dsa' ? modal.editor : null}
            setEditor={openPracticeEditor} closeEditor={closeModal}/>)}
        {view==='focus' && <FocusView userId={user.id} tools={tools} tasks={data.tasks}/>}
        {view==='schedule' && <ScheduleView tools={tools} tasks={data.tasks} onMove={scheduling.move} moving={scheduling.moving} lastMove={scheduling.lastMove}/>}
        {view==='analytics' && <AnalyticsView tasks={data.tasks} tools={tools} practice={dsa} dsaSync={dsaSync}/>}
        {!featureView && <>
          {adding && <QuickAdd busy={busy} onSave={quickAdd} onDetails={newTask} onCancel={() => setAdding(false)}/>}
          <TaskPanel model={model} projects={data.projects} view={view} tab={tab} onTab={setTab}
            sort={sort} onSort={setSort} onNew={() => newTask()} busy={busy} editMode={editMode}
            onToggle={toggleTask} onMark={markHabit} onPlay={openVideo} onEdit={editItem} onDelete={deleteItem}
            onHistory={task => setModal({type:'activity', taskId:task.id})}/>
        </>}
        </>}
      </div>
    </main>
    <nav className="mobile-dock" aria-label="Quick navigation">
      {shortcuts.map(({id,label,icon:Icon})=><button key={id} aria-current={view===id?'page':undefined}
        onClick={()=>navigate(id)}><Icon size={20}/>{id==='all'?'Tasks':id==='focus'?'Focus':label}</button>)}
      {menu}
    </nav>
    {modal?.type === 'profile' && <Profile user={user} auth={supabase.auth} onClose={closeModal} onSignOut={signOut}/>}
    {modal?.type === 'task' && <TaskForm key={modal.task.id || 'new'} task={modal.task} projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='habit' && <HabitForm task={modal.task} projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='course-form' && <CourseForm projects={data.projects} onSave={saveTask} onClose={closeModal} busy={busy} user={user}/>}
    {modal?.type==='course' && modalTask && <CourseDetail key={modalTask.id} task={modalTask} onUpdate={t=>saveTask(t,true)} onEdit={t=>setModal({type:'plan-edit',taskId:t.id})} onClose={closeModal} onPlay={(t,v)=>openVideo(t,v,true)} onToggle={toggleVideoAssignment} busy={busy}/>}
    {modal?.type==='video' && modalTask && <VideoWatchModal task={modalTask} video={modal.video} onToggle={toggleVideoAssignment} busy={busy}
      onClose={()=>modal.returnToCourse?setModal({type:'course',taskId:modalTask.id}):closeModal()}/>}
    {modal?.type==='plan-edit' && modalTask && <PlanForm task={modalTask} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='day' && modalTask && <DayForm key={modal.day} task={modalTask} day={modal.day} onSave={saveTask} onClose={closeModal} busy={busy}/>}
    {modal?.type==='activity' && modalTask && <ActivityDetail task={modalTask} onClose={closeModal}/>}
    {modal?.type === 'project' && <ProjectForm key={modal.project?.id||'new'} project={modal.project} onSave={addProject} onDelete={p=>setModal({type:'remove-project',project:p})} onClose={closeModal} busy={busy}/>}
    {modal?.type === 'remove-project' && <Modal title="Remove project?" subtitle="This removes the project from your workspace. Its tasks and activity will remain available without a project." onClose={closeModal}><p className="delete-name">{modal.project.name}</p><div className="modal-actions"><button className="secondary" onClick={closeModal}>Cancel</button><button className="danger" disabled={busy} onClick={() => removeProject(modal.project)}>Remove project</button></div></Modal>}
    {modal?.type === 'delete' && <Modal title={'Delete '+kindOf(modal.task)+'?'} className="delete-confirm-modal" onClose={closeModal}><p className="delete-name">{modal.task.title}</p><p className="delete-warning">This permanently deletes it and its recorded activity.</p><div className="modal-actions"><button className="secondary" onClick={closeModal}>Cancel</button><button className="danger" disabled={busy} onClick={() => removeTask(modal.task)}>Delete</button></div></Modal>}
    {toast && <div className={'toast toast-'+toast.tone} role={toast.tone==='error'?'alert':'status'}>
      <span className="toast-icon">{toast.tone==='success'?<CheckCircle2 size={20}/>:toast.tone==='error'?<AlertCircle size={20}/>:<Info size={20}/>}</span>
      <div className="toast-copy"><strong>{toast.title}</strong>{toast.description&&<span>{toast.description}</span>}</div>
      {canUndo && <button className="toast-undo" disabled={busy} onClick={() => saveTask(undo.before, true)}>Undo</button>}
      <button aria-label="Dismiss notification" onClick={()=>setToast(null)}><X size={16}/></button>
    </div>}
  </div>;
}

createRoot(document.getElementById('root')).render(<App/>);
