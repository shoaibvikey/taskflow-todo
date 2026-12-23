import React, { useState } from 'react';
import { LoadingSkeleton } from './loading-skeleton';
import {
  AudioLines, Check, ChevronRight, CloudRain, ExternalLink, Headphones, ListMusic,
  Moon, Pause, Play, Plus, Search, SkipBack, SkipForward, Trash2, Volume2, X,
} from 'lucide-react';
import { supabase } from './data';
import { PanelHeading } from './ui';
import { libraryKey, musicRequest, readPlaylists, uniqueTracks } from './music-library';
import { useMusicPlayer } from './use-music-player';
import './focus-music.css';

const suggestions = [
  [AudioLines, 'Lo-fi beats', 'Lo-fi beats for studying'],
  [Moon, 'Deep focus', 'Deep focus ambient instrumental'],
  [CloudRain, 'Rainy piano', 'Piano with rain sounds'],
];

function IconButton({ label, children, ...props }) {
  return <button type="button" className="music-icon" title={label} aria-label={label} {...props}>{children}</button>;
}

function Transport({ player, queue }) {
  const { selection, ready, playing, error, select } = player;
  const index = queue.findIndex(track => track.id === selection.id);
  return <div className="music-player">
    <div className="music-frame" ref={player.host}/>
    <div className="music-now">
      <strong>{selection.title}</strong>
      <a href={'https://www.youtube.com/watch?v=' + selection.id} target="_blank" rel="noreferrer"
        aria-label="Open on YouTube" title="Open on YouTube"><ExternalLink size={16}/></a>
    </div>
    <div className="music-controls">
      <IconButton label="Previous track" disabled={index <= 0} onClick={() => select(queue[index-1])}><SkipBack size={18}/></IconButton>
      <IconButton label={playing ? 'Pause music' : 'Play music'} disabled={!ready} onClick={player.toggle}>
        {playing ? <Pause size={18}/> : <Play size={18}/>}
      </IconButton>
      <IconButton label="Next track" disabled={!queue[index+1]} onClick={() => select(queue[index+1])}><SkipForward size={18}/></IconButton>
      <Volume2 size={16} aria-hidden="true"/>
      <input type="range" aria-label="Music volume" min="0" max="100" defaultValue={player.volume}
        disabled={!ready} onChange={event => player.setVolume(Number(event.target.value))}/>
    </div>
    {error ? <div className="music-note" role="alert">{error} <button onClick={() => select(selection)}>Retry</button></div>
      : !ready && <LoadingSkeleton variant="rows" label="Loading music player"/>}
  </div>;
}

