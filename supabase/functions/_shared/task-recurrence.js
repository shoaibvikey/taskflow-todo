function shiftDate(key, days) {
  const d = new Date(key + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0,10);
}
function dayDiff(a,b) { return Math.round((Date.parse(a+'T12:00:00Z')-Date.parse(b+'T12:00:00Z'))/86400000); }

const validDate = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) &&
  !Number.isNaN(Date.parse(s + 'T12:00:00Z')) && new Date(s + 'T12:00:00Z').toISOString().slice(0,10) === s;
const parts = s => {
  const d = new Date(s + 'T12:00:00Z');
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, date: d.getUTCDate(), weekday: (d.getUTCDay()+6)%7 };
};
export const weekdays = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export const months = ['January','February','March','April','May','June','July','August','September','October','November','December'];
export function recurrenceMatches(rule, start, day) {
  if (!rule || !validDate(start) || !validDate(day) || day < start || (rule.until && day > rule.until)) return false;
  const a=parts(start), b=parts(day), interval=Math.max(1, Math.min(99, Number(rule.interval)||1));
  const monthDiff=(b.year-a.year)*12+b.month-a.month;
  if (Array.isArray(rule.months) && rule.months.length && !rule.months.includes(b.month)) return false;
  switch (rule.frequency) {
    case 'daily': return dayDiff(day,start)%interval===0;
    case 'weekly': {
      const weeks=(dayDiff(day,start)+a.weekday-b.weekday)/7;
      return weeks%interval===0 && (rule.weekdays?.length ? rule.weekdays : [a.weekday]).includes(b.weekday);
    }
    case 'monthly':
    case 'yearly': {
      if (rule.frequency==='yearly' ? (b.year-a.year)%interval!==0 : monthDiff%interval!==0) return false;
      if (rule.frequency==='yearly' && !rule.months?.length && b.month!==a.month) return false;
      if (rule.monthMode==='weekday') {
        const ordinal=rule.ordinal || Math.ceil(a.date/7);
        const weekday=rule.weekday ?? a.weekday;
        const last=new Date(Date.UTC(b.year,b.month,0)).getUTCDate();
        return b.weekday===weekday && (ordinal===-1 ? b.date+7>last : Math.ceil(b.date/7)===ordinal);
      }
      const dates = Array.isArray(rule.days) && rule.days.length
        ? rule.days.filter(n => Number.isInteger(n) && n >= 1 && n <= 31)
        : [Number(rule.day) || a.date];
      return dates.includes(b.date);
    }
    default: return false;
  }
}
export function nextOccurrence(rule, start, from) {
  if (!rule || !validDate(start) || !validDate(from)) return null;
  let day=from < start ? start : from;
  if (rule.frequency==='monthly' || rule.frequency==='yearly') {
    const date = new Date(day+'T12:00:00Z');
    const anchor = parts(start);
    for (let i=0;i<=1200;i++) {
      const year=date.getUTCFullYear(), month=date.getUTCMonth()+1;
      const last=new Date(Date.UTC(year,month,0)).getUTCDate();
      let candidates = Array.isArray(rule.days) && rule.days.length
        ? [...new Set(rule.days)].filter(n => Number.isInteger(n) && n >= 1 && n <= last).sort((a,b) => a-b)
        : [Number(rule.day) || anchor.date];
      if (rule.monthMode==='weekday') {
        const weekday=rule.weekday ?? anchor.weekday, ordinal=rule.ordinal || Math.ceil(anchor.date/7);
        const first=(new Date(Date.UTC(year,month-1,1)).getUTCDay()+6)%7;
        const final=(new Date(Date.UTC(year,month-1,last)).getUTCDay()+6)%7;
        candidates=[ordinal===-1 ? last-(final-weekday+7)%7 : 1+(weekday-first+7)%7+(ordinal-1)*7];
      }
      for (const n of candidates) {
        if (n<1 || n>last) continue;
        const candidate=[year,String(month).padStart(2,'0'),String(n).padStart(2,'0')].join('-');
        if (candidate>=day && recurrenceMatches(rule,start,candidate)) return candidate;
      }
      date.setUTCDate(1); date.setUTCMonth(date.getUTCMonth()+1);
      if (rule.until && date.toISOString().slice(0,10)>rule.until) return null;
    }
    return null;
  }
  for (let i=0;i<=366*8;i++,day=shiftDate(day,1)) {
    if (rule.until && day>rule.until) return null;
    if (recurrenceMatches(rule,start,day)) return day;
  }
  return null;
}
export const isRecurring = task => (task.kind || 'task')==='task' && !!task.recurrence?.frequency;
export function occurrenceDone(task, day) { return task.activity?.[day]?.status==='success'; }
