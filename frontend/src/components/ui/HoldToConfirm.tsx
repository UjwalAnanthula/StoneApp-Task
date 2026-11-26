import { type KeyboardEvent, type PointerEvent, type ReactNode, useCallback, useEffect, useRef, useState } from 'react';

interface Props {
  children: ReactNode;
  onConfirm: () => void;
  /** How long to hold, ms. */
  duration?: number;
  disabled?: boolean;
  className?: string;
  'aria-label'?: string;
}

type Status = 'idle' | 'holding' | 'confirmed';

const reducedMotion = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * A destructive action you confirm by holding the button (pointer, or Enter/Space). Letting go
 * early, moving off it or blurring cancels. Used where there's no undo, such as deleting a job.
 */
export function HoldToConfirm({ children, onConfirm, duration = 1200, disabled, className = '', ...rest }: Props) {
  const [status, setStatus] = useState<Status>('idle');
  const [keyboard, setKeyboard] = useState(false);
  const timer = useRef<number | null>(null);
  const pointerId = useRef<number | null>(null);

  const clear = useCallback(() => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const cancel = useCallback(() => {
    clear();
    pointerId.current = null;
    setStatus((s) => (s === 'holding' ? 'idle' : s));
  }, [clear]);

  const start = (viaKeyboard: boolean) => {
    if (disabled || status !== 'idle') return;
    setKeyboard(viaKeyboard);
    setStatus('holding');
    timer.current = window.setTimeout(() => {
      timer.current = null;
      pointerId.current = null;
      setStatus('confirmed');
      onConfirm();
    }, duration);
  };

  useEffect(() => clear, [clear]);
  useEffect(() => {
    if (disabled) cancel();
  }, [disabled, cancel]);

  const onPointerDown = (e: PointerEvent<HTMLButtonElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    pointerId.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId);
    start(false);
  };

  const onPointerMove = (e: PointerEvent<HTMLButtonElement>) => {
    if (status !== 'holding' || pointerId.current !== e.pointerId) return;
    const r = e.currentTarget.getBoundingClientRect();
    if (e.clientX < r.left - 8 || e.clientX > r.right + 8 || e.clientY < r.top - 8 || e.clientY > r.bottom + 8) cancel();
  };

  const onKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    start(true);
  };

  const onKeyUp = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    cancel();
  };

  const instant = keyboard || reducedMotion();
  const fill = {
    clipPath: status === 'idle' ? 'inset(0 100% 0 0)' : 'inset(0 0 0 0)',
    transition: instant ? 'none' : status === 'holding' ? `clip-path ${duration}ms linear` : 'clip-path 180ms cubic-bezier(0.23, 1, 0.32, 1)',
  };

  return (
    <button
      type="button"
      className={`hold-btn${status === 'confirmed' ? ' confirmed' : ''} ${className}`}
      disabled={disabled}
      aria-busy={status === 'holding'}
      aria-label={rest['aria-label']}
      title="Press and hold to confirm"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={cancel}
      onPointerCancel={cancel}
      onLostPointerCapture={cancel}
      onKeyDown={onKeyDown}
      onKeyUp={onKeyUp}
      onBlur={cancel}
    >
      <span className="hold-label">{status === 'confirmed' ? 'Deleting…' : children}</span>
      {status !== 'confirmed' && (
        <span className="hold-fill" aria-hidden="true" style={fill}>
          {children}
        </span>
      )}
    </button>
  );
}
