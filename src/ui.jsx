import React, { useEffect, useId, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, subtitle, onClose, children, wide=false }) {
  const box = useRef(null);
  const id=useId();
  useEffect(() => {
    const previous = document.activeElement;
    const el = box.current;
    const first = el?.querySelector('input:not(:disabled), textarea:not(:disabled), select:not(:disabled)') || el?.querySelector('button');
    first?.focus({preventScroll:true});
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
    <section className={'modal'+(wide?' modal-wide':'')} role="dialog" aria-modal="true" aria-labelledby={id+'-title'} aria-describedby={subtitle?id+'-description':undefined} ref={box}>
      <div className="modal-heading"><div><h2 id={id+'-title'}>{title}</h2>{subtitle && <p id={id+'-description'}>{subtitle}</p>}</div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X size={19}/></button></div>
      {children}
    </section>
  </div>;
}

export function FormSection({title,description,children}) {
  return <section className="form-section"><div className="form-section-heading"><h3>{title}</h3>{description&&<p>{description}</p>}</div>{children}</section>;
}

export function OptionalMark() {
  return <span className="optional-mark" title="Can be left blank"><span aria-hidden="true">*</span><span className="sr-only"> (can be left blank)</span></span>;
}

export function OptionalFieldsHint() {
  return <p className="optional-hint"><span aria-hidden="true">*</span> Can be left blank</p>;
}
