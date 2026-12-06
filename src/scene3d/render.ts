                                                                                                                                                                                                    
  
                                                                                                                                                                                                                                                                                                                                                         
















import type { Scene3D, Part, Label, Arrow, Vec3, LabelColor, View, Light, Anim, Track, Emitter, Ease, EmitterKind } from './scene';
import { buildSchedule, SceneLines, EMITTER_PRESETS, matOf } from './scene';
import type { LineReject, SceneItem } from './scene';
import { LABEL_GAP_X, LABEL_MARGIN, labelName, layoutLabels } from './labels';
import type { LabelIn, Rect } from './labels';
import { panAfter, wheelZoom } from './zoom';
import { holdLayout, type Held } from './hold';

                                                                                                 
                                                                                             
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Three = any;

export interface Scene3DDeps {
  THREE: Three;
                                                                                               
  RoomEnvironment?: Three;
}

export interface MountOptions {
  width: number;
  height: number;
  pixelRatio?: number;
                                                                                                
  animate?: boolean;
                                
  interactive?: boolean;
                                                                                             
                                                                   
  zoom?: boolean;
                                                                                     
  names?: boolean;
                                       
  font?: string;
  fontPx?: number;
                                          
  budgetMs?: number;
                                                                              
  swayMs?: number;
     
                                                                                                                                                       
     
  backdrop?: 'light' | 'dark';
     
                                                                  
     
  exposure?: number;
                                                                                                
                                                              
  labelRoom?: boolean;
                                                                                               
                                                                                
  onPick?: (p: PickedPart) => void;
  onDone?: () => void;
                                                                                                 
                                                                                                  
                                                                                              
                                                                             
  shared?: SharedGL;
                                                                                                
                                                                                                      
  reflections?: boolean;
}

                                                                                  
export interface SharedGL {
  renderer: Three;
  dispose(): void;
}

   
                                                                                                                                                                                                                                               
   





const PREVIEW_FILL = 2.0;

                                                                                             
                                                                                                                
                                                 
export const FIT_FILL = 0.8;

   
                                                                                                                                                                                                     
   




export function lightSlots(T: Three, root: Three, s3: Three) {
  const spares: { point: Three[]; sun: Three[] } = { point: [], sun: [] };
  let made = false;
  return {
    makeSpares() {
      if (made) return;
      made = true;
      for (let i = 0; i < 2; i++) {
        const p = new T.PointLight(0xffffff, 0, 0, 0);
        root.add(p);
        spares.point.push(p);
      }
      const d = new T.DirectionalLight(0xffffff, 0);
      s3.add(d, d.target);
      spares.sun.push(d);
    },
    light(l: Light, owner: Three | null): Three {
      const color = new T.Color(l.color ?? '#ffd9a0');
      let light: Three;
      if (l.kind === 'sun') {
        light = spares.sun.shift() ?? new T.DirectionalLight(color, 0);
        light.color.copy(color);
        light.intensity = l.intensity ?? 1;
        const at = l.at ?? [-1, 2, 1];
        light.position.set(at[0], at[1], at[2]);
        if (!light.parent) s3.add(light, light.target);
      } else {
        light = spares.point.shift() ?? new T.PointLight(color, 0, 0, 0);
        light.color.copy(color);
        light.intensity = l.intensity ?? 1;
        light.distance = l.range ?? 0;
        light.decay = 0;
        const at = l.at ?? [0, 0, 0];
        light.position.set(at[0], at[1], at[2]);
        (owner ?? root).add(light);
      }
      return light;
    },
  };
}

function newRenderer(T: Three): Three {
  return new T.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
}

                                                                                                  
                                                      
export function createSharedGL(deps: Scene3DDeps): SharedGL {
  const renderer = newRenderer(deps.THREE);
  return {
    renderer,
    dispose() {
      renderer.dispose();
      renderer.forceContextLoss?.();
      renderer.domElement.remove();
    },
  };
}

export interface PickedPart {
                                    
  part: string;
                                                               
  name: string;
  from: 'pill' | 'model';
}

export interface Scene3DHandle {
                                                                    
  pick(x: number, y: number): PickedPart | null;
                                                                                          
  renderAt(ms: number, turn?: { azimuth?: number; elevation?: number }): void;
                                                                                                 
                                                                                                  
  compile(): Promise<void>;
                                                                                               
                                                                                          
  labelBoxes(): { text: string; pill: Rect; from: { x: number; y: number }; to: { x: number; y: number }; hidden: boolean }[];
                                                                                    
                                                                  
  setNames(on: boolean): void;
  names(): boolean;
                                                 
  modelBox(): Rect;
                                                                        
  project(p: Vec3): { x: number; y: number };
                                                 
  particles(): number;
                                                                            
  doneMs: number;
                                                                           
  animAt: number;
  dispose(): void;
}

export interface StreamHandle extends Scene3DHandle {
                                                                                                
  push(chunk: string): SceneItem[];
                                                                        
  end(): SceneItem[];
  rejects(): LineReject[];
                                                                                    
  firstPartMs(): number | null;
}

export const PILL_COLORS: Record<LabelColor, { stripe: string; fill: string }> = {
  pink: { stripe: '#e7799d', fill: '#fde4ee' },
  green: { stripe: '#4fb37e', fill: '#ddf2e5' },
  blue: { stripe: '#5b8fdc', fill: '#e3ecfc' },
  yellow: { stripe: '#e2b53a', fill: '#fbf0cc' },
  violet: { stripe: '#9a7fe0', fill: '#ece6fb' },
  orange: { stripe: '#ec8a3c', fill: '#fde6d2' },
};
const PILL_ORDER: LabelColor[] = ['pink', 'green', 'blue', 'yellow', 'violet', 'orange'];

export const ARROW_HEX: Record<string, string> = {
  air: '#2f80e4',
  force: '#f08a24',
  heat: '#e4513f',
  flow: '#22a77f',
};

const MAT_DEFAULT: Record<string, string> = {
  metal: '#9aa3ad',
  plastic: '#d5d8de',
  glass: '#cfe3ff',
  emissive: '#ffb347',
};

const D2R = Math.PI / 180;

                                                                                                   
                                                                           
export const FRAME_MS = 1000 / 60;
                                                                                 
export const LOOP_FRAME_MS = 1000 / 30;
                                                                                                 
const FRAME_SLACK_MS = 2;
                                                                                              
                                                               
export const LOOP_REST_MS = 30_000;

const easeOutBack = (t: number) => {
  const c1 = 1.5;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const clamp01 = (t: number) => (t < 0 ? 0 : t > 1 ? 1 : t);
const EASE: Record<Ease, (t: number) => number> = {
  linear: (t) => t,
  in: (t) => t * t * t,
  out: easeOutCubic,
  inOut: easeInOutCubic,
};

                                                                                                 
                                                             
function hash01(a: number, b: number, c: number): number {
  let x = (Math.imul(a | 0, 374761393) + Math.imul(b | 0, 668265263) + Math.imul(c | 0, 2246822519)) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 1274126177);
  x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
}

                                                                                                
                                        
function evalField(keys: Track['keys'], field: 'pos' | 'rot' | 'scale' | 'opacity' | 'glow', t: number, ease: (u: number) => number): number[] | null {
  let a: (typeof keys)[number] | null = null;
  let b: (typeof keys)[number] | null = null;
  for (const k of keys) {
    if (k[field] === undefined) continue;
    if (k.t <= t) a = k;
    else {
      b = k;
      break;
    }
  }
  const val = (k: (typeof keys)[number]) => {
    const v = k[field] as number | Vec3;
                                                                                          
    if (typeof v === 'number') return field === 'scale' ? [v, v, v] : [v];
    return v.slice();
  };
  if (!a && !b) return null;
  if (!a) return val(b!);
  if (!b) return val(a);
  const u = ease(clamp01((t - a.t) / (b.t - a.t)));
  const va = val(a);
  const vb = val(b);
  return va.map((x, i) => x + (vb[i] - x) * u);
}

                                                                                       
function cutStart(T: Three, part: Part, gapDeg: number, view: { azimuth: number; elevation: number }): number {
  const az = view.azimuth * D2R;
  const el = view.elevation * D2R;
  const toCam = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
                                                                                           
  const rot = part.rot ?? [0, 0, 0];
  const q = new T.Quaternion().setFromEuler(new T.Euler(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R));
  toCam.applyQuaternion(q.invert());
  const axis = part.axis ?? 'y';
  if (axis === 'x') toCam.applyAxisAngle(new T.Vector3(0, 0, 1), Math.PI / 2);
  if (axis === 'z') toCam.applyAxisAngle(new T.Vector3(1, 0, 0), -Math.PI / 2);
                                                                                                   
                                                                                                 
                                                      
  let mid: number;
  if (part.shape === 'sphere') mid = Math.atan2(toCam.z, -toCam.x);
  else if (part.shape === 'torus') mid = Math.atan2(toCam.z, toCam.x);
  else mid = Math.atan2(toCam.x, toCam.z);
  return mid / D2R + gapDeg / 2;
}

