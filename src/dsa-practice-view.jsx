import { useHeatmapRange } from './responsive';
import React, { useEffect, useState } from 'react';
import { Activity, ChevronDown, ExternalLink, Flame, LoaderCircle, Pencil, Plus, RefreshCw, Trash2, Trophy } from 'lucide-react';
import { activityDays, calendarDays, localDay, recentPracticeEntries, platforms, safeProblemUrl, streak, syncTimeLabel, validDay, validHandle } from './dsa-practice';
import { Modal } from './ui';
import codechefLogo from './assets/codechef.svg';
import leetcodeLogo from './assets/leetcode.svg';
import './dsa-practice.css';

const logos = { codechef: codechefLogo, leetcode: leetcodeLogo };

function PlatformLogo({ id }) {
  return <span className={'dsa-platform-logo logo-' + id}><img src={logos[id]} alt=""/></span>;
}

function SyncTime({ syncedAt }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const refresh = () => setNow(Date.now());
    const timer = window.setInterval(refresh, 15000);
    document.addEventListener('visibilitychange', refresh);
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  const label = syncTimeLabel(syncedAt, now);
  if (!label) return null;
  const date = new Date(syncedAt);
  return <p className="dsa-sync-time">Last synced <time dateTime={date.toISOString()} title={date.toLocaleString()}>{label}</time></p>;
}

function Heatmap({ days, today, weeks }) {
  const cells = calendarDays(today, weeks);
  const count = cells.reduce((n, day) => n + (day ? days[day] || 0 : 0), 0);
  return <div className="dsa-heatmap">
    <div className="dsa-heat-scroll"><div className="dsa-heat-inner" style={{'--dsa-weeks':weeks}}>
      <div className="dsa-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div className="dsa-cells" role="img" aria-label={count + ' activity units in the last ' + weeks + ' weeks'}>
        {cells.map((day,i) => <span key={day || 'future-' + i} className={'dsa-cell level-' + (!day ? 'future' : !days[day] ? 0 : days[day] < 3 ? 1 : days[day] < 6 ? 2 : days[day] < 10 ? 3 : 4)}
          title={day ? day + ' · ' + (days[day] || 0) + ' activity units' : undefined}/>)}
      </div>
    </div></div>
    <div className="dsa-legend"><span>Less</span>{[0,1,2,3,4].map(n => <i key={n} className={'level-' + n}/>)}<span>More</span></div>
  </div>;
}

function ProfileCard({ platform, profile, state, today, onEdit, onSync, busy, error }) {
  const days = activityDays(state, platform.id);
  const { weeks } = useHeatmapRange();
  return <section className={'tool-card dsa-profile dsa-platform-' + platform.id}>
    <div className="dsa-profile-heading"><PlatformLogo id={platform.id}/>
      <div><h2>{platform.name}</h2><p>{profile ? '@' + profile.username : 'No profile linked'}</p></div>
      <div className="dsa-header-actions">
        {profile && <button className="icon-button" disabled={busy} onClick={() => onSync(profile.username)} aria-label={'Sync ' + platform.name} title="Sync">{busy ? <LoaderCircle size={17} className="dsa-spin"/> : <RefreshCw size={17}/>}</button>}
        <button className="icon-button" disabled={busy} onClick={onEdit} aria-label={'Edit ' + platform.name + ' profile'} title="Edit profile"><Pencil size={17}/></button>
        {profile && <a className="icon-button" href={platform.profile(profile.username)} target="_blank" rel="noreferrer" aria-label={'Open ' + platform.name + ' profile'} title="Open profile"><ExternalLink size={17}/></a>}
      </div>
    </div>
    {profile?.snapshot && <SyncTime syncedAt={profile.snapshot.syncedAt}/>}
    {error && <p className="dsa-error" role="alert">{error}</p>}
    <div className="dsa-platform-metrics">
      <div className="metric"><Trophy size={17}/><strong>{profile?.snapshot?.solved ?? '—'}</strong><span>Problems solved</span></div>
      <div className="metric"><Flame size={17}/><strong>{streak(days,today)}</strong><span>Day streak</span></div>
      <div className="metric"><Activity size={17}/><strong>{days[today] || 0}</strong><span>Today’s activity</span></div>
    </div>
    <div className="dsa-subheading"><h3>Activity heatmap</h3><span>Last {weeks} weeks</span></div>
    <Heatmap days={days} today={today} weeks={weeks}/>
  </section>;
}

