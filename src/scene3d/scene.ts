                                                                                                                                                                                                                                                                                                                                                    
  
                                                                                                                                       















export const SCENE3D_VERSION = 1;

export type Vec3 = [number, number, number];
export type Vec2 = [number, number];

export type Shape = 'box' | 'cylinder' | 'cone' | 'sphere' | 'torus' | 'lathe' | 'extrude';
export type Material = 'metal' | 'plastic' | 'glass' | 'emissive';
export type Axis = 'x' | 'y' | 'z';
export type LabelColor = 'pink' | 'green' | 'blue' | 'yellow' | 'violet' | 'orange';
export type LabelSide = 'top' | 'bottom' | 'auto';
export type ArrowColor = 'air' | 'force' | 'heat' | 'flow';

                                                                                            
export interface Repeat {
  count: number;
                                                                          
  step?: Vec3;
                                                                       
  radial?: { axis: Axis; center?: Vec3 };
                                                                                       
  count2?: number;
  step2?: Vec3;
}

export interface Part {
  id: string;
  shape: Shape;
                                               
  size?: Vec3;
                                                                                            
  r?: number;
                                                           
  rTop?: number;
                                             
  h?: number;
                                   
  tube?: number;
                                                                        
  profile?: Vec2[];
                                                                  
  outline?: Vec2[];
  depth?: number;
                                   
  bevel?: number;
                                                                      
  axis?: Axis;
                                                                           
  arc?: number;
                                                    
  arcStart?: number;
                                                                                             
  cut?: 'quarter' | 'half';
                                                                      
  hollow?: boolean;
  pos?: Vec3;
  rot?: Vec3;
  mat?: Material;
  color?: string;
                                                             
  inside?: string;
  opacity?: number;
  repeat?: Repeat;
                                                                             
  from?: Vec3;
                                                                              
  parent?: string;
                                                         
  edges?: boolean;
}

export interface Label {
  text: string;
                           
  on: string;
                                                                         
  at?: Vec3;
                                                          
  n?: number;
  color?: LabelColor;
  side?: LabelSide;
}

export interface Arrow {
  from: Vec3;
  to: Vec3;
  color?: ArrowColor | string;
                                                             
  r?: number;
}

export interface View {
                                                                                         
  azimuth?: number;
                                                      
  elevation?: number;
                                                       
  zoom?: number;
                                                                        
  spin?: number;
}

                                                                                   
  
                                                                                                
                                                                                                   
                                                                                                   
                                                                          

export type Ease = 'linear' | 'in' | 'out' | 'inOut';

export interface Key {
  t: number;
  pos?: Vec3;
  rot?: Vec3;
                                                                                                    
  scale?: number | Vec3;
  opacity?: number;
  glow?: number;
}

export interface Track {
  on: string;
  keys: Key[];
  ease?: Ease;
                                                                                       
  loop?: boolean;
}

export interface CameraKey {
  t: number;
                                     
  azimuth?: number;
  elevation?: number;
                                    
  zoom?: number;
}

export interface CameraTrack {
  keys?: CameraKey[];
  ease?: Ease;
                                                                                                 
  follow?: string;
  loop?: boolean;
}

export type EmitterKind = 'fire' | 'smoke' | 'sparks' | 'steam' | 'dust' | 'water' | 'snow' | 'bubbles';

                                                                                                 
                                   
export interface Emitter {
  kind: EmitterKind;
                                                    
  size: number;
                                                                                   
  on?: string;
  at?: Vec3;
                                                                                            
                                                                                         
  dir?: Vec3;
                            
  rate?: number;
                                
  life?: number;
                                    
  speed?: number;
                                                      
  spread?: number;
                                                          
  grow?: number;
                                 
  colors?: [string, string];
                                                     
  gravity?: number;
                                                                        
  box?: Vec3;
                                                       
  from?: number;
  to?: number;
  seed?: number;
}

export interface Light {
  kind: 'point' | 'sun';
  color?: string;
                                                                           
  intensity?: number;
  on?: string;
  at?: Vec3;
                                       
  range?: number;
                                                          
  flicker?: number;
}

export interface Anim {
                          
  duration: number;
  loop?: boolean;
  tracks?: Track[];
  camera?: CameraTrack;
  emitters?: Emitter[];
}

export interface Scene3D {
  v: 1;
  title?: string;
  view?: View;
  parts: Part[];
  labels?: Label[];
  arrows?: Arrow[];
                                                                                              
                                                                                
  lighting?: 'studio' | 'night' | 'none';
  lights?: Light[];
  anim?: Anim;
}

                                                      
export interface Reason {
  path: string;
  code: 'type' | 'range' | 'missing' | 'unknown' | 'limit' | 'ref' | 'dupe' | 'text';
  message: string;
}

export type Validated =
  | { ok: true; scene: Scene3D; meshes: number }
  | { ok: false; count: number; reasons: Reason[] };

export const LIMITS = {
  parts: 160,
                                               
  meshes: 1600,
  repeat: 120,
  repeat2: 20,
  labels: 12,
  arrows: 12,
  points: 64,
  text: 40,
  title: 80,
  id: 32,
                                                                                                 
  span: 1000000,
  lights: 8,
  duration: 30000,
  tracks: 48,
  keys: 32,
  emitters: 10,
  rate: 800,
                                                                      
  particles: 6000,
} as const;

