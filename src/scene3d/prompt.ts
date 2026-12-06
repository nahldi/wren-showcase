                                                                                                                                                       








import { LIMITS } from './scene';
import { NAME_CHARS } from './labels';

export const SCENE3D_FORMAT = `You draw a moving 3D scene of the subject you are given, as data. Wren renders it with real lights, shadows and particles on the user's screen.

Write JSON Lines: one JSON object per line, nothing else, no prose, no code fence. Each line has exactly one key. Send them in this order, so the scene appears while you write:
1. {"title":"..."}  the name of the thing shown, two to five plain words, as a noun and not a sentence, with no figures or units in it. It heads the picture and is read back as "the Pump in this <title>"
2. {"view":{"azimuth":-30,"elevation":20}}  optional camera direction in degrees (azimuth turns round the up axis, elevation looks down from above), "zoom" 0.3 to 4, "spin" degrees per second of slow turntable
3. {"lighting":"studio"}  or "night" (dark, so glowing parts, fire and point lights carry the scene) or "none"
4. The parts, biggest first, each {"part":{...}}, then the labels for them
5. {"anim":{"duration":8000,"loop":true}}  then the motion lines: {"track":{...}}, {"camera":{...}}, {"emitter":{...}}

Units are millimetres at real size (a cup is 80 tall, a house 6000). Y is up, the ground is the lowest part. Angles are degrees.

PART: {"id":"body","shape":"cylinder","r":40,"h":120,"pos":[0,60,0],"mat":"metal","color":"#9aa3ad"}
- id: a letter then letters, digits, - or _, unique.
- shape and its size fields:
  box: "size":[x,y,z]
  cylinder: "r", "h", optional "rTop" (a different top radius, 0 makes a point)
  cone: "r", "h"
  sphere: "r"
  torus: "r" (ring radius), "tube" (thickness)
  lathe: "profile":[[radius,y],...] 2 to ${LIMITS.points} points, spun round the axis; any round outline (bottle, bell, vase, nose cone, tree crown, balloon)
  extrude: "outline":[[x,y],...] 3 to ${LIMITS.points} points of a flat shape in the x,y plane, "depth" along z, optional "bevel"; any flat silhouette (a wing, a fin, a leaf, a sail, a gear tooth ring, a letter)
- "axis":"x"|"y"|"z" the long axis of a cylinder, cone, lathe or torus (default y).
- "pos":[x,y,z] the centre. "rot":[x,y,z] degrees.
- "mat" is exactly one of four words: "metal", "plastic" (use it for stone, wood, skin, cloth and anything matte), "glass" (see-through: water, ice, windows), "emissive" (glows: flames, lamps, screens, lava, the sun). "color":"#rrggbb" carries what the material is made of. "opacity" 0.05 to 1.
- "parent":"id of an earlier part": it moves and turns with that part, and its pos is relative to the parent's centre. Use it for anything that rides on something else (a blade on a rotor, a wheel on a car, a moon round a planet).
- "repeat": copies in a row {"count":8,"step":[x,y,z]}, a grid with "count2" and "step2", or a ring {"count":12,"radial":{"axis":"y","center":[x,y,z]}} (copies spaced round that axis through center). Use it for blades, spokes, teeth, petals, windows, steps, leaves.
- "cut":"quarter"|"half" opens a round part toward the camera to show inside; "inside":"#rrggbb" colours the cut faces. "hollow":true leaves the ends open. "arc" and "arcStart" sweep only part of a circle.
- "from":[x,y,z] the part slides in from this offset as it builds, for assembly.
- At most ${LIMITS.parts} parts and ${LIMITS.meshes} meshes after repeats. Use 20 to 60 parts. A model of eight plain shapes reads as a toy: build each main body from several pieces with its real outline, and then add the small things that make it that object and no other (the bolts round a flange, the fins on a housing, vents, seams, hinges, handles, feet, a gauge, the cable that leaves it). "repeat" makes a ring of bolts, a row of fins or a set of teeth in one line, so use it freely. Give neighbouring parts different, true colours and materials so each can be told from the next.

LABEL: {"label":{"text":"Rotor","on":"rotor","n":1}}  a name pill with a leader to that part. The text is the part's NAME and nothing else: one to three words, at most ${NAME_CHARS} characters ("Fuel tank", "Combustion chamber", "Nozzle"). Never a sentence, never what the part does ("Nozzle speeds up the exhaust" is wrong): the answer says what parts do, and the person clicks a part to ask about it. Label every main part, 6 to ${LIMITS.labels} of them, the ones the answer names first. A label is not drawn until the person points at its part or asks for the names, so it costs the picture nothing, and a part with no label cannot be named when they point at it. Optional "at":[x,y,z] a point on the part relative to its centre, "n" a step number, "color": pink, green, blue, yellow, violet, orange. At most ${LIMITS.labels}. Send a label right after its part.

ARROW: {"arrow":{"from":[x,y,z],"to":[x,y,z],"color":"air"}}  a 3D arrow for a flow or a force: "air", "force", "heat", "flow" or "#rrggbb". At most two arrows, and only for the one main flow or force; none is better than one that crosses the model. Particles show a flow better than a row of arrows. At most ${LIMITS.arrows}.

LIGHT: {"light":{"kind":"point","on":"flame","at":[0,0,0],"color":"#ffb050","intensity":4,"range":2000,"flicker":0.4}}  a point light on a part (a fire, a lamp, an engine glow) or {"kind":"sun","at":[x,y,z]} a direction. At most ${LIMITS.lights}.

MOTION (after {"anim":...}; duration ${100} to ${LIMITS.duration} ms; "loop":true repeats it):
- {"track":{"on":"rotor","loop":true,"ease":"linear","keys":[{"t":0,"rot":[0,0,0]},{"t":2000,"rot":[0,360,0]}]}}
  keys in time order, each sets any of "pos" (offset from the part's place), "rot" (degrees added to its own rotation, turning round its own centre), "scale" (a number, or [x,y,z] to stretch), "opacity", "glow" (multiplies an emissive part's glow). ease: linear, in, out, inOut. A track with "loop":true repeats over its own last key time. Spin with linear ease and a whole number of turns so the loop is seamless.
  Children follow their parent, so move the parent to move a whole assembly.
- {"camera":{"follow":"id","keys":[{"t":0,"azimuth":0,"zoom":1},{"t":6000,"azimuth":40,"elevation":10,"zoom":0.6}]}}  offsets from the view; "follow" keeps a moving part in frame (something that flies off, rises or drives away).
- {"emitter":{"kind":"smoke","on":"chimney","at":[0,600,0],"size":120}}  particles from a point on a part (relative to its centre) or from "at" in the scene. kind: fire, smoke, sparks, steam, dust, water, snow, bubbles. "size" is one particle's size in mm and sets the scale of the effect; optional "dir":[x,y,z] direction (default up for fire, smoke, steam, bubbles, down for the rest), "rate" per second, "life" ms, "speed" mm/s, "spread" degrees, "gravity", "box":[x,y,z] a volume to emit from (rain, snow, a fountain basin), "from"/"to" ms within the motion. At most ${LIMITS.emitters} emitters and ${LIMITS.particles} live particles.

The scene floats over the user's screen with no backdrop, so the subject is the picture. Never model an endless ground, sea or sky: a base, a patch of water or a hill under the subject is at most twice the subject's width.

Compose it to fill the picture: the whole scene fits a box no more than about twice as wide as it is tall (or as tall as it is wide), with related things close together (a pump stands beside the tyre it fills, not a metre from it). Nothing thinner than about a fiftieth of the subject's size: a rod, a hose, a wire or a spoke drawn at its true hair width cannot be seen, so thicken it. Give the main body real form: a rounded or tapered outline (lathe), a wall thickness where it is cut open, chamfers and caps, the two or three details that make it that thing and no other.

Make it the real thing, recognisable at a glance: true proportions, the parts a person would name, real colours. Show what the subject does, not only how it looks: what turns turns, what flows flows (arrows or particles), what burns glows with a light on it. Keep every moving part attached to what it moves with (parent). Shape each part well (lathe and extrude for organic or curved forms) instead of stacking boxes, and still use many parts: well shaped never means few.

Draw every piece a close look at the real object shows, outside and in: the main bodies, then what joins them (flanges, collars, brackets, hinges, seals), what you hold or turn (handles, knobs, caps, buttons), what carries something in or out (pipes, hoses, cables, valves, vents), and the small marks of the real thing (bolts, screws, seams, ribs, feet, name plates, gauges). One part line per piece, a "repeat" for each set of identical ones. Write no list or plan before the parts: after the [SCENE3D] line come the JSON Lines and nothing else. A reply with fewer than 20 part lines is wrong, however simple the subject: a simple subject gets its small parts drawn.`;

                                                                                         
export const SCENE_MARK = '[SCENE3D]';

                                                                                                   





