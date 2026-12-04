import { useEffect, type ReactNode } from 'react';

export function Stars({ value, onChange, size = 'md' }: { value?: number; onChange?: (v: 1 | 2 | 3 | 4 | 5 | undefined) => void; size?: 'sm' | 'md' }) {
  const v = value ?? 0;
  if (!onChange) {
    if (!v) return null;
    return (
      <span className={`stars ${size}`} aria-label={`${v} de 5`}>
        {'★'.repeat(v)}
        <span className="off">{'★'.repeat(5 - v)}</span>
      </span>
    );
  }
  return (
    <div className="stars-input" role="radiogroup" aria-label="Valoración">
      {([1, 2, 3, 4, 5] as const).map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={v === n}
          aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
          className={n <= v ? 'on' : ''}
          onClick={() => onChange(v === n ? undefined : n)}
        >
          ★
        </button>
      ))}
    </div>
  );
}

export function ModalShell({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal" role="dialog" aria-modal="true" aria-label={title}>
        <header className="modal-head">
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Cerrar">
            ←
          </button>
          <h2>{title}</h2>
        </header>
        <div className="modal-body">{children}</div>
        {footer && <footer className="modal-foot">{footer}</footer>}
      </div>
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-icon" aria-hidden>
        {icon}
      </div>
      <h3>{title}</h3>
      {children}
    </div>
  );
}
