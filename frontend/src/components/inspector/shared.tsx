import { type ReactNode, useEffect, useState } from 'react';
import type { Issue } from '../../model/issues';
import { useEditor } from '../../pages/editorContext';

export function PropsHead({ title, subtitle, actions }: { title: ReactNode; subtitle?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="props-head">
      <div className="props-title">
        {title}
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="props-actions">{actions}</div>}
    </div>
  );
}

export interface Choice<T extends string> {
  value: T;
  label: string;
  hint: string;
  key?: string;
  mark: string;
}

export function ChoiceList<T extends string>({ label, options, value, onChange }: { label: string; options: Choice<T>[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="choice-list" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={value === o.value} className={`choice${value === o.value ? ' active' : ''}`} onClick={() => onChange(o.value)}>
          <span className={`choice-mark ${o.mark}`} />
          <span>
            <strong>{o.label}</strong>
            <small>{o.hint}</small>
          </span>
          {o.key ? <kbd title={`Shortcut: ${o.key}`}>{o.key}</kbd> : <span />}
        </button>
      ))}
    </div>
  );
}

/** A problem with what's selected: what's wrong, how to fix it, and a one-click fix when it's safe. */
export function IssueCallout({ issue, showTarget = false }: { issue: Issue; showTarget?: boolean }) {
  const { applyFix, showIssue } = useEditor();
  return (
    <div className="issue" role="alert">
      <strong>{issue.message}</strong>
      <p>{issue.hint}</p>
      {(issue.fix || showTarget) && (
        <div className="issue-actions">
          {issue.fix && (
            <button type="button" className="btn btn-sm" onClick={() => applyFix(issue)}>
              {issue.fix.label}
            </button>
          )}
          {showTarget && (
            <button type="button" className="btn btn-sm btn-ghost" onClick={() => showIssue(issue)}>
              Show me
            </button>
          )}
        </div>
      )}
    </div>
  );
}

/** The angle between two walls, and whether the counter turns into the room or around an outside corner. */
export function CornerInput({ turn, onChange }: { turn: number; onChange: (turn: number) => void }) {
  const inside = turn >= 0;
  const angle = 180 - Math.abs(turn);
  const [text, setText] = useState(String(angle));
  useEffect(() => setText(String(angle)), [angle]);

  const commit = () => {
    const value = Number(text);
    const next = (inside ? 1 : -1) * (180 - value);
    if (Number.isFinite(value) && value >= 30 && value <= 179) {
      if (next !== turn) onChange(next);
    } else setText(String(angle));
  };

  return (
    <span className="corner-input">
      <input
        aria-label="Corner angle in degrees"
        title="Angle between the two walls: 90° is a normal corner, 135° is a 45° angled corner"
        value={text}
        inputMode="numeric"
        onChange={(e) => setText(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      <span className="unit">°</span>
      <select
        className="select"
        aria-label="Corner type"
        title="Inside: the counter turns into the room, like an L. Outside: it wraps around a wall corner."
        value={inside ? 'in' : 'out'}
        onChange={(e) => onChange((e.target.value === 'in' ? 1 : -1) * (Math.abs(turn) || 90))}
      >
        <option value="in">inside</option>
        <option value="out">outside</option>
      </select>
    </span>
  );
}
