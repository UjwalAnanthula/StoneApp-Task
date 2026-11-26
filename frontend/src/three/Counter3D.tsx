import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';
import { Icon } from '../components/ui/Icon';
import type { Material } from '../model/priceList';
import type { Takeoff } from '../model/quote';
import { buildModel, type Model, TOP } from './buildModel';
import { dispose } from './util';

interface Props {
  takeoff: Takeoff;
  material: Material;
  splashHeight: number;
  /** The counter selected in the editor; outlined here too. */
  selectedPieceId?: string | null;
  /** Clicking a counter selects it (null: clicked empty space). Omit for a view-only model. */
  onSelectPiece?: (pieceId: string | null) => void;
  /** Called if WebGL isn't available, so the page can fall back to the plan. */
  onUnavailable?: () => void;
}

/** Camera presets in plain words. Top is a flat (orthographic) plan view; the others are perspective. */
type Preset = 'angled' | 'front' | 'top';
const PRESETS: { id: Preset; label: string; title: string }[] = [
  { id: 'angled', label: 'Angled', title: 'From the front, a little above' },
  { id: 'front', label: 'Front', title: 'Straight on, at counter height' },
  { id: 'top', label: 'Top', title: 'Looking straight down, like the plan' },
];

interface Stage {
  renderer: THREE.WebGLRenderer;
  labelRenderer: CSS2DRenderer;
  scene: THREE.Scene;
  perspective: THREE.PerspectiveCamera;
  orthographic: THREE.OrthographicCamera;
  camera: THREE.PerspectiveCamera | THREE.OrthographicCamera;
  controls: OrbitControls;
  sun: THREE.DirectionalLight;
  model: Model | null;
  fitted: boolean;
}

