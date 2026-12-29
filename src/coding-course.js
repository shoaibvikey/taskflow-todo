import { dayDiff, shiftDate } from './planning.js';

export const CODING_PLATFORMS = {
  leetcode: { name: 'LeetCode', url: 'https://leetcode.com/problemset/' },
  codechef: { name: 'CodeChef', url: 'https://www.codechef.com/practice' },
};

export function codingCoursePlan({ platform, title, count, start, mode, end, daily }) {
  if (!Object.hasOwn(CODING_PLATFORMS, platform)) throw new Error('Select a coding platform.');
  if (!title.trim()) throw new Error('Enter a course name.');
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1 || n > 1000) throw new Error('Enter between 1 and 1,000 questions.');
  const validDate = d => /^\d{4}-\d{2}-\d{2}$/.test(d || '') &&
    Number.isFinite(Date.parse(d + 'T12:00:00Z')) && new Date(d + 'T12:00:00Z').toISOString().slice(0,10) === d;
  if (!validDate(start)) throw new Error('Choose a valid start date.');
  let target, pace;
  if (mode === 'end') {
    if (!validDate(end) || end < start) throw new Error('The finish date must be on or after the start date.');
    target = dayDiff(end, start) + 1;
    if (target > 3650) throw new Error('Choose a plan of ten years or less.');
    pace = 'days';
  } else if (mode === 'daily') {
    target = Number(daily);
    if (!Number.isInteger(target) || target < 1 || target > 1000) throw new Error('Enter 1–1,000 questions per day.');
    pace = 'questions';
  } else throw new Error('Select a planning method.');
  return {
    type: 'coding', platform, title: title.trim(), start_date: start, pace, target,
    // One unit per question keeps the existing course completion and reminder worker compatible.
    items: Array.from({length:n}, (_, i) => ({id:'question-' + (i+1), title:'Question ' + (i+1), seconds:1})),
  };
}

export function codingFinishDate(start, count, daily) {
  const n = Number(count), pace = Number(daily);
  if (!start || !Number.isInteger(n) || n < 1 || !Number.isInteger(pace) || pace < 1) return null;
  try { return shiftDate(start, Math.ceil(n / pace) - 1); } catch { return null; }
}

// Only open problem links on the selected platform.
export function codingProblemUrl(platform, value) {
  if (!value?.trim()) return null;
  try {
    const url = new URL(value.trim());
    const domain = platform === 'leetcode' ? 'leetcode.com' : platform === 'codechef' ? 'codechef.com' : null;
    if (!domain || url.protocol !== 'https:' || url.username || url.password || url.port ||
      !(url.hostname === domain || url.hostname.endsWith('.' + domain))) return null;
    return url.href;
  } catch { return null; }
}