export function GoalEditor({ goal, onSave, onClose }) {
  const [value, setValue] = useState(String(goal));
  return <Modal title="Daily activity goal" onClose={onClose}>
    <form onSubmit={e => { e.preventDefault(); const n = Number(value); if (Number.isInteger(n) && n >= 1 && n <= 100) onSave(n); }}>
      <label className="tool-field">Activity per day<input type="number" min="1" max="100" value={value} onChange={e => setValue(e.target.value)} required/></label>
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">Save</button></div>
    </form>
  </Modal>;
}

function ProfileEditor({ platform, profile, onSave, onClose }) {
  const [handle, setHandle] = useState(profile?.username || '');
  const [error, setError] = useState('');
  const [confirmUnlink, setConfirmUnlink] = useState(false);
  function submit(e) {
    e.preventDefault();
    const name = handle.trim().replace(/^@/, '');
    if (!validHandle(platform.id, name)) { setError('Enter a valid ' + platform.name + ' username.'); return; }
    onSave(name);
  }
  return <Modal title={(profile ? 'Edit ' : 'Link ') + platform.name + ' profile'} onClose={onClose}>
    <form onSubmit={submit}>
      <label className="tool-field">{platform.name} username<input value={handle} onChange={e => setHandle(e.target.value)} maxLength={50} placeholder="Username" required/></label>
      {error && <p className="dsa-error" role="alert">{error}</p>}
      {confirmUnlink && <p className="dsa-error">Unlink this profile and remove its synced activity?</p>}
      <div className="modal-actions">
        {profile && <button type="button" className="danger" onClick={() => confirmUnlink ? onSave(null) : setConfirmUnlink(true)}>{confirmUnlink ? 'Confirm unlink' : 'Unlink'}</button>}
        <button type="button" className="secondary" onClick={onClose}>Cancel</button>
        <button className="primary">{profile ? 'Save' : 'Link and sync'}</button>
      </div>
    </form>
  </Modal>;
}

function LogEditor({ entry, initialPlatform, onSave, onClose }) {
  const [platform, setPlatform] = useState(entry?.platform || initialPlatform || 'codechef');
  const [title, setTitle] = useState(entry?.title || '');
  const [date, setDate] = useState(entry?.date || localDay());
  const [url, setUrl] = useState(entry?.url || '');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const safe = safeProblemUrl(url.trim());
    if (safe === null || !validDay(date) || date > localDay() || !title.trim()) { setError('Check the problem name, date and optional platform link.'); return; }
    onSave({ id: entry?.id || crypto.randomUUID(), platform, title: title.trim(), date, url: safe });
  }
  return <Modal title={entry ? 'Edit practice log' : 'Log practice'} onClose={onClose}>
    <form className="dsa-log-form" onSubmit={submit}>
      <label className="tool-field">Platform<select value={platform} onChange={e => setPlatform(e.target.value)}>{platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="tool-field">Date<input type="date" value={date} max={localDay()} onChange={e => setDate(e.target.value)} required/></label>
      <label className="tool-field">Problem name<input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required placeholder="e.g. Two Sum"/></label>
      <label className="tool-field">Problem link <small>Optional</small><input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://"/></label>
      {error && <p className="dsa-error" role="alert">{error}</p>}
      <div className="modal-actions"><button type="button" className="secondary" onClick={onClose}>Cancel</button><button className="primary">{entry ? 'Save' : 'Log problem'}</button></div>
    </form>
  </Modal>;
}

