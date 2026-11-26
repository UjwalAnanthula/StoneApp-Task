import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { deleteJob, getJobs, type Job } from '../api';
import { MaterialSwatch } from '../components/MaterialPicker';
import { ShapeThumb } from '../components/ShapeThumb';
import { HoldToConfirm } from '../components/ui/HoldToConfirm';
import { Icon } from '../components/ui/Icon';
import { useToast } from '../components/ui/Toast';
import { formatDate, formatMoney } from '../model/format';
import { findIssues } from '../model/issues';
import { findMaterial } from '../model/priceList';
import { normalizeDrawing } from '../model/presets';
import { priceQuote, takeoff } from '../model/quote';

function summarize(job: Job) {
  const material = findMaterial(job.material);
  const drawing = normalizeDrawing(job.drawing);
  const t = takeoff(drawing, material);
  return { job, material, drawing, quote: priceQuote(t, drawing, material), issues: findIssues(t).length };
}

type Summary = ReturnType<typeof summarize>;

export function JobsPage() {
  const { data: jobs, error, refetch, isFetching } = useQuery({ queryKey: ['jobs'], queryFn: getJobs });
  const summaries = useMemo(() => jobs?.map(summarize) ?? [], [jobs]);
  const [search, setSearch] = useState('');

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return summaries;
    return summaries.filter((s) => `${s.job.customerName} ${s.material.name} #${s.job.id} ${s.drawing.pieces.map((p) => p.name).join(' ')}`.toLowerCase().includes(q));
  }, [summaries, search]);

  const totals = useMemo(() => {
    const value = summaries.reduce((s, x) => s + x.quote.total, 0);
    const sqft = summaries.reduce((s, x) => s + x.quote.sqft, 0);
    return { value, sqft, perSqft: sqft ? value / sqft : 0, attention: summaries.filter((s) => s.issues > 0 || s.drawing.pieces.length === 0).length };
  }, [summaries]);

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Jobs</h1>
          <p>Each customer's counters and quote. Open a job to draw and price it.</p>
        </div>
        <Link to="/jobs/new" className="btn btn-primary">
          <Icon name="plus" />
          New job
        </Link>
      </div>

      {error ? (
        <div className="panel empty-state" role="alert">
          <h2>Couldn't load jobs</h2>
          <p>{error.message}. Check that the API is running, then try again.</p>
          <button className="btn" onClick={() => refetch()} disabled={isFetching}>
            Try again
          </button>
        </div>
      ) : !jobs ? (
        <LoadingTable />
      ) : jobs.length === 0 ? (
        <div className="panel empty-state">
          <h2>No jobs yet</h2>
          <p>Start a job for a customer: pick a layout, draw the counters, and the quote builds as you go.</p>
          <Link to="/jobs/new" className="btn btn-primary">
            <Icon name="plus" />
            New job
          </Link>
        </div>
      ) : (
        <>
          <div className="panel stats" aria-label="Summary">
            <Stat label="Quoted value" value={formatMoney(totals.value)} hint={`${jobs.length} job${jobs.length > 1 ? 's' : ''}, at today's prices`} />
            <Stat label="Countertop area" value={`${totals.sqft} sq ft`} />
            <Stat label="Average per sq ft" value={totals.sqft ? formatMoney(totals.perSqft) : '—'} hint="All-in, installed" />
            <Stat label="Need attention" value={String(totals.attention)} hint={totals.attention ? 'Not drawn yet, or have issues' : 'All clear'} />
          </div>

          <div className="panel">
            <div className="table-bar">
              <label className="search">
                <span className="visually-hidden">Search jobs</span>
                <input className="input input-sm" type="search" placeholder="Search customer, material or job #" value={search} onChange={(e) => setSearch(e.target.value)} />
              </label>
              <span className="muted small">
                {shown.length === summaries.length ? `${summaries.length} jobs` : `${shown.length} of ${summaries.length}`}
              </span>
            </div>
            {shown.length === 0 ? (
              <div className="empty-state">
                <p>No jobs match “{search}”.</p>
                <button className="btn btn-sm" onClick={() => setSearch('')}>
                  Clear search
                </button>
              </div>
            ) : (
              <table className="jobs-table">
                <thead>
                  <tr>
                    <th>Customer</th>
                    <th>Counters</th>
                    <th>Material</th>
                    <th className="right">Area</th>
                    <th className="right">Quote</th>
                    <th>
                      <span className="visually-hidden">Actions</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((s) => (
                    <JobRow key={s.job.id} summary={s} />
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="stat">
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      {hint && <div className="stat-hint">{hint}</div>}
    </div>
  );
}

function JobRow({ summary }: { summary: Summary }) {
  const { job, material, drawing, quote, issues } = summary;
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const toast = useToast();
  const remove = useMutation({
    mutationFn: () => deleteJob(job.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
      toast({ message: `Deleted the job for ${job.customerName}` });
    },
  });
  const open = () => navigate(`/jobs/${job.id}`);

  return (
    <tr className="job-row" onClick={(e) => !(e.target as Element).closest('button, a, input') && open()}>
      <td>
        <Link to={`/jobs/${job.id}`} className="job-name">
          {job.customerName}
        </Link>
        <div className="job-sub">
          #{job.id} · {formatDate(job.createdDate)}
          {issues > 0 && (
            <span className="job-issues">
              <span className="warn-dot" /> {issues} issue{issues > 1 ? 's' : ''}
            </span>
          )}
        </div>
      </td>
      <td>
        {drawing.pieces.length ? (
          <div className="layout-cell">
            <span className="thumbs">
              {drawing.pieces.map((p) => (
                <ShapeThumb key={p.id} piece={p} size={26} />
              ))}
            </span>
            <span className="names">{drawing.pieces.map((p) => p.name).join(', ')}</span>
          </div>
        ) : (
          <span className="muted small">Not drawn yet</span>
        )}
      </td>
      <td>
        <span className="material-cell">
          <MaterialSwatch material={material} />
          {material.name}
        </span>
      </td>
      <td className="num">{quote.sqft ? `${quote.sqft} sq ft` : '—'}</td>
      <td className="num amount-strong">{quote.total ? formatMoney(quote.total) : '—'}</td>
      <td className="right">
        <span className="row-actions">
          <HoldToConfirm onConfirm={() => remove.mutate()} disabled={remove.isPending} aria-label={`Hold to delete the job for ${job.customerName}`}>
            <Icon name="trash" width={13} height={13} />
            Hold to delete
          </HoldToConfirm>
          <Icon name="chevron" className="row-open" aria-hidden="true" />
        </span>
        {remove.error && <div className="small" style={{ color: 'var(--danger)' }}>{remove.error.message}</div>}
      </td>
    </tr>
  );
}

function LoadingTable() {
  return (
    <div className="panel" aria-busy="true" aria-label="Loading jobs">
      <table className="jobs-table">
        <tbody>
          {[0, 1, 2].map((i) => (
            <tr key={i} className="skeleton-row">
              <td style={{ width: '30%' }}>
                <div className="skeleton" />
              </td>
              <td>
                <div className="skeleton" style={{ width: '60%' }} />
              </td>
              <td>
                <div className="skeleton" style={{ width: '50%' }} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
