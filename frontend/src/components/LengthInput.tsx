import { useEffect, useRef, useState } from 'react';
import { formatInches, parseInches } from '../model/format';

interface Props {
  value: number;
  onChange: (inches: number) => void;
  min?: number;
  max?: number;
  label: string;
  className?: string;
}

/** A length field that takes 120, 120 1/2, 120½ or 10' and shows fractions of an inch. */
export function LengthInput({ value, onChange, min = 0.125, max = 600, label, className }: Props) {
  const [text, setText] = useState(formatInches(value, false));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) setText(formatInches(value, false));
  }, [value, focused]);

  const parsed = parseInches(text);
  const valid = parsed !== null && parsed >= min && parsed <= max;

  const cancelled = useRef(false);

  const commit = () => {
    const next = !cancelled.current && valid && parsed !== null ? parsed : value;
    cancelled.current = false;
    if (Math.abs(next - value) > 1e-6) onChange(next);
    setText(formatInches(next, false));
  };

  return (
    <span className={`length-input${valid ? '' : ' invalid'}${className ? ` ${className}` : ''}`}>
      <input
        aria-label={label}
        title={valid ? `${label} in inches. Fractions like 25 1/2 or feet like 10' work too.` : `Enter a length between ${min}″ and ${max}″`}
        value={text}
        inputMode="decimal"
        onFocus={(e) => {
          setFocused(true);
          e.target.select();
        }}
        onChange={(e) => setText(e.target.value)}
        onBlur={() => {
          setFocused(false);
          commit();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            (e.target as HTMLInputElement).blur();
          }
        }}
      />
      <span className="unit">″</span>
    </span>
  );
}