function RecentPractice({ state, onLog, onEdit, onDelete }) {
  const [showAll, setShowAll] = useState(false);
  const [filter, setFilter] = useState('all');
  const entries = recentPracticeEntries(state, filter);
  return <section className="tool-card dsa-recent">
    <div className="dsa-recent-heading">
      <h2>Recent practice</h2>
      <div className="dsa-recent-controls">
        <div className="dsa-platform-filter">
          <select aria-label="Filter recent practice by platform" value={filter} onChange={e => { setFilter(e.target.value); setShowAll(false); }}>
            <option value="all">All platforms</option>{platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true"/>
        </div>
        <button className="secondary" onClick={() => onLog(filter)}><Plus size={16}/> Log</button>
      </div>
    </div>
    {entries.length ? <div className="tool-list">{(showAll ? entries : entries.slice(0, 8)).map((e,i) => {
      const platform = platforms.find(p => p.id === e.platform);
      const url = safeProblemUrl(e.url);
      return <div className="tool-list-row dsa-practice-row" key={e.id || e.platform + ':' + e.url + ':' + e.date + ':' + i}>
        <PlatformLogo id={e.platform}/>
        <div className="dsa-practice-title"><strong>{e.title}</strong><small>{platform?.name} · {e.date}{e.manual ? ' · Manual' : ''}</small></div>
        <div className="dsa-row-actions">
          {e.manual && <><button className="icon-button" aria-label={'Edit log ' + e.title} title="Edit log" onClick={() => onEdit(e)}><Pencil size={16}/></button>
            <button className="icon-button" aria-label={'Delete log ' + e.title} title="Delete log" onClick={() => onDelete(e.id)}><Trash2 size={16}/></button></>}
          {url && <a className="icon-button" href={url} target="_blank" rel="noreferrer" aria-label={'Open ' + e.title}><ExternalLink size={16}/></a>}
        </div>
      </div>;
    })}</div> : <p className="tool-empty">No recent practice to show yet.</p>}
    {entries.length > 8 && <button className="secondary" onClick={() => setShowAll(v => !v)}>{showAll ? 'Show less' : 'Show more'}</button>}
  </section>;
}

export function DsaPracticeView({ practice, dsaSync }) {
  const { state, update, status } = practice;
  const { busy, errors, sync, clearError } = dsaSync;
  const [editor, setEditor] = useState(null);
  const closeEditor = React.useCallback(() => setEditor(null), []);
  const today = localDay();
  function saveProfile(id, username) {
    clearError(id);
    update(s => ({ ...s, profiles: { ...s.profiles, [id]: username ? { username, snapshot: s.profiles[id]?.username === username ? s.profiles[id].snapshot : null } : null } }));
    closeEditor();
    if (username) sync(id, username);
  }
  function saveLog(entry) {
    update(s => ({ ...s, entries: [entry, ...s.entries.filter(x => x.id !== entry.id)] }));
    closeEditor();
  }
  const editingPlatform = editor?.type === 'profile' ? platforms.find(p => p.id === editor.id) : null;
  return <div className="tools-page dsa-page">
    <div className="dsa-platform-cards">{platforms.map(p => <ProfileCard key={p.id}
      platform={p} profile={state.profiles[p.id]} state={state} today={today}
      onEdit={() => setEditor({ type: 'profile', id: p.id })} onSync={name => sync(p.id,name)} busy={busy[p.id]} error={errors[p.id]}/>)}</div>
    <RecentPractice state={state} onLog={filter => setEditor({ type: 'log', platform: filter === 'all' ? 'codechef' : filter })} onEdit={entry => setEditor({ type: 'log', entry })}
      onDelete={id => setEditor({ type: 'delete', id })}/>
    {editingPlatform && <ProfileEditor key={editingPlatform.id} platform={editingPlatform} profile={state.profiles[editingPlatform.id]} onClose={closeEditor} onSave={name => saveProfile(editingPlatform.id, name)}/>}
    {editor?.type === 'log' && <LogEditor entry={editor.entry} initialPlatform={editor.platform} onClose={closeEditor} onSave={saveLog}/>}
    {editor?.type === 'delete' && <Modal title="Delete practice log?" onClose={closeEditor}>
      <p className="delete-warning">This removes the manual log from your activity.</p>
      <div className="modal-actions"><button className="secondary" onClick={closeEditor}>Cancel</button><button className="danger" onClick={() => { update(s => ({ ...s, entries: s.entries.filter(x => x.id !== editor.id) })); closeEditor(); }}>Delete</button></div>
    </Modal>}
    {status !== 'cloud' && <div className="tool-muted" role="status">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Cloud save failed. Changes are saved on this device.' : 'Practice data is saved on this device until cloud storage is available.'} {status !== 'saving' && <button className="secondary" onClick={practice.retry}>Retry sync</button>}</div>}
  </div>;
}