function makeGeometry(T: Three, part: Part, view: { azimuth: number; elevation: number }): Three {
  let arc = part.arc ?? 360;
  let start = part.arcStart ?? 0;
  if (part.cut) {
    arc = part.cut === 'quarter' ? 270 : 180;
    start = cutStart(T, part, 360 - arc, view);
  }
  const th0 = start * D2R;
  const thL = arc * D2R;
  const open = arc < 360;
  let g: Three;
  switch (part.shape) {
    case 'box': {
      const s = part.size as Vec3;
      g = new T.BoxGeometry(s[0], s[1], s[2]);
      break;
    }
    case 'cylinder': {
      const r = part.r ?? 1;
      g = new T.CylinderGeometry(part.rTop ?? r, r, part.h ?? 1, 56, 1, !!part.hollow || open, th0, thL);
      break;
    }
    case 'cone':
      g = new T.ConeGeometry(part.r ?? 1, part.h ?? 1, 56, 1, !!part.hollow || open, th0, thL);
      break;
    case 'sphere':
      g = new T.SphereGeometry(part.r ?? 1, 48, 28, th0, thL);
      break;
    case 'torus':
      g = new T.TorusGeometry(part.r ?? 1, part.tube ?? 0.2, 20, 72, thL);
      g.rotateZ(th0);
      g.rotateX(Math.PI / 2);
      break;
    case 'lathe': {
      const pts = (part.profile ?? []).map(([r, y]) => new T.Vector2(r, y));
      g = new T.LatheGeometry(pts, 64, th0, thL);
      break;
    }
    case 'extrude': {
      const ol = part.outline ?? [];
      const shape = new T.Shape();
      ol.forEach(([x, y], i) => (i === 0 ? shape.moveTo(x, y) : shape.lineTo(x, y)));
      shape.closePath();
      const depth = part.depth ?? 1;
      const bevel = part.bevel ?? 0;
      g = new T.ExtrudeGeometry(shape, {
        depth,
        bevelEnabled: bevel > 0,
        bevelThickness: bevel,
        bevelSize: bevel,
        bevelSegments: 3,
        curveSegments: 16,
      });
      g.translate(0, 0, -depth / 2);
      break;
    }
    default:
      g = new T.BoxGeometry(1, 1, 1);
  }
  const axis = part.axis ?? 'y';
  if (part.shape !== 'box' && part.shape !== 'extrude') {
    if (axis === 'x') g.rotateZ(-Math.PI / 2);
    if (axis === 'z') g.rotateX(Math.PI / 2);
  }
  g.computeBoundingBox();
  return g;
}

function makeMaterial(T: Three, part: Part, doubleSided: boolean): Three {
  const kind = matOf(part);
  const color = new T.Color(part.color ?? MAT_DEFAULT[kind]);
  const side = doubleSided && !part.inside ? T.DoubleSide : T.FrontSide;
  let m: Three;
  if (kind === 'metal') m = new T.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.48, side });
  else if (kind === 'glass') {
    m = new T.MeshPhysicalMaterial({
      color,
      metalness: 0,
      roughness: 0.06,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      transparent: true,
      opacity: part.opacity ?? 0.3,
      depthWrite: false,
      side: T.DoubleSide,
    });
  } else if (kind === 'emissive') m = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.25, roughness: 0.45, side });
  else m = new T.MeshStandardMaterial({ color, metalness: 0, roughness: 0.5, side });
  if (part.opacity !== undefined && kind !== 'glass') {
    m.transparent = part.opacity < 1;
    m.opacity = part.opacity;
  }
  return m;
}

                                                                                      
                                                                                                
                                                                      
export function pillText(label: Label): string {
  return labelName(label.text, label.on);
}

                                                                                          



export const REST_PILLS = 4;
                                                                                             
                                                                                  
                                                                                      
const PILL_PAPER = 'var(--fill-strong,#fbfaf7)';
const PILL_SHADOW = '0 0 0 0 transparent';
const PILL_SHADOW_HOT = '0 0 0 1px var(--ink-3,rgba(20,22,28,0.3))';
                                              
const DOT_R = 3;

                                                                       
export function arrowColor(a: Arrow): string {
  return ARROW_HEX[a.color ?? 'air'] ?? a.color ?? ARROW_HEX.air;
}

const PARTICLE_VS = `
attribute float aSize;
attribute float aAlpha;
attribute vec3 aColor;
uniform float uScale;
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = min(aSize * uScale / max(-mv.z, 0.001), 320.0);
  gl_Position = projectionMatrix * mv;
  vAlpha = aAlpha;
  vColor = aColor;
}`;
const PARTICLE_FS = `
varying float vAlpha;
varying vec3 vColor;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = length(d) * 2.0;
  if (r > 1.0) discard;
  gl_FragColor = vec4(vColor, vAlpha * (1.0 - smoothstep(0.35, 1.0, r)));
}`;

interface Built {
  part: Part;
                                                           
  slide: Three;
                                                                                      
  pivot: Three;
                                                                                   
  frame: Three;
  copies: Three[];
  materials: Three[];
  baseOpacity: number[];
  baseGlow: number[];
                                                           
  center: Three;
  start: number;
}

                                                                                                
                                      
