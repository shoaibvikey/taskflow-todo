export function validHandle(platform, value) {
  if (typeof value !== 'string') return false;
  const pattern = platform === 'leetcode' ? /^[a-zA-Z0-9_-]{1,40}$/ : platform === 'codechef' ? /^[a-zA-Z0-9_][a-zA-Z0-9_.-]{0,49}$/ : null;
  return !!pattern && pattern.test(value) && !value.includes('..');
}

export function parseCodeChefProfile(html, handle) {
  const canonical = html.match(/<meta\s+property=["']og:url["']\s+content=["']https:\/\/www\.codechef\.com\/users\/([^"'/?#]+)["']/i);
  if (!canonical || decodeURIComponent(canonical[1]).toLowerCase() !== handle.toLowerCase()) {
    throw new Error('CodeChef profile was not found or is unavailable.');
  }
  const match = html.match(/var\s+userDailySubmissionsStats\s*=\s*(\[[\s\S]*?\])\s*;/);
  if (!match) throw new Error('CodeChef did not provide a public heatmap.');
  let rows;
  try { rows = JSON.parse(match[1]); } catch { throw new Error('CodeChef heatmap format has changed.'); }
  const days = {};
  for (const row of rows) {
    const parts = String(row.date).match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    const count = Number(row.value);
    if (!parts || !Number.isSafeInteger(count) || count < 0) continue;
    const day = parts[1] + '-' + parts[2].padStart(2,'0') + '-' + parts[3].padStart(2,'0');
    if (validDay(day)) days[day] = count;
  }
  const solvedMatch = html.match(/Total Problems Solved:\s*(\d+)/i);
  return { days, solved: solvedMatch ? Number(solvedMatch[1]) : null, recent: [] };
}

export function validDay(day) {
  if (typeof day !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(day)) return false;
  const date = new Date(day + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0,10) === day;
}

export function parseLeetCode(data, calendars) {
  const user = data?.matchedUser;
  if (!user) throw new Error('LeetCode profile was not found or is private.');
  const days = {};
  for (const calendar of calendars) {
    let counts;
    try { counts = JSON.parse(calendar || '{}'); } catch { throw new Error('LeetCode calendar format has changed.'); }
    for (const [timestamp, value] of Object.entries(counts)) {
      const ms = Number(timestamp) * 1000;
      const count = Number(value);
      if (!Number.isFinite(ms) || ms < 0 || ms > 8640000000000000 || !Number.isSafeInteger(count) || count < 0) continue;
      days[new Date(ms).toISOString().slice(0,10)] = count;
    }
  }
  const solved = user.submitStatsGlobal?.acSubmissionNum?.find(x => x.difficulty === 'All')?.count;
  const recent = (data.recentAcSubmissionList || []).filter(x => /^[a-z0-9-]+$/.test(x.titleSlug || '') && /^\d+$/.test(String(x.timestamp)))
    .map(x => ({ title: String(x.title).slice(0,200), url: 'https://leetcode.com/problems/' + x.titleSlug + '/',
      date: new Date(Number(x.timestamp) * 1000).toISOString().slice(0,10) }));
  return { days, solved: Number.isSafeInteger(solved) ? solved : null, recent };
}
