import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, subtitle, onClose, children, wide=false, className="" }) {
  const box = useRef(null);
  const id=useId();
  useEffect(() => {
    const previous = document.activeElement;
    const el = box.current;
    const first = window.matchMedia('(max-width: 760px)').matches
      ? el?.querySelector('button')
      : el?.querySelector('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)') || el?.querySelector('button');
    first?.focus({preventScroll:true});
    const handler = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && el) {
        const focusable = [...el.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], summary')].filter(item => item.tabIndex >= 0 && item.getClientRects().length);
        if (!focusable.length) return;
        if (e.shiftKey && document.activeElement === focusable[0]) { e.preventDefault(); focusable.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === focusable.at(-1)) { e.preventDefault(); focusable[0].focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); previous?.focus(); };
  }, [onClose]);
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className={'modal'+(wide?' modal-wide':'')+(className?' '+className:'')} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={subtitle?id+'-description':undefined} ref={box}>
      <div className="modal-heading"><div><h2 id={id+'-title'}>{title}</h2>{subtitle && <p id={id+'-description'}>{subtitle}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></div>
      {children}
    </section>
  </div>;
}

export function OptionalMark() {
  return <span className="optional-mark" title="Can be left blank"><span aria-hidden="true">*</span><span className="sr-only"> (can be left blank)</span></span>;
}

export function PanelHeading({ icon: Icon, title, subtitle, children }) {
  return <div className="tool-card-heading">
    {Icon && <span className="tool-icon"><Icon size={19} aria-hidden="true"/></span>}
    <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
    {children}
  </div>;
}

export function EmptyList({ icon: Icon, title, children }) {
  return <div className="empty"><Icon size={23} aria-hidden="true"/><strong>{title}</strong>{children && <span>{children}</span>}</div>;
}