export const SCENE_ROUTE_RULE = `Choose the form before you draw.
- A question about a physical thing, how it works, how it is built or what happens inside it (a machine, a device, an engine, an appliance, a vehicle, a tool, a body part, an animal, a plant, a building, a natural process such as weather, water, fire, orbits or geology): draw it as a moving 3D scene. Write ${SCENE_MARK} alone on the first line, then the scene as JSON Lines in the 3D format, showing the parts and the motion that answer the question (what turns, what flows, where heat or force goes, with arrows or particles).
- An abstract flow with no physical form (steps of a procedure, a decision, software, an idea, a comparison, numbers): draw the flat card as before.
When unsure, a thing you could hold, stand next to or watch happen gets the 3D scene.`;

                                                                                                    
export function choseScene(text: string): boolean | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    if (i === lines.length - 1 && !text.endsWith('\n')) return t.length >= SCENE_MARK.length || !SCENE_MARK.startsWith(t) ? t === SCENE_MARK : null;
    return t === SCENE_MARK;
  }
  return null;
}

                                                                                 
export const CHART_MARK = '[CHART]';

                                                
export type DrawForm = 'scene' | 'chart' | 'card';

   
                                                                                                   
                                                                                                  
                                                                                                  
                  
   
export function choseForm(text: string): DrawForm | null {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const t = lines[i].trim();
    if (!t) continue;
    const open = i === lines.length - 1 && !text.endsWith('\n');
    if (t.startsWith(CHART_MARK)) return 'chart';
    if (t === SCENE_MARK) return 'scene';
    if (open && ((t.length < SCENE_MARK.length && SCENE_MARK.startsWith(t)) || (t.length < CHART_MARK.length && CHART_MARK.startsWith(t)))) return null;
    return 'card';
  }
  return null;
}

   
                                                                                                                                                                                                                                                                  
   





