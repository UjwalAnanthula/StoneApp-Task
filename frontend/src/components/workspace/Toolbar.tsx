import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate, formatMoney } from '../../model/format';
import type { SaveState } from '../../pages/useJobEditor';
import { Icon } from '../ui/Icon';
import { Menu } from '../ui/Menu';

export type View = 'plan' | '3d';

interface Props {
  jobId: number;
  createdDate: string;
  customerName: string;
  onNameChange: (name: string) => void;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  saveState: SaveState;
  saveError: Error | null;
  onRetrySave: () => void;
  view: View;
  onViewChange: (view: View) => void;
  onPresent: () => void;
  onPrintBill: () => void;
  onPrintSheet: () => void;
  onShowQuote: () => void;
  total: number;
}

const SAVE_TEXT: Record<SaveState, string> = {
  saved: 'Saved',
  saving: 'Saving…',
  unsaved: 'Saving soon…',
  'name-missing': 'Add a customer name to save',
  error: "Couldn't save",
};

/** Shows how much the last change moved the total, for a moment. */
function useTotalChange(total: number) {
  const previous = useRef<number | null>(null);
  const [change, setChange] = useState<number | null>(null);
  useEffect(() => {
    if (previous.current !== null && previous.current !== total) {
      setChange(total - previous.current);
      const timer = window.setTimeout(() => setChange(null), 2600);
      previous.current = total;
      return () => window.clearTimeout(timer);
    }
    previous.current = total;
  }, [total]);
  return change;
}

export function Toolbar(props: Props) {
  const { saveState } = props;
  const change = useTotalChange(props.total);
  return (
    <div className="ws-toolbar">
      <div className="ws-title">
        <Link to="/" className="icon-btn no-print" aria-label="Back to jobs" title="Back to jobs">
          <Icon name="back" />
        </Link>
        <input
          className={`ws-name${saveState === 'name-missing' ? ' invalid' : ''}`}
          aria-label="Customer name"
          placeholder="Customer name"
          value={props.customerName}
          onChange={(e) => props.onNameChange(e.target.value)}
        />
        <span className="ws-meta">
          Job {props.jobId} · {formatDate(props.createdDate)}
        </span>
      </div>

      <div className="segmented no-print" role="tablist" aria-label="View">
        <button role="tab" aria-selected={props.view === 'plan'} className={props.view === 'plan' ? 'active' : ''} onClick={() => props.onViewChange('plan')} title="Draw and edit (top-down plan)">
          2D plan
        </button>
        <button role="tab" aria-selected={props.view === '3d'} className={props.view === '3d' ? 'active' : ''} onClick={() => props.onViewChange('3d')} title="See the same design in 3D">
          3D
        </button>
      </div>

      <div className="ws-divider no-print" />
      <div className="ws-group no-print">
        <button className="icon-btn" onClick={props.onUndo} disabled={!props.canUndo} aria-label="Undo" title="Undo (Ctrl+Z)">
          <Icon name="undo" />
        </button>
        <button className="icon-btn" onClick={props.onRedo} disabled={!props.canRedo} aria-label="Redo" title="Redo (Ctrl+Shift+Z)">
          <Icon name="redo" />
        </button>
      </div>
      <span className={`save-status no-print${saveState === 'error' ? ' error' : ''}`} role="status" aria-live="polite" title="Changes save automatically">
        <span className={`status-dot${saveState === 'saved' ? '' : saveState === 'error' ? ' error' : ' pending'}`} />
        {SAVE_TEXT[saveState]}
        {saveState === 'error' && (
          <button className="link-btn" onClick={props.onRetrySave} title={props.saveError?.message}>
            Retry
          </button>
        )}
      </span>

      <div className="ws-divider no-print" />
      <button className="btn btn-ghost no-print" onClick={props.onPresent} title="Show the design and price to a customer, without editing controls">
        <Icon name="present" />
        Present
      </button>
      <div className="no-print">
        <Menu
          label={
            <>
              <Icon name="print" />
              Print
              <Icon name="chevron" width={12} height={12} />
            </>
          }
          items={[
            { label: 'Print bill…', hint: 'A receipt-style bill for the customer', onSelect: props.onPrintBill },
            { label: 'Print drawing and quote', hint: 'The plan with its dimensions and the itemized quote', onSelect: props.onPrintSheet },
          ]}
        />
      </div>
      <button type="button" className="ws-total" onClick={props.onShowQuote} title="See the itemized quote">
        <span>Quote total</span>
        <strong>{formatMoney(props.total)}</strong>
        {change !== null && (
          <em className={`total-change ${change > 0 ? 'up' : 'down'}`} aria-live="polite">
            {change > 0 ? '+' : '−'}
            {formatMoney(Math.abs(change))}
          </em>
        )}
      </button>
    </div>
  );
}
