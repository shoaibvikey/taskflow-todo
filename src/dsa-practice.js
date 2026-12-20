import { validDay, validHandle } from '../supabase/functions/_shared/dsa-parsers.js';
export { validDay, validHandle };
export const platforms = [
  { id: 'codechef', name: 'CodeChef', profile: u => 'https://www.codechef.com/users/' + encodeURIComponent(u) },
  { id: 'leetcode', name: 'LeetCode', profile: u => 'https://leetcode.com/u/' + encodeURIComponent(u) + '/' },
];
export const emptyDsa = () => ({ goal: 1, profiles: { leetcode: null, codechef: null }, entries: [] });
export function normalizeDsa(value) {
  const base = emptyDsa();
  if (!value || typeof value !== 'object') return base;
  return { goal: Number.isInteger(value.goal) && value.goal >= 1 && value.goal <= 100 ? value.goal : 1,
    profiles: { ...base.profiles, ...value.profiles }, entries: Array.isArray(value.entries) ? value.entries : [] };
}
export function localDay(date = new Date()) {
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,'0'), String(date.getDate()).padStart(2,'0')].join('-');
}
export function syncTimeLabel(syncedAt, now = Date.now()) {
  if (!syncedAt) return '';
  const timestamp = new Date(syncedAt).getTime();
  if (!Number.isFinite(timestamp)) return '';
  const minutes = Math.floor(Math.max(0, now - timestamp) / 60000);
  if (minutes < 1) return 'just now';
  const [count, unit] = minutes < 60 ? [minutes, 'minute']
    : minutes < 1440 ? [Math.floor(minutes / 60), 'hour']
    : [Math.floor(minutes / 1440), 'day'];
  return count + ' ' + unit + (count === 1 ? '' : 's') + ' ago';
}
export function calendarDays(end, weeks = 26) {
  const last = new Date(end + 'T12:00:00Z');
  const start = new Date(last);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay()+6)%7) - (weeks-1)*7);
  return Array.from({ length: weeks*7 }, (_,i) => {
    const d = new Date(start); d.setUTCDate(d.getUTCDate()+i);
    const day = d.toISOString().slice(0,10);
    return day <= end ? day : null;
  });
}

const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortMonth(day) {
  return months[Number(day.slice(5, 7)) - 1];
}

export function calendarMonths(cells) {
  const labels = [];
  cells.forEach((day, index) => {
    if (day && (index === 0 || day.endsWith('-01'))) {
      labels.push({ column: Math.floor(index / 7) + 1, label: shortMonth(day) });
    }
  });
  // Reserve three columns before the next month or the right edge of the grid.
  const end = cells.length / 7 + 1;
  return labels.filter(({ column }, i) => (labels[i + 1]?.column ?? end) - column >= 3);
}

export function practiceDateLabel(day, today = localDay()) {
  if (!validDay(day)) return '';
  if (day === today) return 'Today';
  // Compare date-only keys in UTC so a daylight saving change cannot skip yesterday.
  if (Date.parse(today) - Date.parse(day) === 86400000) return 'Yesterday';
  const year = day.slice(0, 4);
  return Number(day.slice(8)) + ' ' + shortMonth(day) + (year === today.slice(0, 4) ? '' : ' ' + year);
}

export function activityDays(state, platform) {
  const days = {};
  for (const p of platforms) {
    if (platform && platform !== 'all' && platform !== p.id) continue;
    const counts = { ...(state.profiles[p.id]?.snapshot?.days || {}) };
    const manual = {};
    for (const entry of state.entries.filter(e => e.platform === p.id)) manual[entry.date] = (manual[entry.date] || 0) + 1;
    // A manually logged problem may also be in the platform calendar.
    for (const day of new Set([...Object.keys(counts), ...Object.keys(manual)])) {
      if (validDay(day)) days[day] = (days[day] || 0) + Math.max(Number(counts[day]) || 0, manual[day] || 0);
    }
  }
  return days;
}
export function streak(days, today) {
  const d = new Date(today + 'T12:00:00Z');
  const key = () => d.toISOString().slice(0,10);
  const previous = () => d.setUTCDate(d.getUTCDate()-1);
  if (!days[key()]) previous();
  let count = 0;
  while (days[key()] > 0 && count < 10000) { count++; previous(); }
  return count;
}
export function safeProblemUrl(value) {
  if (!value) return '';
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && ['leetcode.com','www.leetcode.com','codechef.com','www.codechef.com'].includes(url.hostname) && !url.username && !url.password ? url.href : null;
  } catch { return null; }
}

export function dsaActivitySeries(state, days) {
  const counts = Object.fromEntries(platforms.map(p => [p.id, activityDays(state, p.id)]));
  return days.map(day => ({ day, ...Object.fromEntries(platforms.map(p => [p.id, counts[p.id][day] || 0])) }));
}
export function platformEntries(state, platform, limit = 30) {
  const synced = (state.profiles[platform]?.snapshot?.recent || []).map(e => ({ ...e, platform }));
  const manual = state.entries.filter(e => e.platform === platform).map(e => ({ ...e, manual: true }));
  return [...manual, ...synced].sort((a,b) => b.date.localeCompare(a.date)).slice(0, limit);
}

export function recentPracticeEntries(state, platform = 'all') {
  return platforms.filter(p => platform === 'all' || p.id === platform)
    .flatMap(p => platformEntries(state, p.id))
    .sort((a,b) => b.date.localeCompare(a.date));
}
