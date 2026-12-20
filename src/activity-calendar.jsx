import React, { useMemo, useState } from 'react';
import { calendarDays, calendarMonths, practiceDateLabel } from './dsa-practice';
import { useHeatmapRange } from './responsive';

export function ActivityCalendar({ today, ...props }) {
  const { weeks } = useHeatmapRange();
  return <CalendarGrid key={weeks + ':' + today} today={today} weeks={weeks} {...props}/>;
}

function CalendarGrid({ today, weeks, name, describe, onDay, start, binary = false }) {
  const dates = useMemo(() => calendarDays(today, weeks), [today, weeks]);
  const months = useMemo(() => calendarMonths(dates), [dates]);
  const cells = useMemo(() => dates.filter(Boolean).map(day => ({ day, ...describe(day) })), [dates, describe]);
  const activeDays = cells.filter(cell => cell.level > 0).length;
  const hasMisses = cells.some(cell => cell.level < 0);
  const [selected, setSelected] = useState(null);
  const [hovered, setHovered] = useState(null);
  const [focused, setFocused] = useState(null);
  const detail = cells.find(cell => cell.day === (hovered || focused || selected));

  // Keep long calendars to one tab stop, with weeks running left to right.
  function navigate(e, index) {
    const offsets = { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 };
    if (e.key === 'Escape') {
      setSelected(null);
      setHovered(null);
      setFocused(null);
      return;
    }
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? cells.length - 1 : index + offsets[e.key];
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
        {months.map(({ column, label }) => <span key={column} style={{ gridColumn: column }}>{label}</span>)}
      </div>
      <div className="dsa-weekdays" aria-hidden="true"><span>Mon</span><span>Wed</span><span>Fri</span></div>
      <div className="dsa-cells" role="group" aria-label={name + ' activity over ' + weeks + ' weeks. Use arrow keys to explore dates.'}
        onPointerLeave={() => setHovered(null)}>
        {cells.map(({ day, level, label }, i) => {
          const editable = onDay && (!start || day >= start);
          return <button key={day} type="button"
            className={'dsa-cell level-' + level + (day === detail?.day ? ' inspected' : '')}
            aria-label={day + ', ' + label + (editable ? ', log activity' : '')}
            aria-pressed={editable ? undefined : day === selected} tabIndex={day === (focused || selected || today) ? 0 : -1}
            onPointerEnter={e => { if (e.pointerType === 'mouse') setHovered(day); }}
            onFocus={e => { if (e.currentTarget.matches(':focus-visible')) setFocused(day); }}
            onBlur={() => setFocused(null)} onKeyDown={e => navigate(e, i)}
            onClick={() => {
              setFocused(null);
              setHovered(null);
              if (editable) onDay(day);
              else setSelected(day === selected ? null : day);
            }}
          />;
        })}
      </div>
    </div>
    <div className="dsa-legend">
      {binary ? <><i className="level-4"/>Done{(onDay || hasMisses) && <><i className="level--1"/>Missed</>}</> :
        <><span>Less</span>{[0,1,2,3,4].map(n => <i key={n} className={'level-' + n}/>)}<span>More</span></>}
      <output>{detail ? practiceDateLabel(detail.day, today) + ' · ' + detail.label
        : activeDays + (activeDays === 1 ? ' active day' : ' active days')}</output>
    </div>
  </div>;
}