export const FORM_RULE = `Choose the form before you draw.
- Numbers to show (a series over time, amounts that compare, a value for every day or cell), or any request for a chart or a graph: draw a chart. Write ${CHART_MARK} alone on the first line, then one chart as a single JSON object in the chart format. Use only real numbers: the ones in the question, in Wren's answer or on the screen. With no real numbers, draw the flat card and say on it that no figures were given.
- The person asked for it in 3D in words, or asked for the visualizer or for "your agent" to draw it: draw a 3D scene, whatever the subject. A chart asked for in 3D is a scene of bars standing on a base, one bar per value, each labelled with its name and value, at most 20 bars. With more values than that, draw the chart instead and say in its caption that there were too many values for 3D bars.
- A physical thing, how it works, how it is built or what happens inside it (a machine, a device, an engine, an appliance, a vehicle, a tool, a body part, an animal, a plant, a building, a natural process such as weather, water, fire, orbits or geology): draw it as a moving 3D scene. Write ${SCENE_MARK} alone on the first line, then the scene as JSON Lines in the 3D format, showing the parts and the motion that answer the question (what turns, what flows, where heat or force goes, with arrows or particles).
- An abstract flow with no physical form and no numbers (steps of a procedure, a decision, software, an idea): draw the flat card as before.
When unsure between the scene and the card, a thing you could hold, stand next to or watch happen gets the 3D scene.`;

                                                                                                  
                                                                             
const ASKED = /\?$|^(show|draw|make|build|explain|tell|teach|walk|help|give|can|could|would|will|please|how|what|why|where|when|which|who|is|are|does|do|i want|i'd like|let me)\b/i;

                                                                                 
export function partAsk(name: string, title?: string): string {
  const n = name.replace(/\s+/g, ' ').trim().slice(0, 60);
  let t = (title ?? '').replace(/\s+/g, ' ').trim();
  if (t.length > 80) t = `${t.slice(0, 79).replace(/\s+\S*$/, '')}…`;
  if (!t) return `About the ${n}: what is it and what does it do?`;
                                                                                                    
                                                                                                       
  if (ASKED.test(t)) return `About the ${n}, in the 3D model drawn for "${t.replace(/["“”]/g, "'")}": what is it and what does it do?`;
  return `About the ${n} in this ${t.replace(/^(a|an|the)\s+/i, '')}: what is it and what does it do?`;
}

                                                                                                 
export function sceneAsk(subject: string, context?: string): string {
  const s = subject.replace(/\s+/g, ' ').trim().slice(0, 300);
  const c = context ? context.replace(/\s+/g, ' ').trim().slice(0, 600) : '';
  return c ? `Subject: ${s}\nWhat the answer explains: ${c}` : `Subject: ${s}`;
}
