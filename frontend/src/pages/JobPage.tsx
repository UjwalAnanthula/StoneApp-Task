import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { PrintBillDialog } from '../components/Bill';
import { PrintSheet } from '../components/PrintSheet';
import { ContextBar } from '../components/canvas/ContextBar';
import { DrawingCanvas, type Selection } from '../components/DrawingCanvas';
import { Inspector } from '../components/inspector/Inspector';
import { QuotePanel } from '../components/QuotePanel';
import { ErrorBoundary } from '../components/ui/ErrorBoundary';
import { useToast } from '../components/ui/Toast';
import { Shortcuts } from '../components/workspace/Shortcuts';
import { Toolbar, type View } from '../components/workspace/Toolbar';
import { formatDate } from '../model/format';
import { findIssues, type Issue } from '../model/issues';
import { pinAll, placeNew, rotateInPlace } from '../model/placement';
import { isPlaced } from '../model/quote';
import { EditorContext, type EditorApi, type Highlight } from './editorContext';
import { Presentation } from './Presentation';
import { useEditorShortcuts } from './useEditorShortcuts';
import { useJobEditor } from './useJobEditor';

// three.js is large, so the 3D view loads only when it's first opened; the 2D plan never depends on it.
const Counter3D = lazy(() => import('../three/Counter3D'));

const scrollTo = (selector: string) => document.querySelector(selector)?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