const SHAPES: readonly Shape[] = ['box', 'cylinder', 'cone', 'sphere', 'torus', 'lathe', 'extrude'];
const MATERIALS: readonly Material[] = ['metal', 'plastic', 'glass', 'emissive'];

   
                                                                                                                                                                                   
   
export const MAT_ALIASES: Readonly<Record<string, Material>> = {
  matte: 'plastic', rubber: 'plastic', wood: 'plastic', cloth: 'plastic', fabric: 'plastic', stone: 'plastic',
  rock: 'plastic', skin: 'plastic', paper: 'plastic', ceramic: 'plastic', concrete: 'plastic', leather: 'plastic',
  paint: 'plastic', painted: 'plastic', organic: 'plastic', plant: 'plastic', soil: 'plastic', sand: 'plastic',
  fur: 'plastic', feather: 'plastic', wax: 'plastic', clay: 'plastic', brick: 'plastic', foam: 'plastic',
  steel: 'metal', iron: 'metal', chrome: 'metal', gold: 'metal', silver: 'metal', copper: 'metal', brass: 'metal',
  aluminium: 'metal', aluminum: 'metal', metallic: 'metal',
  water: 'glass', ice: 'glass', crystal: 'glass', liquid: 'glass', transparent: 'glass',
  glow: 'emissive', light: 'emissive', lamp: 'emissive', fire: 'emissive', flame: 'emissive', lava: 'emissive', neon: 'emissive', screen: 'emissive',
};

                                                                                 
export function matOf(p: { mat?: string }): Material {
  const m = (p.mat ?? 'plastic').toLowerCase();
  if ((MATERIALS as readonly string[]).includes(m)) return m as Material;
  return Object.hasOwn(MAT_ALIASES, m) ? MAT_ALIASES[m] : 'plastic';
}
const AXES: readonly Axis[] = ['x', 'y', 'z'];
export const LABEL_COLORS: readonly LabelColor[] = ['pink', 'green', 'blue', 'yellow', 'violet', 'orange'];
const SIDES: readonly LabelSide[] = ['top', 'bottom', 'auto'];
const ARROW_COLORS: readonly ArrowColor[] = ['air', 'force', 'heat', 'flow'];

const PART_KEYS = new Set([
  'id', 'shape', 'size', 'r', 'rTop', 'h', 'tube', 'profile', 'outline', 'depth', 'bevel', 'axis', 'arc',
  'arcStart', 'cut', 'hollow', 'pos', 'rot', 'mat', 'color', 'inside', 'opacity', 'repeat', 'from', 'parent',
  'edges',
]);
const SCENE_KEYS = new Set(['v', 'title', 'view', 'parts', 'labels', 'arrows', 'lighting', 'lights', 'anim']);
const ANIM_KEYS = new Set(['duration', 'loop', 'tracks', 'camera', 'emitters']);
const TRACK_KEYS = new Set(['on', 'keys', 'ease', 'loop']);
const KEY_KEYS = new Set(['t', 'pos', 'rot', 'scale', 'opacity', 'glow']);
const CAM_KEYS = new Set(['keys', 'ease', 'follow', 'loop']);
const CAMKEY_KEYS = new Set(['t', 'azimuth', 'elevation', 'zoom']);
const EMIT_KEYS = new Set(['kind', 'size', 'on', 'at', 'dir', 'rate', 'life', 'speed', 'spread', 'grow', 'colors', 'gravity', 'box', 'from', 'to', 'seed']);
const LIGHT_KEYS = new Set(['kind', 'color', 'intensity', 'on', 'at', 'range', 'flicker']);
const EASES = ['linear', 'in', 'out', 'inOut'] as const;
export const EMITTER_KINDS: readonly EmitterKind[] = ['fire', 'smoke', 'sparks', 'steam', 'dust', 'water', 'snow', 'bubbles'];

                                                                                       
export const EMITTER_PRESETS: Record<EmitterKind, { rate: number; life: number; speed: number; spread: number; grow: number; gravity: number; colors: [string, string]; additive: boolean; alpha: number; drag: number }> = {
  fire: { rate: 160, life: 520, speed: 9, spread: 12, grow: 0.25, gravity: -2, colors: ['#fff3b8', '#ff5a14'], additive: true, alpha: 0.9, drag: 1.5 },
  smoke: { rate: 60, life: 3200, speed: 2.5, spread: 35, grow: 4, gravity: -0.6, colors: ['#e9e6e1', '#8d8a86'], additive: false, alpha: 0.5, drag: 0.9 },
  sparks: { rate: 90, life: 900, speed: 14, spread: 40, grow: 0.1, gravity: 30, colors: ['#fff1a0', '#ff7a20'], additive: true, alpha: 1, drag: 0.4 },
  steam: { rate: 50, life: 2200, speed: 3, spread: 25, grow: 3, gravity: -0.8, colors: ['#ffffff', '#dfe6ea'], additive: false, alpha: 0.35, drag: 1.1 },
  dust: { rate: 40, life: 2600, speed: 1.5, spread: 70, grow: 2.5, gravity: 0.2, colors: ['#cdb894', '#a08a68'], additive: false, alpha: 0.4, drag: 1.4 },
  water: { rate: 200, life: 1200, speed: 18, spread: 6, grow: 0.3, gravity: 40, colors: ['#bfe3ff', '#5aa7e8'], additive: false, alpha: 0.75, drag: 0.1 },
  snow: { rate: 80, life: 5000, speed: 0.6, spread: 60, grow: 0, gravity: 1.2, colors: ['#ffffff', '#eef4ff'], additive: false, alpha: 0.9, drag: 1.8 },
  bubbles: { rate: 30, life: 2400, speed: 2, spread: 20, grow: 0.6, gravity: -3, colors: ['#e6f6ff', '#bfe3ff'], additive: false, alpha: 0.45, drag: 1.2 },
};
const VIEW_KEYS = new Set(['azimuth', 'elevation', 'zoom', 'spin']);
const LABEL_KEYS = new Set(['text', 'on', 'at', 'n', 'color', 'side']);
const ARROW_KEYS = new Set(['from', 'to', 'color', 'r']);
const REPEAT_KEYS = new Set(['count', 'step', 'radial', 'count2', 'step2']);
const RADIAL_KEYS = new Set(['axis', 'center']);

const HEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ID = /^[A-Za-z][A-Za-z0-9_-]*$/;
                                                                                          
// eslint-disable-next-line no-control-regex
const BAD_TEXT = /[\u0000-\u001f\u007f-\u009f‪-‮⁦-⁩]/;

function isObj(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

function isNum(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

                                                                                        
export function validateScene(input: unknown): Validated {
  const reasons: Reason[] = [];
  const bad = (path: string, code: Reason['code'], message: string) => {
    reasons.push({ path, code, message });
  };

  const unknownKeys = (o: Record<string, unknown>, allowed: Set<string>, path: string) => {
    for (const k of Object.keys(o)) if (!allowed.has(k)) bad(`${path}.${k}`, 'unknown', `unknown field "${k}"`);
  };

  const num = (o: Record<string, unknown>, key: string, path: string, min: number, max: number, need = false) => {
    if (!(key in o)) {
      if (need) bad(`${path}.${key}`, 'missing', `needs ${key}`);
      return;
    }
    const v = o[key];
    if (!isNum(v)) bad(`${path}.${key}`, 'type', `${key} must be a finite number`);
    else if (v < min || v > max) bad(`${path}.${key}`, 'range', `${key} must be ${min} to ${max}, got ${v}`);
  };

  const vec = (o: Record<string, unknown>, key: string, path: string, len: 2 | 3, min: number, max: number, need = false) => {
    if (!(key in o)) {
      if (need) bad(`${path}.${key}`, 'missing', `needs ${key}`);
      return;
    }
    const v = o[key];
    if (!Array.isArray(v) || v.length !== len) {
      bad(`${path}.${key}`, 'type', `${key} must be ${len} numbers`);
      return;
    }
    v.forEach((c, i) => {
      if (!isNum(c)) bad(`${path}.${key}[${i}]`, 'type', 'must be a finite number');
      else if (c < min || c > max) bad(`${path}.${key}[${i}]`, 'range', `must be ${min} to ${max}, got ${c}`);
    });
  };

  const word = <T extends string>(o: Record<string, unknown>, key: string, path: string, allowed: readonly T[], need = false) => {
    if (!(key in o)) {
      if (need) bad(`${path}.${key}`, 'missing', `needs ${key}`);
      return;
    }
    const v = o[key];
    if (typeof v !== 'string' || !(allowed as readonly string[]).includes(v)) {
      bad(`${path}.${key}`, 'type', `${key} must be one of ${allowed.join(', ')}`);
    }
  };

  const color = (o: Record<string, unknown>, key: string, path: string) => {
    if (!(key in o)) return;
    const v = o[key];
    if (typeof v !== 'string' || !HEX.test(v)) bad(`${path}.${key}`, 'type', `${key} must be #rgb or #rrggbb`);
  };

  const text = (o: Record<string, unknown>, key: string, path: string, max: number, need = false) => {
    if (!(key in o)) {
      if (need) bad(`${path}.${key}`, 'missing', `needs ${key}`);
      return;
    }
    const v = o[key];
    if (typeof v !== 'string') bad(`${path}.${key}`, 'type', `${key} must be text`);
    else if (v.trim().length === 0) bad(`${path}.${key}`, 'text', `${key} is empty`);
    else if ([...v].length > max) bad(`${path}.${key}`, 'limit', `${key} is over ${max} characters`);
    else if (BAD_TEXT.test(v)) bad(`${path}.${key}`, 'text', `${key} holds a control character`);
  };

  const S = LIMITS.span;

  if (!isObj(input)) {
    bad('scene', 'type', 'a scene must be an object');
    return { ok: false, count: reasons.length, reasons };
  }
  unknownKeys(input, SCENE_KEYS, 'scene');
  if (input.v !== SCENE3D_VERSION) bad('scene.v', 'type', `v must be ${SCENE3D_VERSION}`);
  text(input, 'title', 'scene', LIMITS.title);

  if ('view' in input) {
    const view = input.view;
    if (!isObj(view)) bad('scene.view', 'type', 'view must be an object');
    else {
      unknownKeys(view, VIEW_KEYS, 'scene.view');
      num(view, 'azimuth', 'scene.view', -360, 360);
      num(view, 'elevation', 'scene.view', -80, 85);
      num(view, 'zoom', 'scene.view', 0.3, 4);
      num(view, 'spin', 'scene.view', -90, 90);
    }
  }

  const ids = new Set<string>();
  let meshes = 0;
  const parts = input.parts;
  if (!Array.isArray(parts)) bad('scene.parts', 'missing', 'parts must be a list');
  else if (parts.length === 0) bad('scene.parts', 'missing', 'a scene needs at least one part');
  else if (parts.length > LIMITS.parts) bad('scene.parts', 'limit', `at most ${LIMITS.parts} parts, got ${parts.length}`);
  else {
    parts.forEach((p, i) => {
      const path = `parts[${i}]`;
      if (!isObj(p)) {
        bad(path, 'type', 'a part must be an object');
        return;
      }
      unknownKeys(p, PART_KEYS, path);
      const id = p.id;
      if (typeof id !== 'string' || !ID.test(id) || id.length > LIMITS.id) {
        bad(`${path}.id`, 'type', `id must be a letter then letters, digits, - or _, at most ${LIMITS.id}`);
      } else if (ids.has(id)) bad(`${path}.id`, 'dupe', `id "${id}" is used twice`);
      word(p, 'shape', path, SHAPES, true);
      if ('mat' in p && (typeof p.mat !== 'string' || !((MATERIALS as readonly string[]).includes(p.mat.toLowerCase()) || Object.hasOwn(MAT_ALIASES, p.mat.toLowerCase())))) {
        bad(`${path}.mat`, 'type', `mat must be one of ${MATERIALS.join(', ')}`);
      }
      word(p, 'axis', path, AXES);
      color(p, 'color', path);
      color(p, 'inside', path);
      num(p, 'opacity', path, 0.05, 1);
      num(p, 'arc', path, 1, 360);
      num(p, 'arcStart', path, -360, 360);
      if ('cut' in p && p.cut !== 'quarter' && p.cut !== 'half') bad(`${path}.cut`, 'type', 'cut must be quarter or half');
      if ('hollow' in p && typeof p.hollow !== 'boolean') bad(`${path}.hollow`, 'type', 'hollow must be true or false');
      if ('edges' in p && typeof p.edges !== 'boolean') bad(`${path}.edges`, 'type', 'edges must be true or false');
      vec(p, 'pos', path, 3, -S, S);
      vec(p, 'rot', path, 3, -720, 720);
      vec(p, 'from', path, 3, -S, S);

      const shape = p.shape;
      if (shape === 'box') vec(p, 'size', path, 3, 0.01, S, true);
      if (shape === 'cylinder') {
        num(p, 'r', path, 0, S, true);
        num(p, 'rTop', path, 0, S);
        num(p, 'h', path, 0.01, S, true);
        if (p.r === 0 && (p.rTop === undefined || p.rTop === 0)) bad(`${path}.r`, 'range', 'a cylinder needs a radius above 0 at one end');
      }
      if (shape === 'cone') {
        num(p, 'r', path, 0.01, S, true);
        num(p, 'h', path, 0.01, S, true);
      }
      if (shape === 'sphere') num(p, 'r', path, 0.01, S, true);
      if (shape === 'torus') {
        num(p, 'r', path, 0.01, S, true);
        num(p, 'tube', path, 0.01, S, true);
      }
      if (shape === 'lathe') {
        const pr = p.profile;
        if (!Array.isArray(pr) || pr.length < 2 || pr.length > LIMITS.points) {
          bad(`${path}.profile`, 'type', `profile must be 2 to ${LIMITS.points} [radius, y] points`);
        } else {
          pr.forEach((pt, k) => {
            if (!Array.isArray(pt) || pt.length !== 2 || !isNum(pt[0]) || !isNum(pt[1])) {
              bad(`${path}.profile[${k}]`, 'type', 'must be [radius, y]');
            } else if (pt[0] < 0 || pt[0] > S || Math.abs(pt[1]) > S) bad(`${path}.profile[${k}]`, 'range', 'radius 0 or more, inside the span');
          });
        }
      }
      if (shape === 'extrude') {
        const ol = p.outline;
        if (!Array.isArray(ol) || ol.length < 3 || ol.length > LIMITS.points) {
          bad(`${path}.outline`, 'type', `outline must be 3 to ${LIMITS.points} [x, y] points`);
        } else {
          ol.forEach((pt, k) => {
            if (!Array.isArray(pt) || pt.length !== 2 || !isNum(pt[0]) || !isNum(pt[1])) bad(`${path}.outline[${k}]`, 'type', 'must be [x, y]');
            else if (Math.abs(pt[0]) > S || Math.abs(pt[1]) > S) bad(`${path}.outline[${k}]`, 'range', 'inside the span');
          });
        }
        num(p, 'depth', path, 0.01, S, true);
        num(p, 'bevel', path, 0, S);
      }

      if ('parent' in p) {
        if (typeof p.parent !== 'string' || !ids.has(p.parent)) {
          bad(`${path}.parent`, 'ref', 'parent must be the id of an earlier part');
        }
      }

      let copies = 1;
      if ('repeat' in p) {
        const rp = p.repeat;
        if (!isObj(rp)) bad(`${path}.repeat`, 'type', 'repeat must be an object');
        else {
          unknownKeys(rp, REPEAT_KEYS, `${path}.repeat`);
          num(rp, 'count', `${path}.repeat`, 1, LIMITS.repeat, true);
          num(rp, 'count2', `${path}.repeat`, 1, LIMITS.repeat2);
          if (isNum(rp.count) && !Number.isInteger(rp.count)) bad(`${path}.repeat.count`, 'type', 'count must be a whole number');
          if (isNum(rp.count2) && !Number.isInteger(rp.count2)) bad(`${path}.repeat.count2`, 'type', 'count2 must be a whole number');
          vec(rp, 'step', `${path}.repeat`, 3, -S, S);
          vec(rp, 'step2', `${path}.repeat`, 3, -S, S);
          if ('radial' in rp) {
            const rd = rp.radial;
            if (!isObj(rd)) bad(`${path}.repeat.radial`, 'type', 'radial must be an object');
            else {
              unknownKeys(rd, RADIAL_KEYS, `${path}.repeat.radial`);
              word(rd, 'axis', `${path}.repeat.radial`, AXES, true);
              vec(rd, 'center', `${path}.repeat.radial`, 3, -S, S);
            }
          } else if (!('step' in rp) && isNum(rp.count) && rp.count > 1) {
            bad(`${path}.repeat.step`, 'missing', 'a row of copies needs step (or radial for a ring)');
          }
          if (isNum(rp.count2) && rp.count2 > 1 && !('step2' in rp)) bad(`${path}.repeat.step2`, 'missing', 'count2 needs step2');
          copies = (isNum(rp.count) ? Math.max(1, Math.floor(rp.count)) : 1) * (isNum(rp.count2) ? Math.max(1, Math.floor(rp.count2)) : 1);
        }
      }
      meshes += copies;
      if (typeof id === 'string' && ID.test(id)) ids.add(id);
    });
    if (meshes > LIMITS.meshes) bad('scene.parts', 'limit', `at most ${LIMITS.meshes} meshes after repeats, got ${meshes}`);
  }

  if ('labels' in input) {
    const labels = input.labels;
    if (!Array.isArray(labels)) bad('scene.labels', 'type', 'labels must be a list');
    else if (labels.length > LIMITS.labels) bad('scene.labels', 'limit', `at most ${LIMITS.labels} labels, got ${labels.length}`);
    else {
      labels.forEach((l, i) => {
        const path = `labels[${i}]`;
        if (!isObj(l)) {
          bad(path, 'type', 'a label must be an object');
          return;
        }
        unknownKeys(l, LABEL_KEYS, path);
        text(l, 'text', path, LIMITS.text, true);
        if (!('on' in l)) bad(`${path}.on`, 'missing', 'a label names a part with on');
        else if (typeof l.on !== 'string' || !ids.has(l.on)) bad(`${path}.on`, 'ref', 'on must be the id of a part');
        vec(l, 'at', path, 3, -S, S);
        num(l, 'n', path, 0, 99);
        if (isNum(l.n) && !Number.isInteger(l.n)) bad(`${path}.n`, 'type', 'n must be a whole number');
        word(l, 'color', path, LABEL_COLORS);
        word(l, 'side', path, SIDES);
      });
    }
  }

  if ('arrows' in input) {
    const arrows = input.arrows;
    if (!Array.isArray(arrows)) bad('scene.arrows', 'type', 'arrows must be a list');
    else if (arrows.length > LIMITS.arrows) bad('scene.arrows', 'limit', `at most ${LIMITS.arrows} arrows, got ${arrows.length}`);
    else {
      arrows.forEach((a, i) => {
        const path = `arrows[${i}]`;
        if (!isObj(a)) {
          bad(path, 'type', 'an arrow must be an object');
          return;
        }
        unknownKeys(a, ARROW_KEYS, path);
        vec(a, 'from', path, 3, -S, S, true);
        vec(a, 'to', path, 3, -S, S, true);
        num(a, 'r', path, 0.01, S);
        if ('color' in a) {
          const c = a.color;
          if (typeof c !== 'string' || (!(ARROW_COLORS as readonly string[]).includes(c) && !HEX.test(c))) {
            bad(`${path}.color`, 'type', `color must be ${ARROW_COLORS.join(', ')} or #rrggbb`);
          }
        }
        const f = a.from;
        const t = a.to;
        if (Array.isArray(f) && Array.isArray(t) && f.length === 3 && t.length === 3 && f.every(isNum) && t.every(isNum)) {
          const len = Math.hypot(t[0] - f[0], t[1] - f[1], t[2] - f[2]);
          if (len < 0.01) bad(`${path}.to`, 'range', 'an arrow needs from and to apart');
        }
      });
    }
  }

  if ('lighting' in input && input.lighting !== 'studio' && input.lighting !== 'night' && input.lighting !== 'none') {
    bad('scene.lighting', 'type', 'lighting must be studio, night or none');
  }

  if ('lights' in input) {
    const lights = input.lights;
    if (!Array.isArray(lights)) bad('scene.lights', 'type', 'lights must be a list');
    else if (lights.length > LIMITS.lights) bad('scene.lights', 'limit', `at most ${LIMITS.lights} lights, got ${lights.length}`);
    else {
      lights.forEach((l, i) => {
        const path = `lights[${i}]`;
        if (!isObj(l)) return bad(path, 'type', 'a light must be an object');
        unknownKeys(l, LIGHT_KEYS, path);
        if (l.kind !== 'point' && l.kind !== 'sun') bad(`${path}.kind`, 'type', 'kind must be point or sun');
        color(l, 'color', path);
        num(l, 'intensity', path, 0, l.kind === 'sun' ? 10 : 100);
        num(l, 'range', path, 0, S);
        num(l, 'flicker', path, 0, 1);
        vec(l, 'at', path, 3, -S, S);
        if ('on' in l && (typeof l.on !== 'string' || !ids.has(l.on))) bad(`${path}.on`, 'ref', 'on must be the id of a part');
      });
    }
  }

  if ('anim' in input) {
    const an = input.anim;
    if (!isObj(an)) bad('scene.anim', 'type', 'anim must be an object');
    else {
      unknownKeys(an, ANIM_KEYS, 'scene.anim');
      num(an, 'duration', 'scene.anim', 100, LIMITS.duration, true);
      if ('loop' in an && typeof an.loop !== 'boolean') bad('scene.anim.loop', 'type', 'loop must be true or false');
      const dur = isNum(an.duration) ? an.duration : LIMITS.duration;
      const keysOk = (keys: unknown, path: string, allowed: Set<string>, each: (k: Record<string, unknown>, p: string) => void) => {
        if (!Array.isArray(keys) || keys.length === 0 || keys.length > LIMITS.keys) {
          bad(path, 'type', `keys must be 1 to ${LIMITS.keys}`);
          return;
        }
        let last = -1;
        keys.forEach((k, j) => {
          const p = `${path}[${j}]`;
          if (!isObj(k)) return bad(p, 'type', 'a key must be an object');
          unknownKeys(k, allowed, p);
                                                                                                     
                                                                                          
                                                                                                    
          num(k, 't', p, 0, LIMITS.duration, true);
          if (isNum(k.t)) {
            if (k.t <= last) bad(`${p}.t`, 'range', 'keys must come in time order, each later than the last');
            last = k.t;
          }
          each(k, p);
        });
      };
      if ('tracks' in an) {
        const tracks = an.tracks;
        if (!Array.isArray(tracks)) bad('scene.anim.tracks', 'type', 'tracks must be a list');
        else if (tracks.length > LIMITS.tracks) bad('scene.anim.tracks', 'limit', `at most ${LIMITS.tracks} tracks`);
        else tracks.forEach((tr, i) => {
          const path = `anim.tracks[${i}]`;
          if (!isObj(tr)) return bad(path, 'type', 'a track must be an object');
          unknownKeys(tr, TRACK_KEYS, path);
          if (typeof tr.on !== 'string' || !ids.has(tr.on)) bad(`${path}.on`, 'ref', 'on must be the id of a part');
          word(tr, 'ease', path, EASES);
          if ('loop' in tr && typeof tr.loop !== 'boolean') bad(`${path}.loop`, 'type', 'loop must be true or false');
          keysOk(tr.keys, `${path}.keys`, KEY_KEYS, (k, p) => {
            vec(k, 'pos', p, 3, -S, S);
            vec(k, 'rot', p, 3, -36000, 36000);
            if (Array.isArray(k.scale)) vec(k, 'scale', p, 3, 0, 100);
            else num(k, 'scale', p, 0, 100);
            num(k, 'opacity', p, 0, 1);
            num(k, 'glow', p, 0, 20);
          });
        });
      }
      if ('camera' in an) {
        const cam = an.camera;
        if (!isObj(cam)) bad('scene.anim.camera', 'type', 'camera must be an object');
        else {
          unknownKeys(cam, CAM_KEYS, 'anim.camera');
          word(cam, 'ease', 'anim.camera', EASES);
          if ('follow' in cam && (typeof cam.follow !== 'string' || !ids.has(cam.follow))) bad('anim.camera.follow', 'ref', 'follow must be the id of a part');
          if ('keys' in cam) {
            keysOk(cam.keys, 'anim.camera.keys', CAMKEY_KEYS, (k, p) => {
              num(k, 'azimuth', p, -3600, 3600);
              num(k, 'elevation', p, -160, 160);
              num(k, 'zoom', p, 0.1, 10);
            });
          }
        }
      }
      if ('emitters' in an) {
        const ems = an.emitters;
        if (!Array.isArray(ems)) bad('scene.anim.emitters', 'type', 'emitters must be a list');
        else if (ems.length > LIMITS.emitters) bad('scene.anim.emitters', 'limit', `at most ${LIMITS.emitters} emitters`);
        else {
          let live = 0;
          ems.forEach((e, i) => {
            const path = `anim.emitters[${i}]`;
            if (!isObj(e)) return bad(path, 'type', 'an emitter must be an object');
            unknownKeys(e, EMIT_KEYS, path);
            word(e, 'kind', path, EMITTER_KINDS, true);
            num(e, 'size', path, 0.01, S, true);
            num(e, 'rate', path, 1, LIMITS.rate);
            num(e, 'life', path, 50, 8000);
            num(e, 'speed', path, 0, S * 10);
            num(e, 'spread', path, 0, 180);
            num(e, 'grow', path, 0, 50);
            num(e, 'gravity', path, -S * 10, S * 10);
            num(e, 'from', path, 0, dur);
            num(e, 'to', path, 0, dur);
            num(e, 'seed', path, 0, 1e9);
            vec(e, 'at', path, 3, -S, S);
            vec(e, 'dir', path, 3, -S, S);
            vec(e, 'box', path, 3, 0, S);
            if ('on' in e && (typeof e.on !== 'string' || !ids.has(e.on))) bad(`${path}.on`, 'ref', 'on must be the id of a part');
            if ('colors' in e) {
              const c = e.colors;
              if (!Array.isArray(c) || c.length !== 2 || !c.every((x) => typeof x === 'string' && HEX.test(x))) bad(`${path}.colors`, 'type', 'colors must be two #rrggbb');
            }
            const preset = typeof e.kind === 'string' ? EMITTER_PRESETS[e.kind as EmitterKind] : undefined;
            if (preset) live += ((isNum(e.rate) ? e.rate : preset.rate) * (isNum(e.life) ? e.life : preset.life)) / 1000;
          });
          if (live > LIMITS.particles) bad('scene.anim.emitters', 'limit', `at most ${LIMITS.particles} live particles, these make ${Math.round(live)}`);
        }
      }
    }
  }

  if (reasons.length) return { ok: false, count: reasons.length, reasons };
  return { ok: true, scene: input as unknown as Scene3D, meshes };
}

                                                                                                    
export function parseScene(text: string): Validated {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  if (trimmed.length > 200000) {
    return { ok: false, count: 1, reasons: [{ path: 'scene', code: 'limit', message: 'scene text is over 200000 characters' }] };
  }
  let data: unknown;
  try {
    data = JSON.parse(trimmed);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    return { ok: false, count: 1, reasons: [{ path: 'scene', code: 'type', message: `not JSON: ${message.slice(0, 120)}` }] };
  }
  return validateScene(data);
}

                                                                                                
                                                                             
export function buildSchedule(scene: Scene3D, budgetMs = 2600): { partStart: number[]; partMs: number; labelStart: number[]; arrowStart: number[]; doneMs: number } {
  const n = scene.parts.length;
  const partMs = 460;
  const step = n > 1 ? Math.max(90, Math.min(420, (budgetMs - partMs) / (n - 1))) : 0;
  const partStart = scene.parts.map((_, i) => Math.round(i * step));
  const lastPart = n ? Math.max(...scene.parts.map((p, i) => partStart[i] + (p.from ? 900 : partMs))) : 0;
  const index = new Map(scene.parts.map((p, i) => [p.id, i]));
                                                                                                  
                            
  let cursor = 0;
  const labelStart = (scene.labels ?? []).map((l) => {
    const part = index.get(l.on) ?? 0;
    const arrive = scene.parts[part]?.from ? 900 : partMs;
    const t = Math.max(partStart[part] + arrive, cursor);
    cursor = t + 160;
    return Math.round(t);
  });
  const arrowStart = (scene.arrows ?? []).map((_, i) => Math.round(lastPart + i * 180));
  const ends = [lastPart, ...labelStart.map((t) => t + 520), ...arrowStart.map((t) => t + 620)];
  return { partStart, partMs, labelStart, arrowStart, doneMs: Math.max(0, ...ends) };
}

                                                                    
  
                                                                                                
                                       
                                                                      
                                                                      
                                                                                                  
                                                                                                  
                                                                                            
                                                       

export type SceneItem =
  | { title: string }
  | { view: View }
  | { lighting: 'studio' | 'night' | 'none' }
  | { part: Part }
  | { label: Label }
  | { arrow: Arrow }
  | { light: Light }
  | { anim: { duration: number; loop?: boolean } }
  | { track: Track }
  | { camera: CameraTrack }
  | { emitter: Emitter };

export interface LineReject {
  line: number;
  reasons: Reason[];
}

const ITEM_KEYS = ['title', 'view', 'lighting', 'part', 'label', 'arrow', 'light', 'anim', 'track', 'camera', 'emitter'];

export class SceneLines {
  readonly scene: Scene3D = { v: 1, parts: [] };
  readonly rejects: LineReject[] = [];
  private buf = '';
  private lineNo = 0;
  private motion: { line: number; item: SceneItem }[] = [];
  private animHead: { duration: number; loop?: boolean } | null = null;
  private ended = false;

                                                                                             
  push(chunk: string): SceneItem[] {
    if (this.ended) return [];
    this.buf += chunk;
    if (this.buf.length > 400000) {
      this.rejects.push({ line: this.lineNo + 1, reasons: [{ path: 'stream', code: 'limit', message: 'stream is over 400000 characters' }] });
      this.buf = '';
      this.ended = true;
      return [];
    }
    const out: SceneItem[] = [];
    let nl: number;
    while ((nl = this.buf.indexOf('\n')) >= 0) {
      const line = this.buf.slice(0, nl);
      this.buf = this.buf.slice(nl + 1);
      const it = this.take(line);
      if (it) out.push(it);
    }
    return out;
  }

                                                                                                
  end(): SceneItem[] {
    if (this.ended) return [];
    const out: SceneItem[] = [];
    if (this.buf.trim()) {
      const it = this.take(this.buf);
      if (it) out.push(it);
    }
    this.buf = '';
    this.ended = true;
    if (this.motion.length || this.animHead) {
      const duration = this.animHead?.duration ?? 6000;
      const anim: Anim = { duration, ...(this.animHead?.loop !== undefined ? { loop: this.animHead.loop } : {}) };
      const head = validateScene({ v: 1, parts: this.scene.parts, anim });
      if (!head.ok) {
        this.rejects.push({ line: 0, reasons: head.reasons });
        return out;
      }
      for (const { line, item } of this.motion) {
        const trial: Anim = { ...anim };
        if ('track' in item) trial.tracks = [item.track];
        if ('camera' in item) trial.camera = item.camera;
        if ('emitter' in item) trial.emitters = [...(anim.emitters ?? []), item.emitter];
        const r = validateScene({ v: 1, parts: this.scene.parts, anim: trial });
        if (!r.ok) {
          this.rejects.push({ line, reasons: r.reasons });
          continue;
        }
        if ('track' in item) anim.tracks = [...(anim.tracks ?? []), item.track];
        if ('camera' in item) anim.camera = item.camera;
        if ('emitter' in item) anim.emitters = [...(anim.emitters ?? []), item.emitter];
        out.push(item);
      }
      this.scene.anim = anim;
    }
    return out;
  }

  private take(raw: string): SceneItem | null {
    this.lineNo++;
    const line = raw.trim().replace(/,$/, '');
    if (!line || line.startsWith('```') || line === '[' || line === ']') return null;
    const no = this.lineNo;
    const refuse = (reasons: Reason[]) => {
      this.rejects.push({ line: no, reasons });
      return null;
    };
    let data: unknown;
    try {
      data = JSON.parse(line);
    } catch (e) {
      return refuse([{ path: 'line', code: 'type', message: `not JSON: ${(e instanceof Error ? e.message : String(e)).slice(0, 80)}` }]);
    }
    if (!isObj(data)) return refuse([{ path: 'line', code: 'type', message: 'a line is one object' }]);
    const keys = Object.keys(data);
    if (keys.length !== 1 || !ITEM_KEYS.includes(keys[0])) {
      return refuse([{ path: 'line', code: 'unknown', message: `a line names one of ${ITEM_KEYS.join(', ')}` }]);
    }
    const k = keys[0];
    const v = data[k];
    const s = this.scene;
    const check = (trial: Record<string, unknown>, prefix: string): Reason[] => {
      const r = validateScene({ v: 1, parts: s.parts.length ? s.parts : [{ id: 'z', shape: 'box', size: [1, 1, 1] }], ...trial });
      return r.ok ? [] : r.reasons.filter((x) => x.path.startsWith(prefix) || x.path.startsWith('scene.'));
    };
    if (k === 'part') {
      const r = validateScene({ v: 1, parts: [...s.parts, v] });
      const mine = r.ok ? [] : r.reasons.filter((x) => x.path.startsWith(`parts[${s.parts.length}]`) || x.path === 'scene.parts');
      if (mine.length) return refuse(mine);
      s.parts.push(v as Part);
      return { part: v as Part };
    }
    if (k === 'label') {
      const bad = s.parts.length ? check({ labels: [...(s.labels ?? []), v] }, `labels[${s.labels?.length ?? 0}]`) : [{ path: 'label', code: 'ref' as const, message: 'a label comes after its part' }];
      if (bad.length) return refuse(bad);
      (s.labels ??= []).push(v as Label);
      return { label: v as Label };
    }
    if (k === 'arrow') {
      const bad = check({ arrows: [...(s.arrows ?? []), v] }, `arrows[${s.arrows?.length ?? 0}]`);
      if (bad.length) return refuse(bad);
      (s.arrows ??= []).push(v as Arrow);
      return { arrow: v as Arrow };
    }
    if (k === 'light') {
      const bad = check({ lights: [...(s.lights ?? []), v] }, `lights[${s.lights?.length ?? 0}]`);
      if (bad.length) return refuse(bad);
      (s.lights ??= []).push(v as Light);
      return { light: v as Light };
    }
    if (k === 'title') {
      const bad = check({ title: v }, 'scene.title');
      if (bad.length) return refuse(bad);
      s.title = v as string;
      return { title: v as string };
    }
    if (k === 'view') {
      const bad = check({ view: v }, 'scene.view');
      if (bad.length) return refuse(bad);
      s.view = v as View;
      return { view: v as View };
    }
    if (k === 'lighting') {
      const bad = check({ lighting: v }, 'scene.lighting');
      if (bad.length) return refuse(bad);
      s.lighting = v as Scene3D['lighting'];
      return { lighting: v as 'studio' | 'night' | 'none' };
    }
    if (k === 'anim') {
      if (!isObj(v) || !isNum(v.duration)) return refuse([{ path: 'anim', code: 'missing', message: 'anim needs a duration' }]);
      this.animHead = { duration: v.duration, ...(typeof v.loop === 'boolean' ? { loop: v.loop } : {}) };
      return null;
    }
                                                                               
    this.motion.push({ line: no, item: { [k]: v } as SceneItem });
    return null;
  }
}

                                                                                            
export function parseSceneLines(text: string): { scene: Scene3D; rejects: LineReject[]; accepted: number } {
  const s = new SceneLines();
  const a = s.push(text).length;
  const b = s.end().length;
  return { scene: s.scene, rejects: s.rejects, accepted: a + b };
}
