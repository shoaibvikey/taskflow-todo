import React, { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, subtitle, onClose, children, wide=false }) {
  const box = useRef(null);
  useEffect(() => {
    const previous = document.activeElement;
    const el = box.current;
    const first = el?.querySelector('input, textarea, select, button');
    first?.focus();
    const handler = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'Tab' && el) {
        const focusable = [...el.querySelectorAll('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href]')];
        if (!focusable.length) return;
        if (e.shiftKey && document.activeElement === focusable[0]) { e.preventDefault(); focusable.at(-1).focus(); }
        else if (!e.shiftKey && document.activeElement === focusable.at(-1)) { e.preventDefault(); focusable[0].focus(); }
      }
    };
    document.addEventListener('keydown', handler);
    return () => { document.removeEventListener('keydown', handler); previous?.focus(); };
  }, [onClose]);
  return <div className="overlay" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
    <section className={'modal'+(wide?' modal-wide':'')} role="dialog" aria-modal="true" aria-label={title} ref={box}>
      <div className="modal-heading"><div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></div>
      {children}
    </section>
  </div>;
}
