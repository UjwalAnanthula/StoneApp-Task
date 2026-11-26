import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type FormEvent, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createJob } from '../api';
import { MaterialPicker } from '../components/MaterialPicker';
import { ShapeThumb } from '../components/ShapeThumb';
import { MATERIALS } from '../model/priceList';
import { emptyDrawing, SHAPE_PRESETS } from '../model/presets';

export function NewJobPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [customerName, setCustomerName] = useState('');
  const [material, setMaterial] = useState(MATERIALS[0].id);
  const [shape, setShape] = useState<string>('l');
  const previews = useMemo(() => SHAPE_PRESETS.map((p) => ({ preset: p, piece: p.make() })), []);

  const save = useMutation({
    mutationFn: createJob,
    onSuccess: (job) => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      navigate(`/jobs/${job.id}`);
    },
  });

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const preset = SHAPE_PRESETS.find((p) => p.id === shape);
    save.mutate({ customerName: customerName.trim(), material, drawing: { ...emptyDrawing(), pieces: preset ? [preset.make()] : [] } });
  };

  return (
    <div className="page new-job">
      <div className="page-head">
        <div>
          <h1>New job</h1>
          <p>Who it's for, the closest starting shape, and the stone. Everything can be changed while drawing.</p>
        </div>
      </div>

      <form className="panel" onSubmit={handleSubmit}>
        <div className="form-section">
          <label className="field" style={{ maxWidth: 420 }}>
            <span className="field-label">Customer</span>
            <input className="input" value={customerName} onChange={(e) => setCustomerName(e.target.value)} required autoFocus placeholder="Name or project" />
          </label>
        </div>

        <div className="form-section">
          <h2>Starting layout</h2>
          <p>Choose the closest shape. Sizes, extra counters such as an island, and sinks come next.</p>
          <fieldset className="layout-picker">
            <legend className="visually-hidden">Starting layout</legend>
            {previews.map(({ preset, piece }) => (
              <label key={preset.id} className={`layout-option${shape === preset.id ? ' active' : ''}`}>
                <input type="radio" name="shape" value={preset.id} checked={shape === preset.id} onChange={() => setShape(preset.id)} />
                <ShapeThumb piece={piece} size={56} />
                <strong>{preset.name}</strong>
                <span>{preset.description}</span>
              </label>
            ))}
            <label className={`layout-option${shape === '' ? ' active' : ''}`}>
              <input type="radio" name="shape" value="" checked={shape === ''} onChange={() => setShape('')} />
              <span className="thumb-blank" />
              <strong>Blank</strong>
              <span>Add counters later</span>
            </label>
          </fieldset>
        </div>

        <div className="form-section">
          <h2>Material</h2>
          <p>Installed price per sq ft, including fabrication and a standard edge. You can change it any time.</p>
          <MaterialPicker value={material} onChange={setMaterial} />
        </div>

        {save.error && (
          <div className="form-section">
            <div className="notice notice-error" role="alert">
              {save.error.message}
            </div>
          </div>
        )}

        <div className="form-foot">
          <Link to="/" className="btn btn-ghost">
            Cancel
          </Link>
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Creating…' : 'Create job and start drawing'}
          </button>
        </div>
      </form>
    </div>
  );
}