function createCore(deps: Scene3DDeps, host: HTMLElement, opts: MountOptions, view: Required<View>) {
  const T = deps.THREE;
  const W = Math.max(1, Math.round(opts.width));
  const H = Math.max(1, Math.round(opts.height));
  const fontPx = opts.fontPx ?? 15;
  const font = opts.font ?? "'Wren Hand', 'Patrick Hand', 'Segoe Print', cursive";
  const doc = host.ownerDocument;
  const partMs = 460;

  host.style.position = host.style.position || 'relative';
  host.style.width = `${W}px`;
  host.style.height = `${H}px`;
  const renderer = opts.shared?.renderer ?? newRenderer(T);
  renderer.setPixelRatio(opts.pixelRatio ?? 1);
  renderer.setSize(W, H, false);
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 0.56;
  renderer.shadowMap.enabled = true;
                                                                                     
  renderer.shadowMap.type = T.PCFShadowMap;
  const canvas: HTMLCanvasElement = renderer.domElement;
  canvas.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;`;
  host.appendChild(canvas);

  const SVGNS = 'http://www.w3.org/2000/svg';
  const svg = doc.createElementNS(SVGNS, 'svg');
  svg.setAttribute('width', String(W));
  svg.setAttribute('height', String(H));
  svg.setAttribute('style', 'position:absolute;left:0;top:0;pointer-events:none;overflow:visible');
  host.appendChild(svg);
  const pillLayer = doc.createElement('div');
  pillLayer.style.cssText = `position:absolute;left:0;top:0;width:${W}px;height:${H}px;pointer-events:none;`;
  host.appendChild(pillLayer);

  const s3 = new T.Scene();
  const root = new T.Group();
  s3.add(root);
  let env: Three = null;
                                                                                                                                                              



  let fill: Three = null;
  if (opts.shared || !opts.reflections || !deps.RoomEnvironment) {
    fill = new T.AmbientLight(0xffffff, PREVIEW_FILL);
    s3.add(fill);
  } else {
    const pm = new T.PMREMGenerator(renderer);
    env = pm.fromScene(new deps.RoomEnvironment(), 0.04).texture;
    pm.dispose();
    s3.environment = env;
    if ('environmentIntensity' in s3) s3.environmentIntensity = 0.3;
  }

  const built = new Map<string, Built>();
  const order: Built[] = [];
  const solids: Three[] = [];
  const disposables: Three[] = [];
  const silhouette = new Map<Three, Float32Array>();
  const edgeMat = new T.LineBasicMaterial({ color: 0x1d232b, transparent: true, opacity: 0.42 });
  disposables.push(edgeMat);
  let doneMs = 0;
  let animAt = Infinity;
  let anim: Anim | null = null;

                                                                                      
  const fov = 28;
  const camera = new T.PerspectiveCamera(fov, W / H, 1, 1e7);
  const vfov = fov * D2R;
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * (W / H));
  const fit = { target: new T.Vector3(), dist: 1000, radius: 100, size: 100, minY: 0 };
  const shown = { target: new T.Vector3(), dist: 1000 };
  let fitted = false;

  const rig = new T.Group();
  s3.add(rig);
  const hemi = new T.HemisphereLight(0xffffff, 0x6f6a60, 0.55);
  const key = new T.DirectionalLight(0xffffff, 1.2);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.radius = 4;
  const keyTarget = new T.Object3D();
  key.target = keyTarget;
  const fillL = new T.DirectionalLight(0xfff1dc, 0.75);
  const rim = new T.DirectionalLight(0xffffff, 0.75);
  rig.add(hemi, key, keyTarget, fillL, rim);
  const groundG = new T.PlaneGeometry(1, 1);
  const groundM = new T.ShadowMaterial({ opacity: 0.13 });
                                                                                                 
                                                                                                  
                                                                              
  groundM.onBeforeCompile = (sh: Three) => {
    sh.vertexShader = sh.vertexShader
      .replace('void main() {', 'varying vec2 vPlane;\nvoid main() {')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvPlane = position.xy;');
    sh.fragmentShader = sh.fragmentShader
      .replace('void main() {', 'varying vec2 vPlane;\nvoid main() {')
      .replace('gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );', 'gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) * ( 1.0 - smoothstep( 0.117, 0.183, length( vPlane ) ) ) );');
  };
  disposables.push(groundG, groundM);
  const ground = new T.Mesh(groundG, groundM);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  s3.add(ground);

  function setLighting(mode: 'studio' | 'night' | 'none') {
    const k = mode === 'studio' ? 1 : mode === 'night' ? 0.22 : 0;
    hemi.intensity = 0.55 * k;
    key.intensity = 1.2 * k;
    fillL.intensity = 0.75 * k;
    rim.intensity = 0.75 * (mode === 'night' ? 0.6 : k);
    key.castShadow = k > 0;
    if ('environmentIntensity' in s3) s3.environmentIntensity = 0.3 * (mode === 'studio' ? 1 : mode === 'night' ? 0.25 : 0);
                                                                      
    if (fill) fill.intensity = PREVIEW_FILL * (mode === 'studio' ? 1 : mode === 'night' ? 0.25 : 0);
  }

                                                                                                                                           






  const slots = lightSlots(T, root, s3);
  const makeSpares = slots.makeSpares;
  const sceneLights: { light: Three; spec: Light; base: number }[] = [];
  function addLight(l: Light) {
    const owner = l.kind === 'sun' || !l.on ? null : built.get(l.on)?.frame ?? null;
    const light = slots.light(l, owner);
    sceneLights.push({ light, spec: l, base: l.intensity ?? 1 });
  }

                                                                                            
  function refit() {
    applyParts(Infinity, animT0());
    root.updateMatrixWorld(true);
    const box = new T.Box3();
    let any = false;
    const v = new T.Vector3();
    for (const m of solids) {
      const pts = silhouette.get(m.geometry)!;
      for (let i = 0; i < pts.length; i += 3) {
        v.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(m.matrixWorld);
        box.expandByPoint(v);
        any = true;
      }
    }
    for (const a of arrowObjs) {
      box.expandByPoint(a.from);
      box.expandByPoint(a.to);
    }
    if (!any) return;
                                                                                               
                                                                                        
                                                                                     
    const reach = emitterReach(box);
    for (const p of reach) box.expandByPoint(p);
    const sphere = new T.Sphere();
    box.getBoundingSphere(sphere);
    const size = new T.Vector3();
    box.getSize(size);
    box.getCenter(fit.target);
    fit.radius = Math.max(sphere.radius, 1e-3);
    fit.size = Math.max(size.x, size.y, size.z, 1e-3);
    fit.minY = box.min.y;
                                                                                                   
                                                                                                   
                                                                                         
                                                                                   
                                                                                                  
                                                                                              
                                                                                         
                                  
    const wantW = W * FIT_FILL;
    const wantH = H * FIT_FILL;
    let dist = fit.radius / Math.sin(Math.min(vfov, hfov) / 2);
    const a = view.azimuth * D2R;
    const e = view.elevation * D2R;
    const p = new T.Vector3();
    for (let k = 0; k < 3; k++) {
      camera.position.set(fit.target.x + dist * Math.sin(a) * Math.cos(e), fit.target.y + dist * Math.sin(e), fit.target.z + dist * Math.cos(a) * Math.cos(e));
      camera.lookAt(fit.target);
      camera.updateMatrixWorld(true);
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const m of solids) {
        const pts = silhouette.get(m.geometry)!;
        for (let i = 0; i < pts.length; i += 3) {
          p.set(pts[i], pts[i + 1], pts[i + 2]).applyMatrix4(m.matrixWorld).project(camera);
          x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
        }
      }
      for (const q of [...arrowObjs.flatMap((ar) => [ar.from, ar.to]), ...reach]) {
        p.copy(q).project(camera);
        x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
      }
      const pw = ((x1 - x0) / 2) * W;
      const ph = ((y1 - y0) / 2) * H;
                                                                                                   
                                                                                               
                                                                                                
                                                                  
      const halfH = dist * Math.tan(vfov / 2);
      const right = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 0);
      const up = new T.Vector3().setFromMatrixColumn(camera.matrixWorld, 1);
      fit.target.addScaledVector(right, ((x0 + x1) / 2) * halfH * (W / H)).addScaledVector(up, ((y0 + y1) / 2) * halfH);
      dist *= Math.max(pw / wantW, ph / wantH, 1e-3);
    }
    fit.dist = dist / view.zoom;
    camera.near = fit.dist / 200;
    camera.far = fit.dist * 200;
    camera.updateProjectionMatrix();
    const d = fit.dist;
    key.position.set(-0.6 * d, 0.75 * d, 0.75 * d);
    fillL.position.set(0.45 * d, 0.2 * d, 0.9 * d);
    rim.position.set(0.15 * d, 0.6 * d, -1.0 * d);
    const sc = key.shadow.camera;
    sc.left = -fit.radius * 1.6;
    sc.right = fit.radius * 1.6;
    sc.top = fit.radius * 1.6;
    sc.bottom = -fit.radius * 1.6;
    sc.near = d * 0.1;
    sc.far = d * 3.5;
    sc.updateProjectionMatrix();
    key.shadow.bias = -0.0004;
    key.shadow.normalBias = fit.radius * 0.004;
    ground.scale.set(fit.radius * 6, fit.radius * 6, 1);
    ground.position.set(fit.target.x, fit.minY - fit.size * 0.002, fit.target.z);
    rig.position.copy(fit.target);
    for (const b of order) restCenter.set(b.part.id, b.frame.localToWorld(b.center.clone()));
    if (!fitted) {
      shown.target.copy(fit.target);
      shown.dist = fit.dist;
      fitted = true;
    }
    layouts.clear();
  }
  const restCenter = new Map<string, Three>();

                                                                                                   
                                                                            
  function emitterReach(solid: Three): Three[] {
    if (!emitters.length) return [];
    const sphere = new T.Sphere();
    solid.getBoundingSphere(sphere);
    const cap = Math.max(sphere.radius, 1e-3) * 1.35;
    const out: Three[] = [];
    for (const em of emitters) {
      if (!em.path.length) continue;
      const e = em.spec;
      const pr = em.preset;
      const life = ((e.life ?? pr.life) / 1000) * 0.75;
      const speed = e.speed ?? pr.speed * e.size;
      const grav = e.gravity ?? pr.gravity * e.size;
      const travel = pr.drag > 0 ? (1 - Math.exp(-pr.drag * life)) / pr.drag : life;
      const spread = Math.min(80, e.spread ?? pr.spread) * D2R;
      const half = (e.size * (1 + (e.grow ?? pr.grow) * 0.75)) / 2;
      for (const k of [0, Math.floor(em.path.length / 2), em.path.length - 1]) {
        const { p, d } = em.path[k];
        const tip = p.clone().addScaledVector(d, speed * travel * Math.cos(spread));
        tip.y -= 0.5 * grav * life * life;
        const side = speed * travel * Math.sin(spread) + half;
        for (const q of [p, tip, tip.clone().add(new T.Vector3(side, half, side)), tip.clone().add(new T.Vector3(-side, -half, -side))]) {
          const v = q.clone().sub(sphere.center);
          if (v.length() > cap) v.setLength(cap);
          out.push(v.add(sphere.center));
        }
      }
    }
    return out;
  }

  function addPart(part: Part, start: number) {
    const geom = makeGeometry(T, part, view);
    disposables.push(geom);
    const open = (part.arc ?? 360) < 360 || !!part.cut || !!part.hollow;
    const mat = makeMaterial(T, part, open);
    disposables.push(mat);
    const materials = [mat];
    let insideMat: Three = null;
    if (part.inside && open) {
      insideMat = new T.MeshStandardMaterial({ color: new T.Color(part.inside), metalness: 0.15, roughness: 0.7, side: T.BackSide });
      disposables.push(insideMat);
      materials.push(insideMat);
    }
    const parentFrame = part.parent ? built.get(part.parent)?.frame ?? root : root;
    const pos = part.pos ?? [0, 0, 0];
    const rot = part.rot ?? [0, 0, 0];
    const slide = new T.Group();
    const pivot = new T.Group();
    pivot.position.set(pos[0], pos[1], pos[2]);
    const unpivot = new T.Group();
    unpivot.position.set(-pos[0], -pos[1], -pos[2]);
    parentFrame.add(slide);
    slide.add(pivot);
    pivot.add(unpivot);

    const rp = part.repeat;
    const n1 = rp ? Math.max(1, Math.floor(rp.count)) : 1;
    const n2 = rp?.count2 ? Math.max(1, Math.floor(rp.count2)) : 1;
    const copies: Three[] = [];
    let edges: Three = null;
    const wantEdges = part.edges !== false && matOf(part) !== 'glass' && matOf(part) !== 'emissive' && n1 * n2 <= 48;
    if (wantEdges) {
      edges = new T.EdgesGeometry(geom, 32);
      disposables.push(edges);
    }
    for (let j = 0; j < n2; j++) {
      for (let i = 0; i < n1; i++) {
        const copy = new T.Group();
        copy.rotation.set(rot[0] * D2R, rot[1] * D2R, rot[2] * D2R);
        const off2 = rp?.step2 ?? [0, 0, 0];
        if (rp?.radial) {
          const c = rp.radial.center ?? [0, 0, 0];
          const ring = new T.Group();
          ring.position.set(c[0] + off2[0] * j, c[1] + off2[1] * j, c[2] + off2[2] * j);
          const ang = (i / n1) * Math.PI * 2;
          if (rp.radial.axis === 'x') ring.rotation.x = ang;
          else if (rp.radial.axis === 'y') ring.rotation.y = ang;
          else ring.rotation.z = ang;
          copy.position.set(pos[0] - c[0], pos[1] - c[1], pos[2] - c[2]);
          ring.add(copy);
          unpivot.add(ring);
        } else {
          const st = rp?.step ?? [0, 0, 0];
          copy.position.set(pos[0] + st[0] * i + off2[0] * j, pos[1] + st[1] * i + off2[1] * j, pos[2] + st[2] * i + off2[2] * j);
          unpivot.add(copy);
        }
        const mesh = new T.Mesh(geom, mat);
        mesh.castShadow = matOf(part) !== 'glass' && matOf(part) !== 'emissive';
        mesh.receiveShadow = true;
        mesh.userData.part = part.id;
        solids.push(mesh);
        copy.add(mesh);
        if (insideMat) {
          const inner = new T.Mesh(geom, insideMat);
          inner.receiveShadow = true;
          copy.add(inner);
        }
        if (edges) copy.add(new T.LineSegments(edges, edgeMat));
        copies.push(copy);
      }
    }
    if (!silhouette.has(geom)) {
      const p = geom.attributes.position;
      const step = Math.max(1, Math.floor(p.count / 96));
      const out = new Float32Array(Math.ceil(p.count / step) * 3);
      let k = 0;
      for (let i = 0; i < p.count; i += step) {
        out[k++] = p.getX(i);
        out[k++] = p.getY(i);
        out[k++] = p.getZ(i);
      }
      silhouette.set(geom, out.subarray(0, k));
    }
    const center = new T.Vector3();
    geom.boundingBox.getCenter(center);
    const b: Built = {
      part, slide, pivot, frame: copies[0], copies, materials,
      baseOpacity: materials.map((m: Three) => m.opacity),
      baseGlow: materials.map((m: Three) => m.emissiveIntensity ?? 0),
      center, start,
    };
    built.set(part.id, b);
    order.push(b);
    doneMs = Math.max(doneMs, start + (part.from ? 900 : partMs));
    layouts.clear();
                                                                                                                                                                                                                                                                                             





    compileFirst(slide, () => {
      const late = now() - b.start;
      if (late <= 0) return;
      b.start += late;
      doneMs = Math.max(doneMs, b.start + (part.from ? 900 : partMs));
                                                                             
      for (const p of pills) if (p.label.on === part.id) p.start += late;
      layouts.clear();
    });
  }

                                                                                                   
                                                   
  function compileFirst(obj: Three, ready?: () => void) {
    if (!loopOn || !renderer.compileAsync) return;
    compiling++;
                                                                                                  
                                                                                           
    let done = false;
    const release = () => {
      if (done) return;
      done = true;
      ready?.();
      compiling--;
      wake();
    };
    setTimeout(release, 1500);
    Promise.resolve(renderer.compileAsync(obj, camera, s3))
      .catch(() => {})
      .finally(release);
  }

                     
  const arrowObjs: { shaft: Three; head: Three; group: Three; from: Three; to: Three; start: number }[] = [];
  function addArrow(a: Arrow, start: number) {
    const from = new T.Vector3(...a.from);
    const to = new T.Vector3(...a.to);
    const dir = to.clone().sub(from);
    const len = dir.length();
    dir.normalize();
    const r = a.r ?? Math.max(len * 0.035, fit.size * 0.006);
    const headLen = Math.min(len * 0.45, r * 5.2);
    const color = new T.Color(arrowColor(a));
    const mat = new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.05, transparent: true, opacity: 0.94 });
    const shaftG = new T.CylinderGeometry(r, r, Math.max(len - headLen, 1e-3), 24);
    shaftG.translate(0, (len - headLen) / 2, 0);
    const headG = new T.ConeGeometry(r * 2.5, headLen, 32);
    headG.translate(0, headLen / 2, 0);
    disposables.push(mat, shaftG, headG);
    const group = new T.Group();
    group.position.copy(from);
    group.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), dir);
    const shaft = new T.Mesh(shaftG, mat);
    const head = new T.Mesh(headG, mat);
    head.position.y = len - headLen;
    shaft.castShadow = true;
    head.castShadow = true;
    group.add(shaft, head);
    root.add(group);
    const entry = { shaft, head, group, from, to, start };
    arrowObjs.push(entry);
    doneMs = Math.max(doneMs, start + 620);
                                                                                                             


    compileFirst(group, () => {
      const late = now() - entry.start;
      if (late <= 0) return;
      entry.start += late;
      doneMs = Math.max(doneMs, entry.start + 620);
    });
  }

                    
                                                                                                     
  const leaderW = opts.backdrop === 'dark' ? 1.5 : 1.25;
                                                                                               
                                           
  let hoverPart: string | null = null;
                                                                                   
  const revealed = new Set<number>();
  const pills: { label: Label; el: HTMLDivElement; halo: SVGElement; line: SVGElement; dot: SVGElement; w: number; h: number; start: number; sight: { frame: Three; local: Three }[] }[] = [];
  function addLabel(l: Label, start: number) {
    const i = pills.length;
    const colorName = l.color ?? PILL_ORDER[i % PILL_ORDER.length];
    const el = doc.createElement('div');
    el.textContent = pillText(l);
                                                                                             
                                                                                             
                                                                                                
                                                                    
    el.dataset.color = colorName;
    el.style.cssText = [
      'position:absolute', 'left:0', 'top:0', 'white-space:nowrap',
      `font:400 ${fontPx}px/${fontPx + 2}px ${font}`, 'color:var(--ink,#1d1e22)', `background:${PILL_PAPER}`,
      'border-radius:6px', 'padding:4px 8px',
      `box-shadow:${PILL_SHADOW}`,
      'opacity:0', 'will-change:transform,opacity',
    ].join(';');
    pillLayer.appendChild(el);
    const dark = opts.backdrop === 'dark';
    const halo = doc.createElementNS(SVGNS, 'line');
    halo.setAttribute('stroke', dark ? 'rgba(16,18,22,0.55)' : 'rgba(255,255,255,0.85)');
    halo.setAttribute('stroke-width', '3.5');
    halo.setAttribute('stroke-linecap', 'round');
    const line = doc.createElementNS(SVGNS, 'line');
    line.setAttribute('stroke', dark ? '#ffffff' : '#2b2e35');
    line.setAttribute('stroke-width', String(leaderW));
    line.setAttribute('stroke-linecap', 'round');
    const dot = doc.createElementNS(SVGNS, 'circle');
    dot.setAttribute('r', String(DOT_R));
    dot.setAttribute('fill', '#ffffff');
    dot.setAttribute('stroke', dark ? 'rgba(16,18,22,0.75)' : '#2b2e35');
    dot.setAttribute('stroke-width', '1.25');
    svg.append(halo, line, dot);
                                                                                                
                                                                                                  
                                                                                               
                                                                    
    const b = built.get(l.on)!;
    const sight: { frame: Three; local: Three }[] = [];
    sight.push({ frame: b.frame, local: l.at ? new T.Vector3(...l.at) : b.center.clone() });
    for (const cp of b.copies.slice(1, 24)) sight.push({ frame: cp, local: b.center.clone() });
    const g = b.frame.children[0]?.geometry;
    if (g?.boundingBox) {
      const bb = g.boundingBox;
      const cc = b.center;
      const hx = (bb.max.x - bb.min.x) * 0.4;
      const hy = (bb.max.y - bb.min.y) * 0.4;
      const hz = (bb.max.z - bb.min.z) * 0.4;
      for (const d of [[0, hy, 0], [0, 0, hz], [-hx, 0, 0], [hx, 0, 0], [0, 0, -hz], [0, -hy, 0]]) {
        sight.push({ frame: b.frame, local: new T.Vector3(cc.x + d[0], cc.y + d[1], cc.z + d[2]) });
      }
    }
    const pill = { label: l, el, halo, line, dot, w: el.offsetWidth || pillText(l).length * fontPx * 0.5 + 23, h: el.offsetHeight || fontPx * 1.15 + 6, start, sight };
    pills.push(pill);
    doneMs = Math.max(doneMs, start + 520);
    layouts.clear();
  }

                     
  type EmitterState = {
    spec: Emitter;
    preset: (typeof EMITTER_PRESETS)[EmitterKind];
    points: Three;
    pos: Float32Array;
    size: Float32Array;
    alpha: Float32Array;
    color: Float32Array;
    max: number;
    path: { p: Three; d: Three }[];
    step: number;
    c0: Three;
    c1: Three;
  };
  const emitters: EmitterState[] = [];
  let liveParticles = 0;
  const uScale = { value: (H * (opts.pixelRatio ?? 1)) / (2 * Math.tan(vfov / 2)) };

  function setAnim(a: Anim, at: number) {
    anim = a;
    animAt = at;
    for (const e of a.emitters ?? []) {
      const preset = EMITTER_PRESETS[e.kind];
      const rate = e.rate ?? preset.rate;
      const life = e.life ?? preset.life;
      const max = Math.ceil((rate * life) / 1000) + 2;
      const pos = new Float32Array(max * 3);
      const size = new Float32Array(max);
      const alpha = new Float32Array(max);
      const color = new Float32Array(max * 3);
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.BufferAttribute(pos, 3));
      g.setAttribute('aSize', new T.BufferAttribute(size, 1));
      g.setAttribute('aAlpha', new T.BufferAttribute(alpha, 1));
      g.setAttribute('aColor', new T.BufferAttribute(color, 3));
      g.setDrawRange(0, 0);
      const m = new T.ShaderMaterial({
        uniforms: { uScale },
        vertexShader: PARTICLE_VS,
        fragmentShader: PARTICLE_FS,
        transparent: true,
        depthWrite: false,
        blending: preset.additive ? T.AdditiveBlending : T.NormalBlending,
      });
      disposables.push(g, m);
      const points = new T.Points(g, m);
      points.frustumCulled = false;
      points.renderOrder = preset.additive ? 3 : 2;
      s3.add(points);
      const cs = e.colors ?? preset.colors;
      emitters.push({ spec: e, preset, points, pos, size, alpha, color, max, path: [], step: 40, c0: new T.Color(cs[0]), c1: new T.Color(cs[1]) });
    }
                                                                                                  
                                                                              
    const dur = a.duration;
    const steps = Math.ceil(dur / 40) + 1;
    for (let k = 0; k < steps; k++) {
      applyParts(Infinity, k * 40);
      root.updateMatrixWorld(true);
      for (const em of emitters) {
        const at = em.spec.at ?? [0, 0, 0];
        const kind = em.spec.kind;
        const rises = kind === 'smoke' || kind === 'steam' || kind === 'fire' || kind === 'bubbles';
        const dir = em.spec.dir ?? (rises ? [0, 1, 0] : [0, -1, 0]);
        const owner = em.spec.on ? built.get(em.spec.on)?.frame : null;
        const p = new T.Vector3(...at);
        const d = new T.Vector3(...dir).normalize();
        if (owner) {
          owner.localToWorld(p);
          d.transformDirection(owner.matrixWorld);
        }
        em.path.push({ p, d });
      }
    }
    layouts.clear();
    refit();
  }

  const animT0 = () => 0;

                                                                              
  function animTime(ms: number): number {
    if (!anim || ms < animAt) return 0;
    const t = ms - animAt;
    return anim.loop ? t % anim.duration : Math.min(t, anim.duration);
  }

  function applyParts(ms: number, at: number) {
    for (const b of order) {
      const local = ms - b.start;
                                                                                        
      let sx = 0, sy = 0, sz = 0;
      let fade = 1;
      if (b.part.from) {
        const f = b.part.from;
        const k = 1 - easeInOutCubic(clamp01(local / 900));
        sx = f[0] * k; sy = f[1] * k; sz = f[2] * k;
        fade = clamp01(local / 220);
        b.slide.visible = local >= 0;
      } else {
        const nc = b.copies.length;
        const per = nc > 1 ? Math.min(26, (partMs * 0.9) / nc) : 0;
        b.copies.forEach((c: Three, k: number) => {
          const tk = clamp01((local - k * per) / (partMs * 0.75));
          const s = tk <= 0 ? 0.0001 : easeOutBack(tk);
          c.scale.setScalar(Math.max(0.0001, s));
          c.visible = tk > 0;
        });
      }
                                               
      let px = 0, py = 0, pz = 0, rx = 0, ry = 0, rz = 0, op = 1, gl = 1;
      const sc = [1, 1, 1];
      for (const tr of anim?.tracks ?? []) {
        if (tr.on !== b.part.id) continue;
        const ease = EASE[tr.ease ?? 'inOut'];
        const last = tr.keys[tr.keys.length - 1].t;
        const t = tr.loop && last > 0 ? at % last : at;
        const p = evalField(tr.keys, 'pos', t, ease);
        if (p) { px += p[0]; py += p[1]; pz += p[2]; }
        const r = evalField(tr.keys, 'rot', t, ease);
        if (r) { rx += r[0]; ry += r[1]; rz += r[2]; }
        const s = evalField(tr.keys, 'scale', t, ease);
        if (s) for (let k = 0; k < 3; k++) sc[k] *= s[k];
        const o = evalField(tr.keys, 'opacity', t, ease);
        if (o) op *= o[0];
        const g = evalField(tr.keys, 'glow', t, ease);
        if (g) gl *= g[0];
      }
      b.slide.position.set(sx + px, sy + py, sz + pz);
      if (b.copies.length > 1) {
                                                                                             
                                                                                  
        const base = b.part.rot ?? [0, 0, 0];
        for (const c of b.copies) {
          c.rotation.set((base[0] + rx) * D2R, (base[1] + ry) * D2R, (base[2] + rz) * D2R);
          if (sc[0] !== 1 || sc[1] !== 1 || sc[2] !== 1) c.scale.set(c.scale.x * Math.max(sc[0], 0.0001), c.scale.y * Math.max(sc[1], 0.0001), c.scale.z * Math.max(sc[2], 0.0001));
        }
      } else {
        b.pivot.rotation.set(rx * D2R, ry * D2R, rz * D2R);
        b.pivot.scale.set(Math.max(sc[0], 0.0001), Math.max(sc[1], 0.0001), Math.max(sc[2], 0.0001));
      }
      b.materials.forEach((m: Three, mi: number) => {
        const o = b.baseOpacity[mi] * fade * op;
        m.transparent = o < 1 || matOf(b.part) === 'glass';
        m.opacity = o;
        if (b.baseGlow[mi]) m.emissiveIntensity = b.baseGlow[mi] * gl;
      });
    }
    for (const a of arrowObjs) {
      const local = ms - a.start;
      const g = clamp01(local / 450);
      a.group.visible = local > 0;
      a.shaft.scale.set(1, Math.max(0.0001, easeOutCubic(g)), 1);
      const hk = clamp01((local - 380) / 200);
      a.head.scale.setScalar(Math.max(0.0001, easeOutBack(hk)));
      a.head.visible = hk > 0;
    }
  }

  function applyParticles(ms: number) {
    liveParticles = 0;
    if (!anim) return;
    const playing = ms >= animAt;
    const t = animTime(ms);
    for (const em of emitters) {
      const e = em.spec;
      const pr = em.preset;
      const sz = e.size;
      const rate = e.rate ?? pr.rate;
      const life = e.life ?? pr.life;
      const speed = e.speed ?? pr.speed * sz;
      const spread = (e.spread ?? pr.spread) * D2R;
      const grow = e.grow ?? pr.grow;
      const grav = e.gravity ?? pr.gravity * sz;
      const from = e.from ?? 0;
      const to = Math.min(e.to ?? anim.duration, anim.duration);
      const seed = e.seed ?? 7;
      let n = 0;
      if (playing) {
        const iLo = Math.max(0, Math.ceil(((t - life - from) * rate) / 1000));
        const iHi = Math.floor(((Math.min(t, to) - from) * rate) / 1000);
        for (let i = Math.max(iLo, iHi - em.max + 1); i <= iHi && n < em.max; i++) {
          const te = from + (i * 1000) / rate;
          const age = (t - te) / 1000;
          if (age < 0 || age * 1000 > life) continue;
          const k = Math.min(em.path.length - 1, Math.max(0, Math.round(te / em.step)));
          const src = em.path[k];
                                                        
          const d = src.d;
          const ax = Math.abs(d.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0);
          const u = new T.Vector3().crossVectors(d, ax).normalize();
          const v = new T.Vector3().crossVectors(d, u);
          const cosT = 1 - hash01(seed, i, 1) * (1 - Math.cos(spread));
          const sinT = Math.sqrt(Math.max(0, 1 - cosT * cosT));
          const ph = hash01(seed, i, 2) * Math.PI * 2;
          const vx = d.x * cosT + (u.x * Math.cos(ph) + v.x * Math.sin(ph)) * sinT;
          const vy = d.y * cosT + (u.y * Math.cos(ph) + v.y * Math.sin(ph)) * sinT;
          const vz = d.z * cosT + (u.z * Math.cos(ph) + v.z * Math.sin(ph)) * sinT;
          const sp = speed * (0.7 + 0.6 * hash01(seed, i, 3));
          const drag = pr.drag;
          const travel = drag > 0 ? (1 - Math.exp(-drag * age)) / drag : age;
          const bx = e.box ? (hash01(seed, i, 4) - 0.5) * e.box[0] : 0;
          const by = e.box ? (hash01(seed, i, 5) - 0.5) * e.box[1] : 0;
          const bz = e.box ? (hash01(seed, i, 6) - 0.5) * e.box[2] : 0;
          const f = (age * 1000) / life;
          em.pos[n * 3] = src.p.x + bx + vx * sp * travel;
          em.pos[n * 3 + 1] = src.p.y + by + vy * sp * travel - 0.5 * grav * age * age;
          em.pos[n * 3 + 2] = src.p.z + bz + vz * sp * travel;
          em.size[n] = sz * (1 + grow * f) * (0.8 + 0.4 * hash01(seed, i, 7));
          em.alpha[n] = pr.alpha * clamp01(f / 0.08) * Math.pow(1 - f, 1.3);
          em.color[n * 3] = em.c0.r + (em.c1.r - em.c0.r) * f;
          em.color[n * 3 + 1] = em.c0.g + (em.c1.g - em.c0.g) * f;
          em.color[n * 3 + 2] = em.c0.b + (em.c1.b - em.c0.b) * f;
          n++;
        }
      }
      const g = em.points.geometry;
      g.setDrawRange(0, n);
      for (const name of ['position', 'aSize', 'aAlpha', 'aColor']) g.attributes[name].needsUpdate = true;
      liveParticles += n;
    }
    for (const sl of sceneLights) {
      const fl = sl.spec.flicker ?? 0;
      const tt = ms / 1000;
      const noise = Math.sin(tt * 23.1) * 0.5 + Math.sin(tt * 37.7 + 1.3) * 0.3 + Math.sin(tt * 61.3 + 2.1) * 0.2;
      sl.light.intensity = sl.base * (1 + fl * noise);
    }
  }

                     
  let lastLabels: ReturnType<Scene3DHandle['labelBoxes']> = [];
                                                                                 
  let namesOn = opts.names === true;
  let lastModel: Rect = { x: 0, y: 0, w: 0, h: 0 };
  const raycaster = new T.Raycaster();
                                                                                     
  const inSight = (o: Three) => {
    for (let x = o; x; x = x.parent) if (!x.visible) return false;
    return true;
  };
  const project = (v: Three) => {
    const p = v.clone().project(camera);
    return { x: ((p.x + 1) / 2) * W, y: ((1 - p.y) / 2) * H };
  };

  function seen(i: number): Three | null {
    const own = pills[i].label.on;
    for (const sp of pills[i].sight) {
      if (!inSight(sp.frame)) continue;
      const world = sp.frame.localToWorld(sp.local.clone());
      const dir = world.clone().sub(camera.position);
      const far = dir.length();
      raycaster.set(camera.position, dir.normalize());
      raycaster.far = far + fit.size;
      const hit = raycaster
        .intersectObjects(solids, false)
                                                                                                                                                     

        .find((h: Three) => inSight(h.object) && (h.object.userData.part === own || !(h.object.material.transparent && h.object.material.opacity < 0.6)));
      if (hit && hit.object.userData.part === own) return hit.point.clone();
    }
    return null;
  }

  type Placed = { outs: (ReturnType<typeof layoutLabels>[number] | null)[]; hidden: boolean[]; model: Rect };
  const layouts = new Map<string, Placed>();
                                                                
  const lastSide: ('top' | 'bottom' | undefined)[] = [];

                                                                                                
                                                                
  function layoutNow(): Placed {
    root.updateMatrixWorld(true);
    let mx0 = Infinity, my0 = Infinity, mx1 = -Infinity, my1 = -Infinity;
    const v = new T.Vector3();
    for (const m of solids) {
      if (!inSight(m)) continue;
      const pts: Float32Array = silhouette.get(m.geometry) ?? new Float32Array(0);
      for (let k = 0; k < pts.length; k += 3) {
        v.set(pts[k], pts[k + 1], pts[k + 2]).applyMatrix4(m.matrixWorld).project(camera);
        const sx = ((v.x + 1) / 2) * W;
        const sy = ((1 - v.y) / 2) * H;
        if (sx < mx0) mx0 = sx;
        if (sx > mx1) mx1 = sx;
        if (sy < my0) my0 = sy;
        if (sy > my1) my1 = sy;
      }
    }
    if (!Number.isFinite(mx0)) {
      const c = project(shown.target);
      mx0 = mx1 = c.x;
      my0 = my1 = c.y;
    }
    const model = { x: mx0, y: my0, w: mx1 - mx0, h: my1 - my0 };
    const shownIdx: number[] = [];
    const ins: LabelIn[] = [];
                                                                                             
                                                                                              
                                                  
                                                                                                   
                                                                                  
    const room = (W - 2 * LABEL_MARGIN) * 2 * 0.92;
    let used = 0;
    let rest = 0;
    const named = new Set<string>();
    const fits = pills.map((p, i) => {
      if (named.has(p.label.on)) return false;
      named.add(p.label.on);
      const atRest = namesOn ? REST_PILLS : 0;
      const wanted = rest < atRest || revealed.has(i) || p.label.on === hoverPart;
      if (!wanted) return false;
      if (rest < atRest) rest++;
      if (used + p.w + LABEL_GAP_X > room) return false;
      used += p.w + LABEL_GAP_X;
      return true;
    });
    const hidden = pills.map((p, i) => {
      const world = fits[i] ? seen(i) : null;
      if (world) {
        shownIdx.push(i);
        ins.push({ anchor: project(world), w: p.w, h: p.h, side: p.label.side ?? 'auto', was: lastSide[i] });
      }
      return !world;
    });
    const placed = layoutLabels(ins, model, { w: W, h: H });
    const outs = pills.map((_, i) => {
      const k = shownIdx.indexOf(i);
      return k >= 0 ? placed[k] : null;
    });
    outs.forEach((o, i) => {
      if (o) lastSide[i] = o.side;
    });
    return { outs, hidden, model };
  }

  function paintLabels(ms: number, { outs, hidden }: Placed) {
    lastLabels = [];
    pills.forEach((p, i) => {
      const o = outs[i];
      if (!o) {
        p.el.style.opacity = '0';
        p.halo.setAttribute('opacity', '0');
        p.line.setAttribute('opacity', '0');
        p.dot.setAttribute('opacity', '0');
        lastLabels.push({ text: p.el.textContent ?? '', pill: { x: 0, y: 0, w: 0, h: 0 }, from: { x: 0, y: 0 }, to: { x: 0, y: 0 }, hidden: true });
        return;
      }
      const t = ms - p.start;
      const show = clamp01(t / 200);
      const lead = clamp01((t - 120) / 300);
      p.el.style.opacity = String(show);
      p.el.style.transform = `translate(${o.pill.x.toFixed(1)}px, ${(o.pill.y + (1 - show) * (o.side === 'top' ? -6 : 6)).toFixed(1)}px)`;
      const ex = o.from.x + (o.to.x - o.from.x) * lead;
      const ey = o.from.y + (o.to.y - o.from.y) * lead;
                                                                                                
      const hot = hoverPart !== null && p.label.on === hoverPart;
      p.line.setAttribute('stroke-width', String(hot ? 1.75 : leaderW));
      p.el.style.boxShadow = hot ? PILL_SHADOW_HOT : PILL_SHADOW;
      for (const ln of [p.halo, p.line]) {
        ln.setAttribute('x1', o.from.x.toFixed(1));
        ln.setAttribute('y1', o.from.y.toFixed(1));
        ln.setAttribute('x2', ex.toFixed(1));
        ln.setAttribute('y2', ey.toFixed(1));
        ln.setAttribute('opacity', lead > 0 ? '1' : '0');
      }
      const dk = clamp01((t - 400) / 140);
      p.dot.setAttribute('cx', o.to.x.toFixed(1));
      p.dot.setAttribute('cy', o.to.y.toFixed(1));
      p.dot.setAttribute('opacity', String(dk));
      p.dot.setAttribute('r', (DOT_R * (dk > 0 ? easeOutBack(dk) : 0)).toFixed(2));
      lastLabels.push({ text: p.el.textContent ?? '', pill: o.pill, from: o.from, to: o.to, hidden: hidden[i] });
    });
  }

                              
  let dragAz = 0;
  let dragEl = 0;
                                                                                
  let userZoom = 1;
                                                                                           
  const userPan = new T.Vector3();
  let lastEase = 0;
  let lastDrag = -1e9;

                                                                                              
                                                                                           
                                                                                                             
                                                                                               
  let heldMs = 0;
  let holdAt: number | null = null;
  const turnClock = (ms: number) => ms - heldMs - (holdAt !== null ? Math.max(0, ms - holdAt) : 0);
  const onHold = () => {
    if (holdAt === null) holdAt = now();
  };
  const onFree = () => {
    if (holdAt === null) return;
    heldMs += Math.max(0, now() - holdAt);
    holdAt = null;
    wake();
  };

                                                                                         
                                                                    
  let autoView = '';

  function sway(at: number) {
    const ms = turnClock(at);
    if (view.spin) return (ms / 1000) * view.spin;
    const after = ms - doneMs;
    if (after < 0) return Math.sin(ms / 1600) * 2.5;
    const swayMs = opts.swayMs ?? 9000;
    const fade = 1 - clamp01((after - swayMs + 1500) / 1500);
    return Math.sin(ms / 1600) * 2.5 * fade;
  }

  function cameraAt(ms: number, turn?: { azimuth?: number; elevation?: number }, eased = false) {
    const at = animTime(ms);
    let az = view.azimuth + dragAz + (turn?.azimuth ?? 0) + (turn ? 0 : ms - lastDrag > 2500 ? sway(ms) : 0);
    let el = view.elevation + dragEl + (turn?.elevation ?? 0);
    let zoom = userZoom;
    const cam = anim?.camera;
    if (cam?.keys?.length) {
      const ease = EASE[cam.ease ?? 'inOut'];
      const last = cam.keys[cam.keys.length - 1].t;
      const t = cam.loop && last > 0 ? at % last : at;
      const keys = cam.keys.map((k) => ({ t: k.t, pos: [k.azimuth ?? 0, k.elevation ?? 0, k.zoom ?? 1] as Vec3 }));
      const v = evalField(keys, 'pos', t, ease);
      if (v) {
        az += v[0];
        el += v[1];
        zoom *= v[2];
      }
    }
    el = Math.max(-80, Math.min(85, el));
                                                                          
                                                                                                  
                                                                                                  
                                             
    if (eased) {
      const dt = Math.min(250, Math.max(0, ms - lastEase));
      const k = 1 - Math.exp(-dt / (fit.dist > shown.dist ? 70 : 160));
      shown.target.lerp(fit.target, k);
      shown.dist += (fit.dist - shown.dist) * k;
      lastEase = ms;
    } else {
      shown.target.copy(fit.target);
      shown.dist = fit.dist;
    }
    const target = shown.target.clone().add(userPan);
    if (cam?.follow && built.has(cam.follow)) {
      const b = built.get(cam.follow)!;
      const now = b.frame.localToWorld(b.center.clone());
      const rest = restCenter.get(cam.follow);
      if (rest) target.add(now.sub(rest));
    }
    const dist = shown.dist / zoom;
    const a = az * D2R;
    const e = el * D2R;
    camera.position.set(target.x + dist * Math.sin(a) * Math.cos(e), target.y + dist * Math.sin(e), target.z + dist * Math.cos(a) * Math.cos(e));
    camera.lookAt(target);
    camera.updateMatrixWorld(true);
    rig.rotation.y = a;
    rig.position.copy(target);
    ground.position.x = target.x;
    ground.position.z = target.z;
                                                                                                 
                                                                                                 
                                                                                                 
    const idle = !view.spin && !turn && ms - lastDrag > 2500 ? sway(ms) : 0;
    const step = Math.max(1, dist * 0.02);
    autoView = [
                                                                                              
                                                   
      Math.round((az - idle) / (view.spin ? 0.2 : 5)),
      Math.round(el / 5),
      Math.round(Math.log(zoom) / Math.log(1.02)),
      Math.round(Math.log(Math.max(1, dist)) / Math.log(1.02)),
      Math.round(target.x / step),
      Math.round(target.y / step),
      Math.round(target.z / step),
    ].join(',');
    return `${az.toFixed(1)}|${el.toFixed(1)}|${zoom.toFixed(3)}|${target.x.toFixed(0)},${target.y.toFixed(0)},${target.z.toFixed(0)}|${dist.toFixed(0)}`;
  }

                                                                                                
                                                                                               
                                                                                                
                                                                                               
                                                                                                  
                                                                  
  type Out = NonNullable<Placed['outs'][number]>;
  let held: Held<Out> = null;
  const HOLD_REACH = 220;
  function holdPills(key: string, fresh: Placed): Placed {
    const r = holdLayout(held, key, fresh.outs, HOLD_REACH);
    held = r.held;
    return { ...fresh, outs: r.outs };
  }

  function draw(ms: number, turn?: { azimuth?: number; elevation?: number }, eased = false) {
    const at = animTime(ms);
    applyParts(Infinity, at);
    root.updateMatrixWorld(true);
    const pose = cameraAt(ms, turn, eased);
                                                                                                  
                                                                        
    const moving = !!anim && (anim.tracks?.length ?? 0) > 0 && ms >= animAt;
    const keyStr = moving ? '' : pose;
    let placed = keyStr ? layouts.get(keyStr) : undefined;
    if (!placed) {
      placed = layoutNow();
      if (keyStr) {
        if (layouts.size > 160) layouts.clear();
        layouts.set(keyStr, placed);
      }
    }
                                                                                                  
                                                                                        
    const userView = `${dragAz.toFixed(1)}|${dragEl.toFixed(1)}|${userZoom.toFixed(3)}|${userPan.x.toFixed(0)},${userPan.y.toFixed(0)},${userPan.z.toFixed(0)}|${(turn?.azimuth ?? 0).toFixed(1)},${(turn?.elevation ?? 0).toFixed(1)}|${W}x${H}|${autoView}`;
    placed = holdPills(userView, placed);
    lastModel = { ...placed.model };
    applyParts(ms, at);
    applyParticles(ms);
    root.updateMatrixWorld(true);
    renderer.render(s3, camera);
    paintLabels(ms, placed);
  }

                           
                                                                                                    
                                                                                      
  function pickAt(x: number, y: number): PickedPart | null {
    for (let i = lastLabels.length - 1; i >= 0; i--) {
      const l = lastLabels[i];
      if (l.hidden) continue;
      if (x >= l.pill.x && x <= l.pill.x + l.pill.w && y >= l.pill.y && y <= l.pill.y + l.pill.h) {
        const part = pills[i]?.label.on;
                                                                                                  
        if (part) return { part, name: labelName(pills[i].label.text, part), from: 'pill' };
      }
    }
                                                                                                  
                                                                                             
                                                                                                   
                                                                                          
                                                                                                
                                                                                              
    const faint = (o: Three) => o.material.transparent && o.material.opacity < 0.6;
    const isNamed = (o: Three) => pills.some((p) => p.label.on === o.userData.part);
    let hit: Three = null;
    for (const [dx, dy] of [[0, 0], [3, 0], [-3, 0], [0, 3], [0, -3], [3, 3], [-3, -3], [3, -3], [-3, 3]]) {
      raycaster.setFromCamera(new T.Vector2(((x + dx) / W) * 2 - 1, 1 - ((y + dy) / H) * 2), camera);
      raycaster.far = Infinity;
      const hits = raycaster.intersectObjects(solids, false).filter((h: Three) => inSight(h.object));
      const solid = hits.find((h: Three) => !faint(h.object));
      const glass = hits.find((h: Three) => faint(h.object));
      if (solid && glass && glass.distance < solid.distance && isNamed(glass.object) && !isNamed(solid.object)) hit = glass;
      else hit = solid ?? glass ?? null;
      if (hit) break;
    }
    if (!hit) return null;
    const part = hit.object.userData.part as string;
    const named = pills.find((p) => p.label.on === part);
    return { part, name: named ? labelName(named.label.text, part) : part.replace(/[-_]+/g, ' ').replace(/([a-z])([A-Z0-9])/g, '$1 $2').toLowerCase(), from: 'model' };
  }

                           
  let dragging: { x: number; y: number } | null = null;
  const t0 = performance.now();
  const now = () => performance.now() - t0;
  let raf = 0;
  let doneFired = false;
  let loopOn = false;
                                                                                                 
  let compiling = 0;
  let press: { x: number; y: number; moved: number } | null = null;
  const onDown = (e: PointerEvent) => {
    dragging = { x: e.clientX, y: e.clientY };
    press = { x: e.clientX, y: e.clientY, moved: 0 };
    canvas.setPointerCapture?.(e.pointerId);
    canvas.style.cursor = 'grabbing';
  };
                                                                                        
                                                                                       
  let hoverRead = -1e9;
  const setHover = (part: string | null) => {
    if (part === hoverPart) return;
    hoverPart = part;
    layouts.clear();
    wake();
    if (!loopOn) draw(now(), undefined, true);
  };
  const onLeave = () => setHover(null);
  const onMove = (e: PointerEvent) => {
    if (!dragging) {
      const t = now();
      if (t - hoverRead < 60) return;
      hoverRead = t;
      const r = canvas.getBoundingClientRect();
      setHover(pickAt(e.clientX - r.left, e.clientY - r.top)?.part ?? null);
      return;
    }
    if (press) press.moved = Math.max(press.moved, Math.hypot(e.clientX - press.x, e.clientY - press.y));
    dragAz -= (e.clientX - dragging.x) * 0.45;
    dragEl += (e.clientY - dragging.y) * 0.3;
    dragEl = Math.max(-60, Math.min(60, dragEl));
    dragging = { x: e.clientX, y: e.clientY };
    lastDrag = now();
    wake();
  };
  const onUp = (e: PointerEvent) => {
    dragging = null;
    canvas.style.cursor = 'grab';
                                                                                                                                                                                  



    const p = press;
    press = null;
    if (!p || p.moved > 4 || e.type === 'pointercancel' || !opts.onPick) return;
    const r = canvas.getBoundingClientRect();
    const hit = pickAt(e.clientX - r.left, e.clientY - r.top);
    if (!hit) return;
                                                                         
    const i = pills.findIndex((q) => q.label.on === hit.part);
    if (i >= 0 && !revealed.has(i)) {
      revealed.add(i);
      layouts.clear();
      wake();
    }
    opts.onPick(hit);
  };
                                                                                                
                                                                                                
                                                                       
                                                                                               
                                                                                                
                                              
  const onWheel = (e: WheelEvent) => {
    e.preventDefault();
    const before = userZoom;
    userZoom = wheelZoom(userZoom, e.deltaY, e.ctrlKey);
    if (userZoom !== before) {
                                                                                              
                                                                          
      const r = canvas.getBoundingClientRect();
      const look = shown.target.clone().add(userPan);
      raycaster.setFromCamera(new T.Vector2(((e.clientX - r.left) / W) * 2 - 1, 1 - ((e.clientY - r.top) / H) * 2), camera);
      const facing = new T.Plane().setFromNormalAndCoplanarPoint(camera.getWorldDirection(new T.Vector3()), look);
      const hit = raycaster.ray.intersectPlane(facing, new T.Vector3());
      const next = panAfter([userPan.x, userPan.y, userPan.z], [look.x, look.y, look.z], hit ? [hit.x, hit.y, hit.z] : null, before, userZoom, shown.dist * 0.6);
      userPan.set(next[0], next[1], next[2]);
                                                                                            
      host.dataset.zoom = userZoom.toFixed(2);
    }
    lastDrag = now();
    wake();
  };
  if (opts.interactive) {
    canvas.style.cursor = 'grab';
    canvas.style.touchAction = 'none';
    canvas.addEventListener('pointerdown', onDown);
    canvas.addEventListener('pointermove', onMove);
    canvas.addEventListener('pointerup', onUp);
    canvas.addEventListener('pointercancel', onUp);
    canvas.addEventListener('pointerleave', onLeave);
                                                                                                    
    host.addEventListener('pointerenter', onHold);
    host.addEventListener('pointerleave', onFree);
    if (opts.zoom) canvas.addEventListener('wheel', onWheel, { passive: false });
  }

                   
  const restAt = () => Math.max(doneMs, anim && Number.isFinite(animAt) ? animAt + anim.duration : 0) + (opts.swayMs ?? 9000);
  let streaming = false;
  let lastDrawn = -1e9;
  function frame() {
    raf = 0;
    const ms = now();
                                                                                                  
                                                                                                    
                                                                                                   
                                                                                               
                                                                                  
                                                                                                 
    const active = streaming || ms < restAt() || ms - lastDrag < 3000;
    const looping = !!(view.spin || anim?.loop) && ms - Math.max(restAt(), lastDrag) < LOOP_REST_MS;
    const keep = loopOn && (active || looping);
                                                                                                   
    if (compiling > 0) {
      raf = requestAnimationFrame(frame);
      return;
    }
    if (!keep || ms - lastDrawn >= (active ? FRAME_MS : LOOP_FRAME_MS) - FRAME_SLACK_MS) {
      lastDrawn = ms;
      draw(ms, undefined, true);
      if (!doneFired && ms >= doneMs && !streaming && order.length) {
        doneFired = true;
        opts.onDone?.();
      }
    }
    if (keep) raf = requestAnimationFrame(frame);
  }
  function wake() {
    if (loopOn && !raf) raf = requestAnimationFrame(frame);
  }

  return {
    W, H, partMs, fit, built, order,
    addPart, addLabel, addArrow, addLight, setLighting, setAnim, refit,
    draw, now,
    start() {
      loopOn = !!opts.animate;
      wake();
    },
    setStreaming(on: boolean) {
      if (on) makeSpares();
      streaming = on;
      wake();
    },
    get doneMs() {
      return doneMs;
    },
    get animAt() {
      return animAt;
    },
    handle(): Scene3DHandle {
      return {
        pick: (x: number, y: number) => pickAt(x, y),
        renderAt: (ms, turn) => draw(ms, turn, false),
        compile: async () => {
                                                                                                 
          applyParts(Infinity, animTime(doneMs + 1));
          root.updateMatrixWorld(true);
          await renderer.compileAsync?.(s3, camera);
        },
        labelBoxes: () => lastLabels.map((l) => ({ ...l })),
        setNames: (on: boolean) => {
          if (namesOn === on) return;
          namesOn = on;
          layouts.clear();
          wake();
          if (!loopOn) draw(now(), undefined, true);
        },
        names: () => namesOn,
        modelBox: () => ({ ...lastModel }),
        project: (p: Vec3) => project(new T.Vector3(p[0], p[1], p[2])),
        particles: () => liveParticles,
        get doneMs() {
          return doneMs;
        },
        get animAt() {
          return animAt;
        },
        dispose() {
          loopOn = false;
          if (raf) cancelAnimationFrame(raf);
          raf = 0;
          canvas.removeEventListener('pointerdown', onDown);
          canvas.removeEventListener('pointermove', onMove);
          canvas.removeEventListener('pointerup', onUp);
          canvas.removeEventListener('pointercancel', onUp);
          canvas.removeEventListener('pointerleave', onLeave);
          host.removeEventListener('pointerenter', onHold);
          host.removeEventListener('pointerleave', onFree);
          canvas.removeEventListener('wheel', onWheel);
          for (const d of disposables) d.dispose?.();
          key.shadow.map?.dispose?.();
          if (opts.shared) {
                                                                                                       
            renderer.renderLists?.dispose?.();
          } else {
            env?.dispose?.();
            renderer.dispose();
            renderer.forceContextLoss?.();
          }
          canvas.remove();
          svg.remove();
          pillLayer.remove();
        },
      };
    },
  };
}

function viewOf(v?: View): Required<View> {
  return { azimuth: v?.azimuth ?? -30, elevation: v?.elevation ?? 22, zoom: v?.zoom ?? 1, spin: v?.spin ?? 0 };
}

                                                         
export function mountScene3D(deps: Scene3DDeps, host: HTMLElement, scene: Scene3D, opts: MountOptions): Scene3DHandle {
  const core = createCore(deps, host, opts, viewOf(scene.view));
  const sch = buildSchedule(scene, opts.budgetMs);
  core.setLighting(scene.lighting ?? 'studio');
  scene.parts.forEach((p, i) => core.addPart(p, sch.partStart[i]));
  core.refit();
  (scene.arrows ?? []).forEach((a, i) => core.addArrow(a, sch.arrowStart[i]));
  (scene.labels ?? []).forEach((l, i) => core.addLabel(l, sch.labelStart[i]));
  for (const l of scene.lights ?? []) core.addLight(l);
  core.refit();
  if (scene.anim) {
    const lastIn = Math.max(...scene.parts.map((p, i) => sch.partStart[i] + (p.from ? 900 : sch.partMs)));
    core.setAnim(scene.anim, lastIn + 150);
  }
  const h = core.handle();
  if (opts.animate) core.start();
  else core.draw(0);
  return h;
}

                                                                                               
                                                                                                
                                           
export function streamScene3D(deps: Scene3DDeps, host: HTMLElement, opts: MountOptions & { view?: View }): StreamHandle {
  const lines = new SceneLines();
  let core: ReturnType<typeof createCore> | null = null;
  const t0 = performance.now();
  let lastPartStart = -1e9;
  let lastLabelStart = -1e9;
  let firstPart: number | null = null;
  const pendingLabels: Label[] = [];
  const pendingArrows: Arrow[] = [];
  const ensure = () => {
    if (!core) {
      core = createCore(deps, host, { labelRoom: true, ...opts }, viewOf(lines.scene.view ?? opts.view));
      core.setLighting(lines.scene.lighting ?? 'studio');
      core.setStreaming(true);
      core.start();
    }
    return core;
  };
  const feed = (items: SceneItem[]) => {
    for (const it of items) {
      if ('part' in it) {
        const c = ensure();
        const at = Math.max(c.now(), lastPartStart + 90);
        lastPartStart = at;
        if (firstPart === null) firstPart = performance.now() - t0;
        c.addPart(it.part, at);
        c.refit();
        for (const l of pendingLabels.splice(0)) feed([{ label: l }]);
      } else if ('label' in it) {
        const c = core;
        if (!c) {
          pendingLabels.push(it.label);
          continue;
        }
        const b = c.built.get(it.label.on);
        const arrive = b ? b.start + (b.part.from ? 900 : c.partMs) : c.now();
        const at = Math.max(c.now(), arrive, lastLabelStart + 160);
        lastLabelStart = at;
        c.addLabel(it.label, at);
      } else if ('arrow' in it) {
        if (!core) pendingArrows.push(it.arrow);
        else {
          core.addArrow(it.arrow, core.now());
          core.refit();
        }
      } else if ('light' in it) ensure().addLight(it.light);
      else if ('lighting' in it) core?.setLighting(it.lighting);
    }
  };
  let handle: Scene3DHandle | null = null;
  const h = (): Scene3DHandle => (handle ??= ensure().handle());
  return {
    push(chunk) {
      const items = lines.push(chunk);
      feed(items);
      return items;
    },
    end() {
      const items = lines.end();
      feed(items);
      const c = ensure();
      for (const a of pendingArrows.splice(0)) c.addArrow(a, c.now());
      if (lines.scene.anim) {
        const lastIn = Math.max(c.now(), ...c.order.map((b) => b.start + (b.part.from ? 900 : c.partMs)));
        c.setAnim(lines.scene.anim, lastIn + 150);
      }
      c.setStreaming(false);
      return items;
    },
    rejects: () => lines.rejects.slice(),
    firstPartMs: () => firstPart,
    pick: (x, y) => h().pick(x, y),
    renderAt: (ms, turn) => h().renderAt(ms, turn),
    compile: () => h().compile(),
    labelBoxes: () => h().labelBoxes(),
    setNames: (on) => h().setNames(on),
    names: () => h().names(),
    modelBox: () => h().modelBox(),
    project: (p) => h().project(p),
    particles: () => h().particles(),
    get doneMs() {
      return core?.doneMs ?? 0;
    },
    get animAt() {
      return core?.animAt ?? Infinity;
    },
    dispose: () => h().dispose(),
  };
}
