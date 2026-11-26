import { type ComponentPropsWithoutRef, createContext, type ReactNode, useContext, useEffect, useState } from 'react';

/**
 * A receipt printer that "prints" its paper: processing → printing → complete.
 *
 * A port of the ReceiptPrinter compound component (Root, Machine, Header, Screen, Status, Output,
 * Paper) to this project's stack. The stages, stepped paper feed (same keyframes and timing),
 * easing, torn edge and reduced-motion behaviour are kept; Motion, Phosphor icons and Tailwind are
 * replaced by CSS (styles/printer.css) and inline SVG so no dependencies are added.
 */

export type ReceiptPrinterStage = 'processing' | 'printing' | 'complete';
export type ReceiptFeedMotion = 'smooth' | 'stepped';

type RootProps = Omit<ComponentPropsWithoutRef<'section'>, 'children'> & {
  /** Disables all stage transitions when false. */
  animate?: boolean;
  children: ReactNode;
  /** Whether the paper feeds continuously or one line at a time. */
  feedMotion?: ReceiptFeedMotion;
  /** Current state of the printer. */
  stage: ReceiptPrinterStage;
};

interface ContextValue {
  animate: boolean;
  feedMotion: ReceiptFeedMotion;
  shouldMove: boolean;
  stage: ReceiptPrinterStage;
}

const PrinterContext = createContext<ContextValue | null>(null);

function usePrinter(component: string) {
  const context = useContext(PrinterContext);
  if (!context) throw new Error(`${component} must be used inside ReceiptPrinter.Root.`);
  return context;
}

export function usePrefersReducedMotion() {
  const query = '(prefers-reduced-motion: reduce)';
  const [reduced, setReduced] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const media = window.matchMedia?.(query);
    if (!media) return;
    const update = () => setReduced(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  return reduced;
}

const cx = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ');

// Torn bottom edge: 40 teeth, 4px deep.
const TOOTH_COUNT = 40;
const TOOTH_DEPTH = 4;
const toothPoints = Array.from({ length: TOOTH_COUNT * 2 }, (_, i) => {
  const x = 100 - ((i + 1) * 100) / (TOOTH_COUNT * 2);
  return `${x}% ${i % 2 === 0 ? '100%' : `calc(100% - ${TOOTH_DEPTH}px)`}`;
}).join(', ');
export const receiptClipPath = `polygon(0 0, 100% 0, 100% calc(100% - ${TOOTH_DEPTH}px), ${toothPoints})`;

const statusLabels: Record<ReceiptPrinterStage, ReactNode> = {
  processing: 'Preparing the quote',
  printing: 'Printing the bill',
  complete: 'Bill ready',
};

function Root({ 'aria-label': ariaLabel = 'Receipt printer', animate = true, children, className, feedMotion = 'stepped', stage, ...props }: RootProps) {
  const reduced = usePrefersReducedMotion();
  const value = { animate, feedMotion, shouldMove: animate && !reduced, stage };
  return (
    <PrinterContext.Provider value={value}>
      <section aria-label={ariaLabel} className={cx('rp-root', className)} data-stage={stage} data-move={value.shouldMove || undefined} {...props}>
        {children}
      </section>
    </PrinterContext.Provider>
  );
}

function Machine({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cx('rp-machine', className)} {...props}>
      {children}
      <div aria-hidden="true" className="rp-slot" />
    </div>
  );
}

function Header({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cx('rp-header', className)} {...props}>
      {children}
    </div>
  );
}

function Screen({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  return (
    <div className={cx('rp-screen', className)} {...props}>
      <div className="rp-screen-inner">{children}</div>
    </div>
  );
}

function StatusIndicator({ stage, animate }: { stage: ReceiptPrinterStage; animate: boolean }) {
  return (
    <span aria-hidden="true" className="rp-indicator">
      {stage === 'complete' ? (
        <span key="complete" className={cx('rp-icon rp-icon-done', animate && 'rp-enter-scale')}>
          <svg viewBox="0 0 256 256" width="18" height="18" fill="currentColor">
            <path d="M128 24a104 104 0 1 0 104 104A104.11 104.11 0 0 0 128 24Zm45.66 85.66-56 56a8 8 0 0 1-11.32 0l-24-24a8 8 0 0 1 11.32-11.32L112 148.69l50.34-50.35a8 8 0 0 1 11.32 11.32Z" />
          </svg>
        </span>
      ) : (
        <span key="working" className={cx('rp-icon rp-icon-working', animate && 'rp-enter-scale')}>
          <svg viewBox="0 0 256 256" width="18" height="18" className={cx(animate && 'rp-spin')} fill="none" stroke="currentColor" strokeWidth="24" strokeLinecap="round">
            <path d="M168 40.7a96 96 0 1 1-80 0" />
          </svg>
        </span>
      )}
    </span>
  );
}

function Status({ children, className, ...props }: Omit<ComponentPropsWithoutRef<'div'>, 'children'> & { children?: ReactNode }) {
  const { animate, shouldMove, stage } = usePrinter('ReceiptPrinter.Status');
  return (
    <div className={cx('rp-status', className)} {...props}>
      <StatusIndicator stage={stage} animate={animate} />
      <div aria-live="polite" role="status" className="rp-status-text">
        <div key={stage} className={cx('rp-label', animate && (shouldMove ? 'rp-enter-slide' : 'rp-enter-fade'))}>
          {children ?? statusLabels[stage]}
        </div>
      </div>
    </div>
  );
}

function Output({ children, className, ...props }: ComponentPropsWithoutRef<'div'>) {
  const { feedMotion, shouldMove, stage } = usePrinter('ReceiptPrinter.Output');
  const visible = stage !== 'processing';
  const feed = !shouldMove ? 'rp-feed-static' : stage === 'printing' ? (feedMotion === 'stepped' ? 'rp-feed-stepped' : 'rp-feed-smooth') : undefined;
  return (
    <div className={cx('rp-output', className)} {...props}>
      {visible && <div aria-hidden="true" className="rp-output-shadow" />}
      <div aria-hidden={stage !== 'complete'} className={cx('rp-feed', visible && 'rp-feed-visible', feed)}>
        {children}
      </div>
    </div>
  );
}

function Paper({ children, className, style, ...props }: ComponentPropsWithoutRef<'article'>) {
  return (
    <article className={cx('rp-paper', className)} style={{ clipPath: receiptClipPath, ...style }} {...props}>
      {children}
    </article>
  );
}

export const ReceiptPrinter = { Header, Machine, Output, Paper, Root, Screen, Status };
