import { type ReactNode, useId, useState } from 'react';
import { Icon } from './Icon';

interface Props {
  title: string;
  /** Short text on the right of the heading, such as a count or summary. */
  aside?: ReactNode;
  /** One line under the heading explaining what this section is for. */
  description?: string;
  /** Remembered per browser, so panels stay the way the user left them. */
  storageKey?: string;
  defaultOpen?: boolean;
  children: ReactNode;
}

/** A collapsible group of properties in the inspector. */
export function Section({ title, aside, description, storageKey, defaultOpen = true, children }: Props) {
  const id = useId();
  const key = storageKey && `section:${storageKey}`;
  const [open, setOpen] = useState(() => {
    const saved = key ? window.localStorage.getItem(key) : null;
    return saved === null ? defaultOpen : saved === '1';
  });

  const toggle = () => {
    setOpen(!open);
    if (key) window.localStorage.setItem(key, open ? '0' : '1');
  };

  return (
    <section className="side-section">
      <button type="button" className="section-head" aria-expanded={open} aria-controls={id} onClick={toggle}>
        <Icon name="chevron" className="chev" />
        {title}
        {aside !== undefined && <span className="aside">{aside}</span>}
      </button>
      {open && (
        <div className="section-body" id={id}>
          {description && <p className="section-desc">{description}</p>}
          {children}
        </div>
      )}
    </section>
  );
}
