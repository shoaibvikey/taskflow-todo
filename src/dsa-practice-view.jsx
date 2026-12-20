import { useHeatmapRange } from './responsive';
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronRight, ExternalLink, Flame, LoaderCircle, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import {
  activityDays, calendarDays, calendarMonths, localDay, platforms, practiceDateLabel,
  recentPracticeEntries, safeProblemUrl, streak, syncTimeLabel, validDay, validHandle,
} from './dsa-practice';
import { Modal } from './ui';
import codechefLogo from './assets/codechef.svg';
import leetcodeLogo from './assets/leetcode.svg';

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
  return <p className="dsa-sync-time">Synced <time dateTime={date.toISOString()} title={date.toLocaleString()}>{label}</time></p>;
}

function activityLevel(count) {
  if (!count) return 0;
  if (count < 3) return 1;
  if (count < 6) return 2;
  return count < 10 ? 3 : 4;
}

function Heatmap({ days, today, weeks, name }) {
  const cells = useMemo(() => calendarDays(today, weeks), [today, weeks]);
  const months = useMemo(() => calendarMonths(cells), [cells]);
  const activeDays = useMemo(() => cells.filter(day => day && days[day] > 0).length, [cells, days]);
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const detail = hovered || focused || selected;
  const count = days[detail] || 0;

  // One tab stop per calendar. Weeks run left to right; days run top to bottom.
  function navigate(e, index) {
    const offsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    if (e.key === 'Escape') {
      setSelected(null);
      setHovered(null);
      setFocused(null);
      return;
    }
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? cells.indexOf(today) : index + offsets[e.key];
    if (!Number.isInteger(next)) return;
    e.preventDefault();
    if (cells[next]) {
      setHovered(null);
      e.currentTarget.parentElement.children[next].focus();
    }
  }

  return <div className="dsa-heatmap" style={{ '--dsa-weeks': weeks }}>
    <div className="dsa-subheading"><h3>Activity</h3><span>Last {weeks} weeks</span></div>
    <div className="dsa-calendar">
      <div className="dsa-months" aria-hidden="true">
        {months.map(({ column, label }) =>
          <span key={column} style={{ gridColumn: column }}>{label}</span>)}
      </div>
      <div className="dsa-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div className="dsa-cells" role="group" aria-label={name + ' activity over ' + weeks + ' weeks. Use arrow keys to explore dates.'}
        onPointerLeave={() => setHovered(null)}>
        {cells.map((day, i) => day && <button key={day} type="button"
          className={'dsa-cell level-' + activityLevel(days[day]) + (day === detail ? ' inspected' : '')}
          aria-label={day + ', ' + (days[day] || 0) + (days[day] === 1 ? ' activity' : ' activities')}
          aria-pressed={day === selected} tabIndex={day === (focused || selected || today) ? 0 : -1}
          onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(day); }}
          onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setFocused(day); }}
          onBlur={() => setFocused(null)} onKeyDown={e => navigate(e, i)}
          onClick={() => { setFocused(null); setHovered(null); setSelected(day === selected ? null : day); }}
        />)}
      </div>
    </div>
    <div className="dsa-legend">
      <span>Less</span>{[0,1,2,3,4].map(n => <i key={n} className={'level-' + n}/>)}<span>More</span>
      <output>{detail ? practiceDateLabel(detail, today) + ' · ' + count + (count === 1 ? ' activity' : ' activities')
        : activeDays + (activeDays === 1 ? ' active day' : ' active days')}</output>
    </div>
  </div>;
}

function ProfileCard({ platform, profile, state, today, onEdit, onSync, busy, error }) {
  const days = activityDays(state, platform.id);
  const { weeks } = useHeatmapRange();
  return <section className="tool-card dsa-profile" aria-label={platform.name}>
    <div className="dsa-profile-heading">
      <PlatformLogo id={platform.id}/>
      <div className="dsa-identity">
        <h2>{platform.name}</h2>
        <p>{profile ? '@' + profile.username : 'No profile linked'}</p>
      </div>
      {profile ? <div className="dsa-profile-tools">
        <div className="dsa-header-actions">
          <button className="icon-button" disabled={busy} onClick={() => onSync(profile.username)}
            aria-label={'Sync ' + platform.name} title="Sync">
            {busy ? <LoaderCircle size={16} className="dsa-spin"/> : <RefreshCw size={16}/>}
          </button>
          <button className="icon-button" disabled={busy} onClick={onEdit}
            aria-label={'Edit ' + platform.name + ' profile'} title="Edit profile"><Pencil size={16}/></button>
          <a className="icon-button" href={platform.profile(profile.username)} target="_blank" rel="noreferrer"
            aria-label={'Open ' + platform.name + ' profile'} title="Open profile"><ExternalLink size={16}/></a>
        </div>
        <SyncTime syncedAt={profile.snapshot?.syncedAt}/>
      </div> : <button className="secondary dsa-link" onClick={onEdit} aria-label={'Link ' + platform.name + ' profile'}>Link profile</button>}
    </div>
    {error && <p className="dsa-error" role="alert">{error}</p>}
    <div className="dsa-platform-metrics">
      <div><strong>{profile?.snapshot?.solved?.toLocaleString('en-US') ?? '—'}</strong><span>Total solved</span></div>
      <div><strong>{streak(days, today)}<Flame size={16} aria-hidden="true"/></strong><span>Day streak</span></div>
      <div><strong>{days[today] || 0}</strong><span>Activity today</span></div>
    </div>
    <Heatmap key={weeks + ':' + today} days={days} today={today} weeks={weeks} name={platform.name}/>
  </section>;
}

