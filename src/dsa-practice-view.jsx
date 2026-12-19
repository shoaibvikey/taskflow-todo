import React, { useEffect, useState } from 'react';
import { Activity, CheckCircle2, ExternalLink, Flame, Link2, LoaderCircle, Plus, RefreshCw, Target, Trash2, Trophy } from 'lucide-react';
import { supabase } from './data';
import { fetchDsaSnapshot, staleDsaProfiles, withDsaSnapshot } from './dsa-sync';
import { activityDays, calendarDays, localDay, platformEntries, platforms, safeProblemUrl, streak, validDay, validHandle } from './dsa-practice';
import './dsa-practice.css';

function Heatmap({ days, today }) {
  const cells = calendarDays(today);
  const count = cells.reduce((n, day) => n + (day ? days[day] || 0 : 0), 0);
  return <div className="dsa-heatmap">
    <div className="dsa-heat-scroll"><div className="dsa-heat-inner">
      <div className="dsa-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div className="dsa-cells" role="img" aria-label={count + ' activity units in the last 26 weeks'}>
        {cells.map((day,i) => <span key={day || 'future-' + i} className={'dsa-cell level-' + (!day ? 'future' : !days[day] ? 0 : days[day] < 3 ? 1 : days[day] < 6 ? 2 : days[day] < 10 ? 3 : 4)}
          title={day ? day + ' · ' + (days[day] || 0) + ' activity units' : undefined}/>)}
      </div>
    </div></div>
    <div className="dsa-legend"><span>Less</span>{[0,1,2,3,4].map(n => <i key={n} className={'level-' + n}/>)}<span>More</span></div>
  </div>;
}

function ProfileCard({ platform, profile, state, today, onSave, onSync, onAdd, onDelete, busy, error }) {
  const [logging, setLogging] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const days = activityDays(state, platform.id);
  const entries = platformEntries(state, platform.id);
  const [editing, setEditing] = useState(false);
  const [handle, setHandle] = useState(profile?.username || '');
  const [invalid, setInvalid] = useState('');
  function submit(e) {
    e.preventDefault();
    const name = handle.trim().replace(/^@/, '');
    if (!validHandle(platform.id, name)) { setInvalid('Enter a valid ' + platform.name + ' username.'); return; }
    setInvalid(''); onSave(name); setEditing(false); onSync(name);
  }
  return <section className={'tool-card dsa-profile dsa-platform-' + platform.id}>
    <div className="dsa-profile-heading"><span className="tool-icon"><Link2 size={19}/></span>
      <div><h2>{platform.name}</h2><p>{profile ? '@' + profile.username : 'No profile linked'}</p></div>
      {profile && <a className="icon-button" href={platform.profile(profile.username)} target="_blank" rel="noreferrer" aria-label={'Open ' + platform.name + ' profile'}><ExternalLink size={17}/></a>}
    </div>
    {profile?.snapshot && <p className="dsa-sync-time">Last synced {new Date(profile.snapshot.syncedAt).toLocaleString()}</p>}
    {editing || !profile ? <form className="dsa-profile-form" onSubmit={submit}>
      <label className="tool-field">{platform.name} username<input value={handle} onChange={e => setHandle(e.target.value)} placeholder="Username" maxLength={50} required/></label>
      <div className="tool-actions"><button className="primary" disabled={busy}>{busy ? 'Syncing…' : 'Link and sync'}</button>
        {profile && <button type="button" className="secondary" onClick={() => { setEditing(false); setInvalid(''); }}>Cancel</button>}</div>
    </form> : <div className="tool-actions">
      <button className="secondary" disabled={busy} onClick={() => onSync(profile.username)}>{busy ? <LoaderCircle size={16} className="dsa-spin"/> : <RefreshCw size={16}/>} {busy ? 'Syncing…' : 'Sync'}</button>
      <button className="secondary" disabled={busy} onClick={() => { setHandle(profile.username); setEditing(true); }}>Edit</button>
      <button className="icon-button" disabled={busy} aria-label={'Unlink ' + platform.name} title="Unlink profile" onClick={() => { onSave(null); setHandle(''); setEditing(false); }}><Trash2 size={16}/></button>
    </div>}
    {(invalid || error) && <p className="dsa-error" role="alert">{invalid || error}</p>}
    <div className="dsa-platform-metrics">
      <div className="metric"><Trophy size={17}/><strong>{profile?.snapshot?.solved ?? '—'}</strong><span>Problems solved</span></div>
      <div className="metric"><Flame size={17}/><strong>{streak(days,today)}</strong><span>Day streak</span></div>
      <div className="metric"><Activity size={17}/><strong>{days[today] || 0}</strong><span>Today’s activity</span></div>
    </div>
    <div className="dsa-subheading"><h3>Activity heatmap</h3><span>Last 26 weeks</span></div>
    <Heatmap days={days} today={today}/>
    <div className="dsa-recent">
      <div className="dsa-section-heading"><div className="dsa-subheading"><h3>Recent practice</h3></div>
        {!logging && <button className="secondary" onClick={() => setLogging(true)}><Plus size={16}/> Log</button>}</div>
      {logging && <LogForm platform={platform.id} onCancel={() => setLogging(false)} onAdd={entry => { onAdd(entry); setLogging(false); }}/>}
      {entries.length ? <div className="tool-list">{(showAll ? entries : entries.slice(0,5)).map((e,i) => <div className="tool-list-row" key={e.id || e.url + ':' + e.date + ':' + i}>
        <div><strong>{e.title}</strong><small>{e.date}{e.manual ? ' · Manual' : ''}</small></div>
        <div className="dsa-row-actions">{e.url && <a className="icon-button" href={safeProblemUrl(e.url) || undefined} target="_blank" rel="noreferrer" aria-label={'Open ' + e.title}><ExternalLink size={16}/></a>}
          {e.manual && <button className="icon-button" aria-label={'Delete log ' + e.title} onClick={() => onDelete(e.id)}><Trash2 size={16}/></button>}</div>
      </div>)}</div> : <p className="tool-empty">{platform.id === 'codechef' ? 'Log a problem to keep a recent practice list.' : 'Accepted submissions and manual logs appear here.'}</p>}
      {entries.length > 5 && <button className="secondary" onClick={() => setShowAll(v => !v)}>{showAll ? 'Show less' : 'Show more'}</button>}
    </div>
  </section>;
}

