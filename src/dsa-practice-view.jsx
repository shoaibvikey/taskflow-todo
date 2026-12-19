import React, { useEffect, useState } from 'react';
import { Activity, CalendarDays, CheckCircle2, ExternalLink, Flame, Link2, LoaderCircle, Plus, RefreshCw, Target, Trash2, Trophy } from 'lucide-react';
import { supabase } from './data';
import { activityDays, calendarDays, localDay, platforms, safeProblemUrl, streak, validDay, validHandle } from './dsa-practice';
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

function ProfileCard({ platform, profile, onSave, onSync, busy, error }) {
  const [editing, setEditing] = useState(false);
  const [handle, setHandle] = useState(profile?.username || '');
  const [invalid, setInvalid] = useState('');
  function submit(e) {
    e.preventDefault();
    const name = handle.trim().replace(/^@/, '');
    if (!validHandle(platform.id, name)) { setInvalid('Enter a valid ' + platform.name + ' username.'); return; }
    setInvalid(''); onSave(name); setEditing(false); onSync(name);
  }
  return <section className="tool-card dsa-profile">
    <div className="dsa-profile-heading"><span className="tool-icon"><Link2 size={19}/></span>
      <div><h3>{platform.name}</h3><p>{profile ? '@' + profile.username : 'No profile linked'}</p></div>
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
  </section>;
}

