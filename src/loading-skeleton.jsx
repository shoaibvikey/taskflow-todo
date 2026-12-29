import React from 'react';

// Decorative placeholders are hidden from assistive technology. Each group
// announces its loading state once through the surrounding status region.
function Bone({ className = '' }) {
  return <span className={'skeleton-bone ' + className}/>;
}

function Rows({ count = 5 }) {
  return <div className="skeleton-rows">{Array.from({length:count}, (_, i) =>
    <div className="skeleton-row" key={i}>
      <Bone className="skeleton-circle"/>
      <div className="skeleton-copy"><Bone className={'skeleton-line width-' + (i % 3)}/><Bone className="skeleton-line skeleton-small width-1"/></div>
      <Bone className="skeleton-action"/>
    </div>)}</div>;
}

function Card({ heatmap = false }) {
  return <div className="skeleton-card">
    <div className="skeleton-heading"><Bone className="skeleton-square"/>
      <div className="skeleton-copy"><Bone className="skeleton-line width-1"/><Bone className="skeleton-line skeleton-small width-2"/></div>
    </div>
    <div className="skeleton-metrics">{[0,1,2].map(i => <div key={i}><Bone className="skeleton-line width-2"/><Bone className="skeleton-line skeleton-small width-1"/></div>)}</div>
    {heatmap ? <div className="skeleton-heatmap">{Array.from({length:84},(_,i)=><Bone key={i}/>)}</div> :
      <><Bone className="skeleton-line skeleton-small width-0"/><Bone className="skeleton-progress"/></>}
  </div>;
}

export function LoadingSkeleton({ variant = 'tasks', label = 'Loading workspace' }) {
  let content;
  if (variant === 'rows') content = <Rows count={3}/>;
  else if (variant === 'media') content = <Bone className="skeleton-media"/>;
  else if (variant === 'cards' || variant === 'coding') content =
    <div className="skeleton-cards"><Card heatmap/><Card heatmap/></div>;
  else if (variant === 'calendar') content = <>
    <div className="skeleton-card"><Bone className="skeleton-line width-1"/>
      <div className="skeleton-calendar">{Array.from({length:35},(_,i)=><Bone key={i}/>)}</div>
    </div><div className="skeleton-card"><Rows count={3}/></div>
  </>;
  else if (variant === 'dashboard') content =
    <div className="skeleton-cards"><Card/><Card/><div className="skeleton-card"><Rows count={4}/></div></div>;
  else content = <>
    <div className="skeleton-summary"><Bone className="skeleton-line width-2"/>
      <Bone className="skeleton-line width-0"/><Bone className="skeleton-progress"/>
    </div>
    <div className="skeleton-card"><Bone className="skeleton-line width-1"/><Rows/></div>
  </>;
  return <div className={'loading-skeleton skeleton-' + variant} role="status" aria-label={label}>
    <span className="sr-only">{label}…</span><div aria-hidden="true" className="skeleton-content">{content}</div>
  </div>;
}

export function skeletonForView(view) {
  if (view === 'calendar') return 'calendar';
  if (view === 'habits' || view === 'courses') return 'cards';
  if (view === 'dsa') return 'coding';
  if (['focus','schedule','analytics','reminders','health'].includes(view)) return 'dashboard';
  return 'tasks';
}
