export function musicRequest(value) {
  const text = value.trim();
  if (!text) throw new Error('Enter a song, artist or YouTube link.');
  const address = /^(?:(?:www|music|m)\.)?youtube\.com\/|^youtu\.be\//i.test(text) ? 'https://' + text : text;
  if (!/^\w+:\/\//.test(address)) {
    if (text.length > 120) throw new Error('Search with up to 120 characters.');
    return { endpoint: 'music-search', body: { query: text } };
  }
  const url = new URL(address);
  const host = url.hostname.replace(/^www\./, '');
  if (!['youtube.com', 'music.youtube.com', 'm.youtube.com', 'youtu.be'].includes(host) ||
      !['http:', 'https:'].includes(url.protocol)) throw new Error('Use a YouTube or YouTube Music link.');
  const parts = url.pathname.split('/').filter(Boolean);
  const video = host === 'youtu.be' ? parts[0] : url.searchParams.get('v') ||
    (['shorts', 'live', 'embed'].includes(parts[0]) && parts[1]);
  const list = url.searchParams.get('list');
  // Drop tracking parameters. Song links often include an incidental radio mix.
  const base = 'https://www.youtube.com/';
  if (video && /^[\w-]{11}$/.test(video)) return { endpoint: 'youtube-import', body: { url: base + 'watch?v=' + video } };
  if (list && /^[\w-]{10,150}$/.test(list)) return { endpoint: 'youtube-import', body: { url: base + 'playlist?list=' + list } };
  throw new Error('Paste a link to a song or a public playlist.');
}

export function uniqueTracks(items) {
  const seen = new Set();
  return items.filter(item => {
    if (typeof item?.id !== 'string' || !/^[\w-]{11}$/.test(item.id) || typeof item.title !== 'string' ||
        (item.channel != null && typeof item.channel !== 'string') || seen.has(item.id)) return false;
    seen.add(item.id);
    return true;
  });
}

export const libraryKey = userId => 'taskflow.focus-music.v1.' + userId;

export function readPlaylists(raw, now = Date.now()) {
  const saved = JSON.parse(raw || '[]');
  if (!Array.isArray(saved)) return [];
  return saved.filter(p => typeof p?.name === 'string' && Array.isArray(p.tracks))
    .map(p => ({
      name: p.name,
      tracks: uniqueTracks(p.tracks).map(track =>
        // Keep the user's selections, expire cached YouTube metadata.
        track.fetchedAt > now - 30 * 86400000 ? track : { id: track.id, title: 'YouTube · ' + track.id }),
    })).filter(p => p.tracks.length);
}

export function timerAction(before, after) {
  if (before === after) return;
  if (before.phase !== after.phase || (!after.endsAt && (before.endsAt ||
      (before.durationMs === after.durationMs && after.remainingMs === after.durationMs)))) return 'pause';
  if (after.phase === 'focus' && !before.endsAt && after.endsAt) return 'resume';
}
