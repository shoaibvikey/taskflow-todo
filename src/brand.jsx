import React from 'react';

export function Brand() {
  return <div className="brand"><span className="brand-mark"><svg viewBox="0 0 32 32" fill="none" aria-hidden="true"><path d="M8 16.5l5.4 5.2L24 10.5" stroke="white" strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M8 9h8" stroke="white" strokeOpacity=".65" strokeWidth="2.5" strokeLinecap="round"/></svg></span><span>Taskflow<span className="brand-period">.</span></span></div>;
}

export function BrandLoader() {
  return <div className="startup-screen" role="status" aria-label="Loading Taskflow">
    <div className="startup-loading"><Brand/><span className="skeleton-bone" aria-hidden="true"/></div>
  </div>;
}