function LogForm({ onAdd, onCancel }) {
  const [platform, setPlatform] = useState('leetcode');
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
    <div className="form-grid"><label className="tool-field">Platform<select value={platform} onChange={e => setPlatform(e.target.value)}>{platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="tool-field">Date<input type="date" value={date} max={localDay()} onChange={e => setDate(e.target.value)} required/></label></div>
    <label className="tool-field">Problem name<input value={title} onChange={e => setTitle(e.target.value)} maxLength={200} required placeholder="e.g. Two Sum"/></label>
    <label className="tool-field">Problem link <small>Optional</small><input type="url" value={url} onChange={e => setUrl(e.target.value)} placeholder="https://"/></label>
    {error && <p className="dsa-error" role="alert">{error}</p>}
    <div className="tool-actions"><button type="button" className="secondary" onClick={onCancel}>Cancel</button><button className="primary">Log problem</button></div>
  </form>;
}

export function DsaPracticeView({ practice }) {
  const { state, update, status } = practice;
  const [filter, setFilter] = useState('all');
  const [busy, setBusy] = useState({});
  const [errors, setErrors] = useState({});
  const [logging, setLogging] = useState(false);
  const [goal, setGoal] = useState(String(state.goal));
  const today = localDay();
  const days = activityDays(state, filter);
  const allDays = activityDays(state, 'all');
  const total = allDays[today] || 0;
  const recent = [
    ...state.entries.map(e => ({ ...e, manual: true })),
    ...platforms.flatMap(p => (state.profiles[p.id]?.snapshot?.recent || []).map(e => ({ ...e, platform: p.id }))),
  ].sort((a,b) => b.date.localeCompare(a.date)).slice(0,30);
  function saveProfile(id, username) {
    setErrors(s => ({ ...s, [id]: '' }));
    update(s => ({ ...s, profiles: { ...s.profiles, [id]: username ? { username, snapshot: s.profiles[id]?.username === username ? s.profiles[id].snapshot : null } : null } }));
  }
  async function sync(id, username) {
    if (!supabase) { setErrors(s => ({ ...s, [id]: 'Platform sync requires a connected Taskflow account.' })); return; }
    try { sessionStorage.setItem('taskflow.dsa.attempt.' + id + '.' + username, String(Date.now())); } catch { /* Storage may be unavailable. */ }
    setBusy(s => ({ ...s, [id]: true })); setErrors(s => ({ ...s, [id]: '' }));
    try {
      const { data, error } = await supabase.functions.invoke('dsa-sync', { body: { platform: id, username } });
      if (error) {
        let message = 'Could not sync. Check the connection and try again.';
        try { const body = await error.context?.json(); if (body?.error) message = body.error; } catch { /* Gateway response. */ }
        if (error.context?.status === 404) message = 'Platform sync is not configured on the server yet. You can log problems manually.';
        throw new Error(message);
      }
      if (!data?.snapshot) throw new Error(data?.error || 'The platform returned no activity data.');
      update(s => s.profiles[id]?.username !== username ? s : ({ ...s, profiles: { ...s.profiles, [id]: { username, snapshot: data.snapshot } } }));
    } catch (e) { setErrors(s => ({ ...s, [id]: e.message || 'Sync failed.' })); }
    finally { setBusy(s => ({ ...s, [id]: false })); }
  }
  useEffect(() => {
    for (const p of platforms) {
      const profile = state.profiles[p.id];
      if (!profile) continue;
      const lastSync = Date.parse(profile.snapshot?.syncedAt || '') || 0;
      let lastAttempt = 0;
      try { lastAttempt = Number(sessionStorage.getItem('taskflow.dsa.attempt.' + p.id + '.' + profile.username)) || 0; } catch { /* Storage may be unavailable. */ }
      if (Date.now() - lastSync > 30 * 60 * 1000 && Date.now() - lastAttempt > 5 * 60 * 1000) sync(p.id, profile.username);
    }
  }, []);
  return <div className="tools-page dsa-page">
    <section className="tool-card">
      <div className="tool-card-heading"><span className="tool-icon"><Activity size={21}/></span><div><h2>Practice overview</h2><p>Track coding activity across your linked profiles.</p></div></div>
      <div className="dsa-metrics">
        <div className="metric"><Flame size={18}/><strong>{streak(allDays,today)}</strong><span>Day streak</span></div>
        <div className="metric"><Target size={18}/><strong>{total} / {state.goal}</strong><span>Today’s goal</span></div>
        <div className="metric"><Trophy size={18}/><strong>{state.profiles.leetcode?.snapshot?.solved ?? '—'}</strong><span>LeetCode solved</span></div>
        <div className="metric"><Trophy size={18}/><strong>{state.profiles.codechef?.snapshot?.solved ?? '—'}</strong><span>CodeChef solved</span></div>
      </div>
      <form className="dsa-goal" onSubmit={e => { e.preventDefault(); const n = Number(goal); if (Number.isInteger(n) && n >= 1 && n <= 100) update(s => ({ ...s, goal: n })); }}>
        <label className="tool-field">Daily activity goal<input type="number" min="1" max="100" value={goal} onChange={e => setGoal(e.target.value)} required/></label>
        <button className="secondary">Save</button>
      </form>
      <p className="tool-muted">Activity counts platform submissions and manual logs. Overlapping entries on the same platform and day use the higher count.</p>
    </section>
    <section className="tool-card">
      <div className="dsa-section-heading"><div className="tool-card-heading"><span className="tool-icon"><CalendarDays size={20}/></span><div><h2>Activity heatmap</h2><p>Last 26 weeks</p></div></div>
        <select aria-label="Heatmap platform" value={filter} onChange={e => setFilter(e.target.value)}><option value="all">Combined</option>{platforms.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
      <Heatmap days={days} today={today}/>
      <p className="tool-muted">Platform calendars use their own date boundaries and may include unsuccessful submissions or code runs.</p>
    </section>
    <div className="dsa-profiles">{platforms.map(p => <ProfileCard key={p.id + ':' + (state.profiles[p.id]?.username || '')} platform={p} profile={state.profiles[p.id]}
      onSave={name => saveProfile(p.id,name)} onSync={name => sync(p.id,name)} busy={busy[p.id]} error={errors[p.id]}/>)}</div>
    <p className="tool-muted dsa-note">Link public usernames to sync available activity. Taskflow never asks for platform passwords or premium credentials. Private calendars and platform restrictions can prevent sync.</p>
    <section className="tool-card">
      <div className="dsa-section-heading"><div className="tool-card-heading"><span className="tool-icon"><CheckCircle2 size={20}/></span><div><h2>Recent practice</h2><p>Recent accepted LeetCode submissions and your manual logs.</p></div></div>
        {!logging && <button className="secondary" onClick={() => setLogging(true)}><Plus size={16}/> Log</button>}</div>
      {logging && <LogForm onCancel={() => setLogging(false)} onAdd={entry => { update(s => ({ ...s, entries: [entry, ...s.entries] })); setLogging(false); }}/>}
      {recent.length ? <div className="tool-list">{recent.map((e,i) => <div className="tool-list-row" key={e.id || e.platform + ':' + e.url + ':' + e.date + ':' + i}>
        <div><strong>{e.title}</strong><small>{platforms.find(p => p.id === e.platform)?.name} · {e.date}{e.manual ? ' · Manual' : ''}</small></div>
        <div className="dsa-row-actions">{e.url && <a className="icon-button" href={safeProblemUrl(e.url) || undefined} target="_blank" rel="noreferrer" aria-label={'Open ' + e.title}><ExternalLink size={16}/></a>}
          {e.manual && <button className="icon-button" aria-label={'Delete log ' + e.title} onClick={() => update(s => ({ ...s, entries: s.entries.filter(x => x.id !== e.id) }))}><Trash2 size={16}/></button>}</div>
      </div>)}</div> : <p className="tool-empty">No practice entries yet. Link a profile or log a problem.</p>}
    </section>
    {status !== 'cloud' && <div className="tool-muted" role="status">{status === 'saving' ? 'Saving…' : status === 'error' ? 'Cloud save failed. Changes are saved on this device.' : 'Practice data is saved on this device until cloud storage is available.'} {status !== 'saving' && <button className="secondary" onClick={practice.retry}>Retry sync</button>}</div>}
  </div>;
}