/** The 3D view of the drawing. Rebuilt from the takeoff on every change; the camera stays where the user left it. */
export default function Counter3D({ takeoff, material, splashHeight, selectedPieceId = null, onSelectPiece, onUnavailable }: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [preset, setPreset] = useState<Preset>('angled');
  const [showDims, setShowDims] = useState(true);
  const [failed, setFailed] = useState(false);
  const selectRef = useRef(onSelectPiece);
  selectRef.current = onSelectPiece;

  useEffect(() => {
    const mount = mountRef.current!;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    } catch {
      setFailed(true);
      onUnavailable?.();
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.domElement.setAttribute('role', 'img');
    renderer.domElement.setAttribute('aria-label', '3D view of the counters. Click a counter to select it, drag to turn, right-drag to pan, scroll to zoom.');
    mount.appendChild(renderer.domElement);

    const labelRenderer = new CSS2DRenderer();
    Object.assign(labelRenderer.domElement.style, { position: 'absolute', inset: '0', pointerEvents: 'none' });
    mount.appendChild(labelRenderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#eeece8');
    const perspective = new THREE.PerspectiveCamera(36, 1, 1, 20000);
    const orthographic = new THREE.OrthographicCamera(-1, 1, 1, -1, -20000, 20000);
    const controls = new OrbitControls(perspective, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = Math.PI / 2 - 0.03;

    scene.add(new THREE.HemisphereLight(0xffffff, 0xb7afa3, 1.5));
    const sun = new THREE.DirectionalLight(0xfff8ef, 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0004;
    scene.add(sun, sun.target);

    const s: Stage = { renderer, labelRenderer, scene, perspective, orthographic, camera: perspective, controls, sun, model: null, fitted: false };
    stage.current = s;

    const resize = () => {
      const { width, height } = mount.getBoundingClientRect();
      renderer.setSize(width, height);
      labelRenderer.setSize(width, height);
      perspective.aspect = width / Math.max(height, 1);
      perspective.updateProjectionMatrix();
      sizeOrthographic(s);
    };
    const observer = new ResizeObserver(resize);
    observer.observe(mount);
    resize();

    // A click (not a drag) on a counter selects it.
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => (down = { x: e.clientX, y: e.clientY });
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 4 || !selectRef.current || !s.model) return;
      const r = renderer.domElement.getBoundingClientRect();
      const pointer = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(pointer, s.camera);
      const hit = ray.intersectObjects(s.model.pieces.map((p) => p.stone))[0];
      selectRef.current((hit?.object.userData.pieceId as string | undefined) ?? null);
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    let frame = 0;
    const loop = () => {
      s.controls.update();
      s.renderer.render(s.scene, s.camera);
      s.labelRenderer.render(s.scene, s.camera);
      frame = requestAnimationFrame(loop);
    };
    loop();

    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      if (s.model) {
        s.scene.remove(s.model.group);
        dispose(s.model.group);
      }
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
      stage.current = null;
    };
    // onUnavailable is only needed once, at start-up
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Rebuild the model whenever the drawing changes.
  useEffect(() => {
    const s = stage.current;
    if (!s) return;
    if (s.model) {
      s.scene.remove(s.model.group);
      dispose(s.model.group);
    }
    const model = buildModel(takeoff, material, splashHeight);
    model.labels.visible = showDims;
    model.pieces.forEach((p) => (p.outline.visible = p.id === selectedPieceId));
    s.scene.add(model.group);
    s.model = model;
    placeSun(s);
    if (!s.fitted && !model.bounds.isEmpty()) {
      applyPreset(s, preset);
      s.fitted = true;
    }
    // Selection and labels have their own effects below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [takeoff, material, splashHeight]);

  useEffect(() => {
    stage.current?.model?.pieces.forEach((p) => (p.outline.visible = p.id === selectedPieceId));
  }, [selectedPieceId]);

  useEffect(() => {
    if (stage.current?.model) stage.current.model.labels.visible = showDims;
  }, [showDims]);

  useEffect(() => {
    if (stage.current?.model) applyPreset(stage.current, preset);
  }, [preset]);

  if (failed)
    return (
      <div className="view-fallback">
        <p>The 3D view needs WebGL, which isn't available in this browser. The 2D plan has everything.</p>
      </div>
    );

  return (
    <div className="view-3d" ref={rootRef}>
      <div ref={mountRef} style={{ position: 'absolute', inset: 0 }} />
      {takeoff.pieces.length === 0 && <p className="view-3d-empty">Add a counter to see it in 3D.</p>}
      <div className="view-3d-tools no-print">
        <div className="segmented" role="radiogroup" aria-label="Camera">
          {PRESETS.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={preset === p.id} title={p.title} className={preset === p.id ? 'active' : ''} onClick={() => setPreset(p.id)}>
              {p.label}
            </button>
          ))}
        </div>
        <button type="button" className="btn" aria-pressed={showDims} onClick={() => setShowDims(!showDims)} title="Show or hide edge lengths">
          {showDims ? 'Hide dimensions' : 'Show dimensions'}
        </button>
        <button
          type="button"
          className="btn"
          title="Back to the start of this view"
          onClick={() => {
            if (stage.current) applyPreset(stage.current, preset);
          }}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn"
          aria-label="Full screen"
          title="Full screen"
          onClick={() => (document.fullscreenElement ? document.exitFullscreen() : rootRef.current?.requestFullscreen())}
        >
          <Icon name="expand" />
        </button>
      </div>
    </div>
  );
}

function sizeOrthographic(s: Stage) {
  const { width, height } = s.renderer.domElement.getBoundingClientRect();
  const aspect = width / Math.max(height, 1);
  const bounds = s.model?.bounds;
  const size = bounds && !bounds.isEmpty() ? bounds.getSize(new THREE.Vector3()) : new THREE.Vector3(120, 40, 60);
  const halfHeight = Math.max(size.z * 0.62, (size.x * 0.58) / aspect, 30);
  s.orthographic.left = -halfHeight * aspect;
  s.orthographic.right = halfHeight * aspect;
  s.orthographic.top = halfHeight;
  s.orthographic.bottom = -halfHeight;
  s.orthographic.updateProjectionMatrix();
}

/** Places the camera for a preset, framing the whole layout. */
function applyPreset(s: Stage, preset: Preset) {
  const bounds = s.model?.bounds;
  if (!bounds || bounds.isEmpty()) return;
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  const camera = preset === 'top' ? s.orthographic : s.perspective;
  s.camera = camera;
  s.controls.object = camera;

  if (preset === 'top') {
    s.orthographic.zoom = 1;
    sizeOrthographic(s);
    s.controls.target.set(center.x, TOP, center.z);
    camera.position.set(center.x, TOP + 600, center.z + 0.01);
  } else {
    const { width, height } = s.renderer.domElement.getBoundingClientRect();
    const aspect = width / Math.max(height, 1);
    const tanHalf = Math.tan(THREE.MathUtils.degToRad(s.perspective.fov / 2));
    const distance = Math.max((Math.max(size.x, 60) * 0.58) / (tanHalf * aspect), (Math.max(size.z, size.y * 1.6, 48) * 0.62) / tanHalf);
    const direction = preset === 'front' ? new THREE.Vector3(0, 0.3, 1).normalize() : new THREE.Vector3(-0.32, 0.6, 1).normalize();
    s.controls.target.set(center.x, preset === 'front' ? TOP * 0.8 : TOP * 0.62, center.z);
    camera.position.copy(s.controls.target).addScaledVector(direction, distance);
  }
  camera.lookAt(s.controls.target);
  s.controls.update();
}

function placeSun(s: Stage) {
  const bounds = s.model?.bounds;
  if (!bounds || bounds.isEmpty()) return;
  const center = bounds.getCenter(new THREE.Vector3());
  const span = Math.max(bounds.getSize(new THREE.Vector3()).length(), 100);
  s.sun.position.set(center.x - span * 0.4, span * 1.2, center.z + span * 0.6);
  s.sun.target.position.copy(center);
  const cam = s.sun.shadow.camera;
  cam.left = cam.bottom = -span;
  cam.right = cam.top = span;
  cam.near = 1;
  cam.far = span * 4;
  cam.updateProjectionMatrix();
}
