import { formatMoney } from '../model/format';
import { type Material, MATERIALS } from '../model/priceList';
import { stoneSwatch } from '../visual/stone';

/** "Quartz · Group B" → "Group B"; the family is shown above it. */
const shortName = (m: Material) => m.name.split(' · ')[1] ?? m.name;

export function MaterialSwatch({ material, className = 'swatch' }: { material: Material; className?: string }) {
  return <span className={className} style={{ backgroundImage: `url(${stoneSwatch(material)})` }} aria-hidden="true" />;
}

/** Visual material choice. The price shown is the price list's; the swatch is only a picture. */
export function MaterialPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="swatch-grid" role="radiogroup" aria-label="Material">
      {MATERIALS.map((m) => (
        <button
          key={m.id}
          type="button"
          role="radio"
          aria-checked={value === m.id}
          aria-label={`${m.name}, ${formatMoney(m.pricePerSqft)} per sq ft`}
          className={`swatch-tile${value === m.id ? ' active' : ''}`}
          onClick={() => onChange(m.id)}
        >
          <MaterialSwatch material={m} className="swatch-img" />
          <span className="swatch-family">{m.family}</span>
          <span className="swatch-name">{shortName(m) === m.family ? 'Standard' : shortName(m)}</span>
          <span className="swatch-price">{formatMoney(m.pricePerSqft)}/sq ft</span>
        </button>
      ))}
    </div>
  );
}