function GoalEditor({ goal, onSave, onClose }) {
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

function PracticeRow({ entry, today, onEdit, onDelete }) {
  const platform = platforms.find(p => p.id === entry.platform);
  const url = safeProblemUrl(entry.url);
  const details = <>
    <PlatformLogo id={entry.platform}/>
    <span className="dsa-practice-title">
      <strong>{entry.title}</strong>
      <small>{platform?.name} · {entry.manual ? 'Manual log' : 'Synced'}</small>
    </span>
    <time dateTime={entry.date} title={entry.date}>{practiceDateLabel(entry.date, today)}</time>
    {(entry.manual || url) && <ChevronRight size={16} aria-hidden="true"/>}
  </>;

  if (entry.manual) return <details className="dsa-manual">
    <summary className="dsa-practice-row">{details}</summary>
    <div className="dsa-row-actions">
      {url && <a href={url} target="_blank" rel="noreferrer"><ExternalLink size={15}/> Open problem</a>}
      <button aria-label={'Edit log ' + entry.title} onClick={() => onEdit(entry)}><Pencil size={15}/> Edit</button>
      <button aria-label={'Delete log ' + entry.title} onClick={() => onDelete(entry.id)}><Trash2 size={15}/> Delete</button>
    </div>
  </details>;
  return url ? <a className="dsa-practice-row" href={url} target="_blank" rel="noreferrer">{details}</a>
    : <div className="dsa-practice-row">{details}</div>;
}

function RecentPractice({ state, today, filter, onFilter, onEdit, onDelete }) {
  const [showAll, setShowAll] = useState(false);
  const entries = recentPracticeEntries(state, filter);
  return <section className="tool-card dsa-recent">
    <div className="dsa-recent-heading">
      <h2>Recent practice</h2>
      <div className="dsa-platform-filter" role="group" aria-label="Filter recent practice by platform">
        {[{ id: 'all', name: 'All' }, ...platforms].map(p =>
          <button key={p.id} aria-pressed={filter === p.id} onClick={() => { onFilter(p.id); setShowAll(false); }}>{p.name}</button>)}
      </div>
    </div>
    {entries.length > 0 && <div className="dsa-practice-list">
      {(showAll ? entries : entries.slice(0, 8)).map((entry, i) =>
        <PracticeRow key={entry.id || [entry.platform, entry.url, entry.date, i].join(':')}
          entry={entry} today={today} onEdit={onEdit} onDelete={onDelete}/>)}
    </div>}
    {filter === 'codechef' ? <p className="tool-empty">CodeChef syncs activity counts. Log a problem to see its title here.</p>
      : !entries.length && <p className="tool-empty">No recent practice to show yet.</p>}
    {entries.length > 8 && <button className="secondary dsa-more" aria-expanded={showAll}
      onClick={() => setShowAll(v => !v)}>{showAll ? 'Show less' : 'Show more'}</button>}
  </section>;
}

export function DsaPracticeView({ practice, dsaSync, editor, setEditor, closeEditor }) {
  const { state, update, status } = practice;
  const { busy, errors, sync, clearError } = dsaSync;
  const [filter, setFilter] = useState('all');
  const today = localDay();
  function saveProfile(id, username) {
    clearError(id);
    update(s => ({ ...s, profiles: { ...s.profiles, [id]: username ? { username, snapshot: s.profiles[id]?.username === username ? s.profiles[id].snapshot : null } : null } }));
    closeEditor();
    if (username) sync(id, username);
  }
  function saveLog(entry) {
    update(s => ({ ...s, entries: [entry, ...s.entries.filter(x => x.id !== entry.id)] }));
    if (filter !== 'all') setFilter(entry.platform);
    closeEditor();
  }
  const editingPlatform = editor?.type === 'profile' ? platforms.find(p => p.id === editor.id) : null;
  return <div className="tools-page dsa-page">
    <div className="dsa-platform-cards">{platforms.map(p => <ProfileCard key={p.id}
      platform={p} profile={state.profiles[p.id]} state={state} today={today}
      onEdit={() => setEditor({ type: 'profile', id: p.id })} onSync={name => sync(p.id,name)} busy={busy[p.id]} error={errors[p.id]}/>)}</div>
    <RecentPractice state={state} today={today} filter={filter} onFilter={setFilter}
      onEdit={entry => setEditor({ type: 'log', entry })} onDelete={id => setEditor({ type: 'delete', id })}/>
    {editor?.type === 'goal' && <GoalEditor goal={state.goal} onClose={closeEditor}
      onSave={goal => { update(s => ({ ...s, goal })); closeEditor(); }}/>}
    {editingPlatform && <ProfileEditor key={editingPlatform.id} platform={editingPlatform} profile={state.profiles[editingPlatform.id]} onClose={closeEditor} onSave={name => saveProfile(editingPlatform.id, name)}/>}
    {editor?.type === 'log' && <LogEditor entry={editor.entry} initialPlatform={filter === 'all' ? 'codechef' : filter} onClose={closeEditor} onSave={saveLog}/>}
    {editor?.type === 'delete' && <Modal title="Delete practice log?" onClose={closeEditor}>
      <p className="delete-warning">This removes the manual log from your activity.</p>
      <div className="modal-actions"><button className="secondary" onClick={closeEditor}>Cancel</button><button className="danger" onClick={() => { update(s => ({ ...s, entries: s.entries.filter(x => x.id !== editor.id) })); closeEditor(); }}>Delete</button></div>
    </Modal>}
    {status !== 'cloud' && <div className="tool-muted" role="status">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Cloud save failed. Changes are saved on this device.' : 'Practice data is saved on this device until cloud storage is available.'} {status !== 'saving' && <button className="secondary" onClick={practice.retry}>Retry sync</button>}</div>}
  </div>;
}
