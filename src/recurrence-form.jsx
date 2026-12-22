import React from 'react';
import { months, weekdays } from './task-recurrence';

export function RecurrenceForm({ rule, start, onChange }) {
  const update = patch => onChange({ ...rule, ...patch });
  const date = new Date((start || new Date().toISOString().slice(0,10)) + 'T12:00:00Z');
  const weekday = (date.getUTCDay()+6)%7;
  const toggle = (field, value, defaults=[]) => {
    const current=rule?.[field]?.length ? rule[field] : defaults;
    if ((field==='weekdays' || field==='days') && current.length===1 && current.includes(value)) return;
    update({[field]:current.includes(value) ? current.filter(v=>v!==value) : [...current,value].sort((a,b)=>a-b)});
  };
  return <div className="recurrence-form">
    <label>Repeat<select value={rule?.frequency || 'none'} onChange={e=>onChange(e.target.value==='none' ? null :
      {frequency:e.target.value, interval:1, ...(e.target.value==='weekly'?{weekdays:[weekday]}:{})})}>
      <option value="none">Does not repeat</option><option value="daily">Daily</option>
      <option value="weekly">Weekly</option><option value="monthly">Monthly</option><option value="yearly">Yearly</option>
    </select></label>
    {rule && <>
      <label>Repeat every<input type="number" min="1" max="99" required value={rule.interval || ''} onChange={e=>update({interval:Number(e.target.value)})}/></label>
      {rule.frequency==='weekly' && <fieldset><legend>Days of the week</legend><div className="recurrence-options">
        {weekdays.map((day,i)=><button type="button" key={day} aria-label={day} aria-pressed={(rule.weekdays?.length?rule.weekdays:[weekday]).includes(i)}
          onClick={()=>toggle('weekdays',i,[weekday])}>{day.slice(0,3)}</button>)}
      </div></fieldset>}
      {['monthly','yearly'].includes(rule.frequency) && <>
        <label>Monthly pattern<select value={rule.monthMode || 'date'} onChange={e=>update({monthMode:e.target.value})}>
          <option value="date">Day of the month</option><option value="weekday">Weekday of the month</option>
        </select></label>
        {rule.monthMode==='weekday' ? <div className="form-grid">
          <label>Week<select value={rule.ordinal || Math.ceil(date.getUTCDate()/7)} onChange={e=>update({ordinal:Number(e.target.value)})}>
            {[1,2,3,4,5,-1].map(n=><option key={n} value={n}>{({1:'First',2:'Second',3:'Third',4:'Fourth',5:'Fifth','-1':'Last'})[n]}</option>)}
          </select></label>
          <label>Weekday<select value={rule.weekday ?? weekday} onChange={e=>update({weekday:Number(e.target.value)})}>
            {weekdays.map((d,i)=><option key={d} value={i}>{d}</option>)}
          </select></label>
        </div> : <fieldset><legend>Dates of the month</legend>
          <div className="recurrence-date-options">{Array.from({length:31},(_,i)=>i+1).map(n=>{
            const selected=rule.days?.length ? rule.days : [Number(rule.day)||date.getUTCDate()];
            return <button type="button" key={n} aria-label={'Day '+n} aria-pressed={selected.includes(n)}
              onClick={()=>toggle('days',n,[Number(rule.day)||date.getUTCDate()])}>{n}</button>;
          })}</div>
          <p className="recurrence-help">Select one or more dates to repeat on each month.</p>
        </fieldset>}
      </>}
      <fieldset><legend>Months (leave empty for every month)</legend><div className="recurrence-options">
        {months.map((month,i)=><button type="button" key={month} aria-label={month} aria-pressed={!!rule.months?.includes(i+1)}
          onClick={()=>toggle('months',i+1)}>{month.slice(0,3)}</button>)}
      </div></fieldset>
      <label>End repeat (optional)<input type="date" min={start || undefined} value={rule.until || ''} onChange={e=>update({until:e.target.value})}/></label>
      <p className="recurrence-help">Dates that do not exist in a month are skipped. Each occurrence has its own completion.</p>
    </>}
  </div>;
}
