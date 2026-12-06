                                                
  
                                            
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

type Mod = typeof import('./labels.ts');
const { labelName, idWords, NAME_CHARS, NAME_WORDS } = (await import(new URL('./labels.ts', import.meta.url).href)) as Mod;

const short = (s: string) => s.length <= NAME_CHARS && s.split(' ').length <= NAME_WORDS;

test('the seven pills of the rocket drawn on build 100 come out as names', () => {
                                                              
  const drawn: [string, string, string][] = [
    ['Upper stage continues upward', 'upperStage', 'Upper stage'],
    ['Spent stage separates', 'booster', 'Spent stage separates'],
    ['Oxidizer tank', 'oxidizer', 'Oxidizer tank'],
    ['Fuel tank', 'fuel', 'Fuel tank'],
    ['Pumps feed both propellants', 'pump', 'Pump'],
    ['Combustion chamber: propellants burn', 'chamber', 'Combustion chamber'],
    ['Nozzle accelerates hot exhaust downward', 'nozzle', 'Nozzle'],
  ];
  let before = 0;
  let after = 0;
  for (const [text, on, want] of drawn) {
    assert.equal(labelName(text, on), want);
    before += text.length;
    after += labelName(text, on).length;
  }
  assert.ok(after < before * 0.55, `the names are ${after} characters against ${before}`);
});

test('a name is kept as written, whatever it names', () => {
  for (const [text, on] of [['Rotor', 'r1'], ['Left ventricle', 'lv'], ['Main bearing cap', 'cap'], ['CO2 scrubber', 'scrub'], ['3 kW heater', 'h']] as const) {
    assert.equal(labelName(text, on), text);
  }
                                   
  assert.equal(labelName('  Fuel   tank ', 'fuel'), 'Fuel tank');
});

test('a name with its explanation after it keeps the name', () => {
  assert.equal(labelName('Stator (does not turn)', 'x'), 'Stator');
  assert.equal(labelName('Aorta, carries blood out to the body', 'x'), 'Aorta');
  assert.equal(labelName('Keel - keeps the boat upright in wind', 'x'), 'Keel');
  assert.equal(labelName('Condenser; gas turns back to liquid here', 'x'), 'Condenser');
                                                             
  assert.equal(labelName('Four-stroke piston', 'x'), 'Four-stroke piston');
});

test('a sentence with no name in front takes the name the scene gave the part', () => {
  assert.equal(labelName('Hot gas rushes through here and spins it', 'turbineWheel'), 'Turbine wheel');
  assert.equal(labelName('This is where the water is heated up', 'heat_exchanger'), 'Heat exchanger');
  assert.equal(idWords('pump-2'), 'Pump 2');
  assert.equal(idWords('a'), 'A');
  assert.equal(idWords(''), '');
});

test('with no usable id either, the first words that fit are shown, and the pill is still short', () => {
  for (const [text, on] of [
    ['Extraordinarily long descriptive sentence about nothing in particular', 'p'.repeat(40)],
    ['Supercalifragilisticexpialidocious', 'thisIdIsAlsoMuchTooLongToBeANameAtAll'],
    ['a b c d e f g h i j k l m n o p q r s t u v w x y z', 'one_two_three_four_five'],
  ] as const) {
    const n = labelName(text, on);
    assert.ok(n.length > 0, `nothing shown for "${text}"`);
    assert.ok(n.length <= NAME_CHARS, `"${n}" is ${n.length} characters`);
    assert.ok(n.split(' ').length <= NAME_WORDS, `"${n}" has more than ${NAME_WORDS} words`);
  }
});

test('every pill is short, for any text a model could write', () => {
  const words = ['Nozzle', 'accelerates', 'the', 'hot', 'exhaust', 'downward', 'chamber:', 'burns', '(fast)', 'and', 'x', 'thermodynamically'];
  let seed = 7;
  const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
  for (let i = 0; i < 400; i++) {
    const n = 1 + Math.floor(rnd() * 9);
    const text = Array.from({ length: n }, () => words[Math.floor(rnd() * words.length)]).join(' ');
    const out = labelName(text, 'part_' + i);
    assert.ok(out.length > 0 && short(out), `"${text}" came out as "${out}"`);
  }
});

                                                                                                     
const render = readFileSync(new URL('./render.ts', import.meta.url), 'utf8');
const prompt = readFileSync(new URL('./prompt.ts', import.meta.url), 'utf8');

test('the pill, the pick and the drawing model all go by the name', () => {
  assert.match(render, /return labelName\(label\.text, label\.on\);/);
  assert.match(render, /name: labelName\(pills\[i\]\.label\.text, part\), from: 'pill'/);
  assert.match(render, /name: named \? labelName\(named\.label\.text, part\) :/);
  assert.match(prompt, /The text is the part's NAME and nothing else: one to three words, at most \$\{NAME_CHARS\} characters/);
                                                                                              
                                                                                       
  assert.match(prompt, /Label every main part, 6 to \$\{LIMITS\.labels\} of them/);
  assert.doesNotMatch(prompt, /Label 3 to 5 parts/);
  assert.match(prompt, /At most two arrows, and only for the one main flow or force/);
                                           
  assert.match(prompt, /Use 20 to 60 parts\./);
});

test('only as many pills as the two rows hold are laid out', () => {
  assert.match(render, /const room = \(W - 2 \* LABEL_MARGIN\) \* 2 \* 0\.92;/);
  assert.match(render, /const world = fits\[i\] \? seen\(i\) : null;/);
});

test('at rest four names show, one to a part; a further one on hover or once picked', () => {
  assert.match(render, /export const REST_PILLS = 4;/);
  assert.match(render, /if \(named\.has\(p\.label\.on\)\) return false;/);
                                                                      
  assert.match(render, /const atRest = namesOn \? REST_PILLS : 0;\s*const wanted = rest < atRest \|\| revealed\.has\(i\) \|\| p\.label\.on === hoverPart;/);
  assert.match(render, /let namesOn = opts\.names === true;/);
  assert.match(render, /setNames: \(on: boolean\) => \{\s*if \(namesOn === on\) return;\s*namesOn = on;\s*layouts\.clear\(\);/);
                                                                                             
  assert.match(render, /setHover\(pickAt\(e\.clientX - r\.left, e\.clientY - r\.top\)\?\.part \?\? null\);/);
  assert.match(render, /canvas\.addEventListener\('pointerleave', onLeave\);/);
  assert.match(render, /revealed\.add\(i\);/);
});

test('the model holds its own turn while the pointer is on it or on a pill, and goes on after', () => {
                                                                                                 
                                                                                                  
  assert.match(render, /const turnClock = \(ms: number\) => ms - heldMs - \(holdAt !== null \? Math\.max\(0, ms - holdAt\) : 0\);/);
  assert.match(render, /function sway\(at: number\) \{\s*const ms = turnClock\(at\);\s*if \(view\.spin\) return \(ms \/ 1000\) \* view\.spin;/);
  assert.match(render, /host\.addEventListener\('pointerenter', onHold\);\s*host\.addEventListener\('pointerleave', onFree\);/);
  assert.match(render, /host\.removeEventListener\('pointerenter', onHold\);\s*host\.removeEventListener\('pointerleave', onFree\);/);
                                                                                                
  assert.match(render, /heldMs \+= Math\.max\(0, now\(\) - holdAt\);\s*holdAt = null;/);
});