function LogForm({ platform, onAdd, onCancel }) {
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(localDay());
  const [url, setUrl] = useState('');
  const [error, setError] = useState('');
  function submit(e) {
    e.preventDefault();
    const safe = safeProblemUrl(url.trim());
    if (safe === null || !validDay(date) || date > localDay() || !title.trim()) { setError('Check the problem name, date and optional platform link.'); return; }
    onAdd({ id: crypto.randomUUID(), platform, title: title.trim(), date, url: safe });
  }
  return <form className="dsa-log-form" onSubmit={submit}>
    <label className="tool-field">Date<input type="date" value={date} max={localDay()} onChange={e => setDate(e.target.value)} required/></label>
    <label className="tool-field">Problem name<input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required placeholder="e.g. Two Sum"/></label>
    <label className="tool-field">Problem link <small>Optional</small><input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://"/></label>
    {error && <p className="dsa-error" role="alert">{error}</p>}
    <div className="tool-actions"><button type="button" className="secondary" onClick={onCancel}>Cancel</button><button className="primary">Log problem</button></div>
  </form>;
}

export function DsaPracticeView({ practice }) {
  const { state, update, status } = practice;
  const [busy, setBusy] = useState({});
  const [errors, setErrors] = useState({});
  const [goal, setGoal] = useState(String(state.goal));
  const today = localDay();
  const allDays = activityDays(state, 'all');
  const total = allDays[today] || 0;
  function saveProfile(id, username) {
    setErrors(s => ({ ...s, [id]: '' }));
    update(s => ({ ...s, profiles: { ...s.profiles, [id]: username ? { username, snapshot: s.profiles[id]?.username === username ? s.profiles[id].snapshot : null } : null } }));
  }
  async function sync(id, username) {
    if (!supabase) { setErrors(s => ({ ...s, [id]: 'Platform sync requires a connected Taskflow account.' })); return; }
    setBusy(s => ({ ...s, [id]: true })); setErrors(s => ({ ...s, [id]: '' }));
    try {
      const snapshot = await fetchDsaSnapshot(supabase, id, username);
      update(s => withDsaSnapshot(s, id, username, snapshot));
    } catch (e) { setErrors(s => ({ ...s, [id]: e.message || 'Sync failed.' })); }
    finally { setBusy(s => ({ ...s, [id]: false })); }
  }
  useEffect(() => {
    for (const p of staleDsaProfiles(state)) sync(p.id, state.profiles[p.id].username);
  }, []);
  return <div className="tools-page dsa-page">
    <div className="dsa-overview">
      <div className="dsa-overview-copy"><strong>Combined overview</strong><span>{streak(allDays,today)} day streak · {total} activity today</span></div>
      <form className="dsa-goal" onSubmit={e => { e.preventDefault(); const n = Number(goal); if (Number.isInteger(n) && n >= 1 && n <= 100) update(s => ({ ...s, goal: n })); }}>
        <label className="tool-field">Daily activity goal<input type="number" min="1" max="100" value={goal} onChange={e => setGoal(e.target.value)} required/></label>
        <button className="secondary">Save</button>
      </form>
      <p className="tool-muted">Goal progress {total} / {state.goal}. Activity includes submissions and manual logs.</p>
    </div>
    <div className="dsa-platform-cards">{platforms.map(p => <ProfileCard key={p.id + ':' + (state.profiles[p.id]?.username || '')}
      platform={p} profile={state.profiles[p.id]} state={state} today={today}
      onSave={name => saveProfile(p.id,name)} onSync={name => sync(p.id,name)} busy={busy[p.id]} error={errors[p.id]}
      onAdd={entry => update(s => ({ ...s, entries: [entry, ...s.entries] }))}
      onDelete={id => update(s => ({ ...s, entries: s.entries.filter(x => x.id !== id) }))}/>)}</div>
    <p className="tool-muted dsa-note">Link public usernames to sync activity. Platform calendars may include unsuccessful submissions or code runs. Manual logs are counted without duplicating synced activity on the same day.</p>
    {status !== 'cloud' && <div className="tool-muted" role="status">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Cloud save failed. Changes are saved on this device.' : 'Practice data is saved on this device until cloud storage is available.'} {status !== 'saving' && <button className="secondary" onClick={practice.retry}>Retry sync</button>}</div>}
  </div>;
}