export function JobPage() {
  const id = Number(useParams().id);
  const editor = useJobEditor(id);
  const { draft, material, takeoff: t, quote, changePiece, changeDrawing, apply, undo } = editor;
  const toast = useToast();
  const [selection, setSelection] = useState<Selection | null>(null);
  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [billOpen, setBillOpen] = useState(false);
  const [printingSheet, setPrintingSheet] = useState(false);
  const [params, setParams] = useSearchParams();
  const view: View = params.get('view') === '3d' ? '3d' : 'plan';
  const presenting = params.get('mode') === 'present';

  const setParam = useCallback(
    (key: string, value: string | null) => {
      const next = new URLSearchParams(params);
      if (value) next.set(key, value);
      else next.delete(key);
      setParams(next, { replace: true });
    },
    [params, setParams],
  );

  useEffect(() => setSelection(null), [id]);
  useEditorShortcuts({ selection, setSelection, undo, redo: editor.redo, changePiece, nudgePiece: (id, dx, dy) => api?.nudgePiece(id, dx, dy) });

  const issues = useMemo(() => (t ? findIssues(t) : []), [t]);

  const api: EditorApi | null = useMemo(() => {
    if (!draft || !t || !quote) return null;
    const pieceName = (pieceId: string) => draft.drawing.pieces.find((p) => p.id === pieceId)?.name || 'Counter';
    return {
      selection,
      select: setSelection,
      highlight,
      setHighlight,
      takeoff: t,
      drawing: draft.drawing,
      material,
      quote,
      issues,
      changePiece,
      changeDrawing,
      setMaterial: (materialId) => apply((d) => ({ ...d, material: materialId })),
      addPiece: (preset) => {
        // Where it would sit in the room: an island in front of the counters, anything else beside them.
        const piece = placeNew(preset.make(), t, preset.id);
        changeDrawing((d) => {
          const pinned = pinAll(d, t);
          return { ...pinned, pieces: [...pinned.pieces, piece] };
        });
        setSelection({ type: 'piece', pieceId: piece.id });
      },
      rotatePiece: (pieceId) =>
        changeDrawing((d) => {
          const pinned = pinAll(d, t);
          return { ...pinned, pieces: pinned.pieces.map((p) => (p.id === pieceId && isPlaced(p) ? rotateInPlace(p) : p)) };
        }),
      nudgePiece: (pieceId, dx, dy) =>
        changeDrawing((d) => {
          const pinned = pinAll(d, t);
          return { ...pinned, pieces: pinned.pieces.map((p) => (p.id === pieceId && isPlaced(p) ? { ...p, x: p.x + dx, y: p.y + dy } : p)) };
        }, `nudge-${pieceId}`),
      removePiece: (pieceId) => {
        const name = pieceName(pieceId);
        changeDrawing((d) => ({ ...d, pieces: d.pieces.filter((p) => p.id !== pieceId) }));
        setSelection(null);
        toast({ message: `Deleted ${name}`, action: { label: 'Undo', run: undo } });
      },
      removeCutout: (pieceId, cutoutId) => {
        const type = t.pieces.find((p) => p.piece.id === pieceId)?.cutouts.find((c) => c.cutout.id === cutoutId)?.type.name ?? 'Cutout';
        changePiece(pieceId, (p) => ({ ...p, cutouts: p.cutouts.filter((c) => c.id !== cutoutId) }));
        setSelection({ type: 'piece', pieceId });
        toast({ message: `Removed ${type.toLowerCase()}`, action: { label: 'Undo', run: undo } });
      },
      applyFix: (issue: Issue) => {
        if (!issue.fix) return;
        changePiece(issue.pieceId, issue.fix.apply);
        toast({ message: issue.fix.done, action: { label: 'Undo', run: undo } });
      },
      showIssue: (issue: Issue) => {
        if (view === '3d') setParam('view', null);
        setSelection(issue.target.type === 'cutout' ? { type: 'cutout', pieceId: issue.pieceId, id: issue.target.id } : { type: 'piece', pieceId: issue.pieceId });
        requestAnimationFrame(() => scrollTo('.canvas-panel'));
      },
      printBill: () => setBillOpen(true),
      showQuote: () => {
        scrollTo('#quote');
        document.getElementById('quote')?.focus({ preventScroll: true });
      },
    };
  }, [draft, t, quote, material, issues, selection, highlight, changePiece, changeDrawing, apply, undo, toast, view, setParam]);

  if (editor.error)
    return (
      <div className="page">
        <div className="panel empty-state" role="alert">
          <h2>Couldn't open this job</h2>
          <p>{editor.error.message}</p>
          <Link to="/" className="btn">
            Back to jobs
          </Link>
        </div>
      </div>
    );

  if (!editor.job || !draft || !t || !quote || !api) return <WorkspaceSkeleton />;

  // Printing the full sheet closes the bill dialog first, so only the sheet is printed.
  const printSheet = () => {
    setBillOpen(false);
    setPrintingSheet(true);
  };

  const bill = (
    <>
      <PrintBillDialog
        open={billOpen}
        onClose={() => setBillOpen(false)}
        onPrintSheet={printSheet}
        quote={quote}
        jobId={editor.job.id}
        customer={draft.customerName}
        material={material}
        date={formatDate(new Date().toISOString())}
      />
      {printingSheet && (
        <PrintSheet
          jobId={editor.job.id}
          customer={draft.customerName}
          drawing={draft.drawing}
          material={material}
          takeoff={t}
          quote={quote}
          onDone={() => setPrintingSheet(false)}
        />
      )}
    </>
  );

  if (presenting)
    return (
      <>
        <Presentation
          jobId={editor.job.id}
          customerName={draft.customerName}
          drawing={draft.drawing}
          material={material}
          takeoff={t}
          quote={quote}
          onExit={() => setParam('mode', null)}
          onPrintBill={() => setBillOpen(true)}
        />
        {bill}
      </>
    );

  return (
    <EditorContext.Provider value={api}>
      <div className="workspace">
        <Toolbar
          jobId={editor.job.id}
          createdDate={editor.job.createdDate}
          customerName={draft.customerName}
          onNameChange={(customerName) => apply((d) => ({ ...d, customerName }), 'name')}
          canUndo={editor.canUndo}
          canRedo={editor.canRedo}
          onUndo={undo}
          onRedo={editor.redo}
          saveState={editor.saveState}
          saveError={editor.saveError}
          onRetrySave={editor.retrySave}
          view={view}
          onViewChange={(v) => setParam('view', v === '3d' ? '3d' : null)}
          onPresent={() => setParam('mode', 'present')}
          onPrintBill={() => setBillOpen(true)}
          onPrintSheet={printSheet}
          onShowQuote={api.showQuote}
          total={quote.total}
        />

        <div className="ws-body">
          <div className="ws-main">
            <section className="canvas-panel" aria-label={view === '3d' ? '3D view' : 'Drawing'}>
              {view === '3d' ? (
                <ErrorBoundary
                  fallback={
                    <div className="view-fallback">
                      <p>
                        The 3D view couldn't load.{' '}
                        <button className="link-btn" onClick={() => setParam('view', null)}>
                          Back to the 2D plan
                        </button>
                      </p>
                    </div>
                  }
                >
                  <Suspense fallback={<div className="view-fallback">Loading 3D…</div>}>
                    <Counter3D
                      takeoff={t}
                      material={material}
                      splashHeight={draft.drawing.splashHeight}
                      selectedPieceId={selection?.pieceId ?? null}
                      onSelectPiece={(pieceId) => setSelection(pieceId ? { type: 'piece', pieceId } : null)}
                      onUnavailable={() => setParam('view', null)}
                    />
                  </Suspense>
                </ErrorBoundary>
              ) : (
                <DrawingCanvas
                  takeoff={t}
                  material={material}
                  selection={selection}
                  onSelect={setSelection}
                  highlight={highlight}
                  contextBar={<ContextBar />}
                  onAddPiece={api.addPiece}
                  onMoveCutout={(pieceId, cutoutId, leg, offset, setback) =>
                    changePiece(
                      pieceId,
                      (p) => ({ ...p, cutouts: p.cutouts.map((c) => (c.id === cutoutId ? { ...c, leg, offset, ...(setback === undefined ? {} : { setback }) } : c)) }),
                      `move-${cutoutId}`,
                    )
                  }
                  onMovePiece={(pieceId, at, pin) =>
                    changeDrawing(
                      (d) => ({
                        ...d,
                        pieces: d.pieces.map((p) =>
                          p.id === pieceId ? { ...p, x: at.x, y: at.y } : isPlaced(p) || !pin[p.id] ? p : { ...p, x: pin[p.id].x, y: pin[p.id].y },
                        ),
                      }),
                      `move-piece-${pieceId}`,
                    )
                  }
                  onResizeLeg={(pieceId, leg, change) =>
                    changePiece(pieceId, (p) => ({ ...p, legs: p.legs.map((l, i) => (i === leg ? { ...l, ...change } : l)) }), `resize-${pieceId}-${leg}-${Object.keys(change).join()}`)
                  }
                />
              )}
              <div className="canvas-foot no-print">
                {view === 'plan' ? (
                  <Legend />
                ) : (
                  <span className="canvas-hint">Click a counter to select it · drag to turn · right-drag to pan · scroll to zoom</span>
                )}
                <Shortcuts />
              </div>
            </section>
            <QuotePanel quote={quote} issues={issues} material={material} />
          </div>

          <aside className="ws-side no-print" aria-label="Properties">
            <Inspector />
          </aside>
        </div>
      </div>
      {bill}
    </EditorContext.Provider>
  );
}

function Legend() {
  return (
    <div className="legend">
      <span>
        <i className="key key-finished" /> Finished edge
      </span>
      <span>
        <i className="key key-wall" /> Against wall
      </span>
      <span>
        <i className="key key-splash" /> Backsplash
      </span>
      <span>
        <i className="key key-seam" /> Seam (estimated)
      </span>
      <span>
        <i className="key key-corner" /> Exposed corner
      </span>
    </div>
  );
}

function WorkspaceSkeleton() {
  return (
    <div className="workspace" aria-busy="true" aria-label="Loading job">
      <div className="ws-toolbar">
        <div className="skeleton" style={{ width: 220, height: 14 }} />
      </div>
      <div className="ws-body">
        <div className="ws-main">
          <div className="canvas-panel skeleton" style={{ height: 480 }} />
        </div>
        <aside className="ws-side" />
      </div>
    </div>
  );
}