export default function FocusMusic({ userId, timer }) {
  const [tab, setTab] = useState('Search');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState(null);
  const [playlistTitle, setPlaylistTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [searchError, setSearchError] = useState('');
  const [queue, setQueue] = useState([]);
  const [name, setName] = useState('');
  const [remove, setRemove] = useState(null);
  const [lists, setLists] = useState(() => {
    try { return readPlaylists(localStorage.getItem(libraryKey(userId))); }
    catch { return []; }
  });
  const player = useMusicPlayer(timer, queue[0], () => {
    const at = queue.findIndex(track => track.id === player.selection.id);
    if (at >= 0 && queue[at+1]) player.select(queue[at+1]);
  });
  const selected = player.selection?.id;
  const queued = new Set(queue.map(t => t.id));

  function changeTab(next) {
    setMessage('');
    setRemove(null);
    setTab(next);
  }

  async function search(value) {
    if (busy || !value.trim()) return;
    setQuery(value);
    setSearchError('');
    setBusy(true);
    setResults(null);
    setPlaylistTitle('');
    try {
      const { endpoint, body } = musicRequest(value);
      const { data, error } = await supabase.functions.invoke(endpoint, { body });
      if (error) {
        const detail = await error.context?.json?.().catch(() => null);
        throw new Error(detail?.error || 'Could not reach YouTube. Check your connection and retry.');
      }
      const tracks = uniqueTracks(data.items).map(t => ({ ...t, fetchedAt: Date.now() }));
      if (!tracks.length) throw new Error('No music found. Try another song or artist.');
      setResults(tracks);
      if (body.url?.includes('playlist?')) setPlaylistTitle(data.title);
    } catch (error) {
      setSearchError(error.message);
    } finally { setBusy(false); }
  }

  function load(tracks, title) {
    setQueue(tracks);
    setName(title.slice(0, 60));
    changeTab('Queue');
    player.select(tracks[0]);
  }

  function play(track) {
    if (!queued.has(track.id)) setQueue([...queue, track]);
    player.select(track);
  }

  function persist(next) {
    try {
      localStorage.setItem(libraryKey(userId), JSON.stringify(next));
      setLists(next);
      changeTab('Playlists');
    } catch { setMessage('Could not save on this device. Check browser storage.'); }
  }

  function save(event) {
    event.preventDefault();
    if (!name.trim() || !queue.length) return;
    persist([{ name: name.trim(), tracks: queue }, ...lists.filter(p => p.name !== name.trim())]);
  }

  const searchTab = tab === 'Search';
  const items = searchTab ? results : queue;
  return <section className="tool-card focus-music" aria-label="Focus music">
    <PanelHeading icon={Headphones} title="Focus music" subtitle="Powered by YouTube">
      <label className="music-link" title="Start your queue with focus and pause for breaks">
        <input type="checkbox" checked={player.linked} onChange={e => player.setLinked(e.target.checked)}/>
        <span/>Sync with timer
      </label>
    </PanelHeading>
    {selected && <Transport player={player} queue={queue}/>}
    <div className="music-tabs" role="group" aria-label="Music library">
      {['Search','Queue','Playlists'].map(label => <button key={label} aria-pressed={tab === label}
        onClick={() => changeTab(label)}>{label}{label === 'Queue' && queue.length > 0 ? ' · ' + queue.length : ''}</button>)}
    </div>
    {searchTab && <>
      <form className="music-form" onSubmit={e => { e.preventDefault(); search(query); }}>
        <input type="search" aria-label="Search YouTube or paste a link" placeholder="Search or paste a link"
          maxLength={2048} value={query} onChange={e => setQuery(e.target.value)} disabled={busy}/>
        <button className="primary" aria-label="Search music" disabled={busy || !query.trim()}><Search size={18}/></button>
      </form>
      {busy ? <LoadingSkeleton variant="rows" label="Searching YouTube"/> : !results && !searchError && <>
        <h3>Try a search</h3>
        <div className="music-moods">{suggestions.map(([Icon, label, term]) =>
          <button key={term} onClick={() => search(term)}>
            <span><Icon size={20}/></span>{label}<ChevronRight size={16}/>
          </button>)}</div>
        <p className="music-note">You can also paste a public song or playlist link from YouTube Music.</p>
      </>}
      {playlistTitle && <button className="music-import" onClick={() => load(results, playlistTitle)}>
        <ListMusic size={18}/>Play playlist · {results.length} tracks
      </button>}
    </>}
    {tab === 'Queue' && (queue.length ? <form className="music-form" onSubmit={save}>
      <input aria-label="Playlist name" placeholder="Playlist name" value={name} maxLength={60} onChange={e => setName(e.target.value)}/>
      <button className="secondary" disabled={!name.trim()}>{lists.some(p => p.name === name.trim()) ? 'Replace' : 'Save'}</button>
    </form> : <p className="music-note">Play a song or tap + in Search to build a playlist.</p>)}
    {searchTab && searchError && <p className="music-note" role="alert">{searchError}</p>}
    {message && <p className="music-note" role="alert">{message}</p>}
    {tab === 'Playlists' ? <>
      <p className="music-note">{lists.length ? 'Saved on this device' : 'Add songs in Search, then name and save your playlist in Queue.'}</p>
      <div className="music-rows">{lists.map(list => <div className="music-row" key={list.name}>
        <button onClick={() => load(list.tracks, list.name)} aria-label={'Play playlist ' + list.name}>
          <ListMusic size={18}/><span>{list.name}<small>{list.tracks.length} {list.tracks.length === 1 ? 'track' : 'tracks'}</small></span>
        </button>
        {remove === list.name ? <>
          <button className="music-delete" onClick={() => persist(lists.filter(p => p !== list))}>Delete</button>
          <IconButton label="Cancel deletion" onClick={() => setRemove(null)}><X size={17}/></IconButton>
        </> : <IconButton label={'Delete ' + list.name} onClick={() => setRemove(list.name)}><Trash2 size={16}/></IconButton>}
      </div>)}</div>
    </> : !!items?.length && <div className="music-rows" key={tab}>
      {items.map(track => <div className="music-row" key={track.id}>
        <button onClick={() => play(track)} aria-label={'Play ' + track.title} aria-current={track.id === selected}>
          {track.id === selected ? <AudioLines size={18}/> : <Play size={16}/>}
          <span>{track.title}<small>{track.channel || 'YouTube'}</small></span>
        </button>
        {searchTab ? <IconButton label={(queued.has(track.id) ? 'Queued ' : 'Add to queue ') + track.title}
          disabled={queued.has(track.id)} onClick={() => setQueue([...queue, track])}>
          {queued.has(track.id) ? <Check size={17}/> : <Plus size={18}/>}
        </IconButton> : <IconButton label={'Remove ' + track.title} onClick={() => {
          setQueue(queue.filter(item => item.id !== track.id));
          if (track.id === selected) player.select(null);
        }}><X size={17}/></IconButton>}
      </div>)}
    </div>}
  </section>;
}
