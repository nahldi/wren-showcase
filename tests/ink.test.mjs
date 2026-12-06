                                                                   
  
                                  
                                   
  
                                                                                               
                                                                                            
                                                                                               
                                                                                  
  
                                                                                           
                                                                                                  
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const subject = await loadTogether({
  directives: 'shared/brain/directives.ts',
  prompt: 'shared/brain/prompt.ts',
  untrusted: 'shared/brain/untrusted.ts',
  coords: 'shared/brain/coords.ts',
  turn: 'shared/brain/turn.ts',
  history: 'shared/brain/history.ts',
  tasks: 'shared/brain/tasks.ts',
  speech: 'shared/brain/speech.ts',
});
const { parseDirective, stripDirectives, DirectiveStream, MARK_TYPES, isMark, isSheetMark } = subject.directives;
const { buildRefs } = subject.prompt;
const { widthToOverlay, resolvePlace, rectToOverlay } = subject.coords;

                                                                                               
function run(...chunks) {
  let text = '';
  const dirs = [];
  const ds = new DirectiveStream((s) => (s.type === 'text' ? (text += s.text) : dirs.push(s.dir)));
  for (const c of chunks) ds.push(c);
  ds.end();
  return { text, dirs };
}

                                                                                                

test('every phase one mark parses into its own variant', () => {
  assert.deepEqual(parseDirective('[NUM:800,40:3]'), { type: 'num', target: { kind: 'xy', x: 800, y: 40 }, n: 3 });
  assert.deepEqual(parseDirective('[FRAME:10,20,310,220:the toolbar]'), {
    type: 'frame',
    target: { kind: 'rect', x1: 10, y1: 20, x2: 310, y2: 220 },
    label: 'the toolbar',
  });
  assert.deepEqual(parseDirective('[UNDERLINE:40,300,220:this line]'), {
    type: 'underline',
    target: { kind: 'xy', x: 40, y: 300 },
    w: 220,
    label: 'this line',
  });
  assert.deepEqual(parseDirective('[NOTE:500,500:Save before you switch tabs]'), {
    type: 'note',
    target: { kind: 'xy', x: 500, y: 500 },
    text: 'Save before you switch tabs',
  });
  assert.deepEqual(parseDirective('[SPOTLIGHT:0,0,400,300]'), {
    type: 'spotlight',
    target: { kind: 'rect', x1: 0, y1: 0, x2: 400, y2: 300 },
  });
  assert.deepEqual(parseDirective('[CHECK:12,14]'), { type: 'check', target: { kind: 'xy', x: 12, y: 14 } });
  assert.deepEqual(parseDirective('[CROSS:12,14]'), { type: 'cross', target: { kind: 'xy', x: 12, y: 14 } });
  assert.deepEqual(parseDirective('[STRIKE:40,300,220]'), { type: 'strike', target: { kind: 'xy', x: 40, y: 300 }, w: 220 });
  assert.deepEqual(parseDirective('[CLEAR]'), { type: 'clear' });
});

test('an arrow takes either end as a numbered screen item', () => {
  assert.deepEqual(parseDirective('[ARROW:100,100>400,420:feeds this]'), {
    type: 'arrow',
    from: { kind: 'xy', x: 100, y: 100 },
    to: { kind: 'xy', x: 400, y: 420 },
    label: 'feeds this',
  });
  assert.deepEqual(parseDirective('[ARROW:#12>#15:then this one]'), {
    type: 'arrow',
    from: { kind: 'ref', ref: '12' },
    to: { kind: 'ref', ref: '15' },
    label: 'then this one',
  });
  const mixed = parseDirective('[ARROW:#12>900,80:over here]');
  assert.deepEqual(mixed.from, { kind: 'ref', ref: '12' });
  assert.deepEqual(mixed.to, { kind: 'xy', x: 900, y: 80 });
});

test('a numbered screen item and a monitor work on every mark, as they do on a point', () => {
  assert.deepEqual(parseDirective('[FRAME:#7:this panel]').target, { kind: 'ref', ref: '7' });
  assert.deepEqual(parseDirective('[UNDERLINE:#7:that line]'), {
    type: 'underline',
    target: { kind: 'ref', ref: '7' },
    w: 0,                                                                           
    label: 'that line',
  });
  assert.equal(parseDirective('[NUM:400,300:2:screen2]').target.screen, 2);
  assert.equal(parseDirective('[FRAME:0,0,100,100:left half:screen3]').target.screen, 3);
  assert.equal(parseDirective('[CHECK:10,10:screen2]').target.screen, 2);
});

test('a label written after a comma instead of a colon still lands', () => {
                                                                              
                                                                                            
                                                                                    
  assert.deepEqual(parseDirective('[POINT:945,1,label]'), { type: 'point', target: { kind: 'xy', x: 945, y: 1 }, label: 'label' });
  assert.deepEqual(parseDirective('[POINT:800,40,the Export button]').label, 'the Export button');
  assert.deepEqual(parseDirective('[NUM:800,40,3]'), { type: 'num', target: { kind: 'xy', x: 800, y: 40 }, n: 3 });
  assert.equal(parseDirective('[NOTE:10,10,save first]').text, 'save first');
                                                                                    
  assert.equal(parseDirective('[POINT:10,20,ignored:real label]').label, 'real label');
                                                           
  assert.equal(parseDirective('[POINT:nope,nope:x]'), null);
});

test('a mark whose numbers are right is not lost to punctuation', () => {
                                                                                                
                                                                                            
  const at = (raw) => {
    const d = parseDirective(raw);
    return d && d.target.kind === 'xy' ? [d.target.x, d.target.y] : null;
  };
  assert.deepEqual(at('[POINT:(812, 44):Export]'), [812, 44], 'parentheses');
  assert.deepEqual(at('[POINT:812; 44:Export]'), [812, 44], 'semicolon');
  assert.deepEqual(at('[POINT:x=812, y=44:Export]'), [812, 44], 'named');
  assert.deepEqual(at('[POINT:812px,44px:Export]'), [812, 44], 'units');
  assert.deepEqual(at('[POINT:812 44:Export]'), [812, 44], 'a space for a comma');
  assert.deepEqual(at('[POINT: 812 , 44 :Export]'), [812, 44], 'spaces everywhere');
                                                                       
  const box = parseDirective('[BOX:(10, 20) -> (310, 220):the list]');
  assert.deepEqual([box.target.x1, box.target.y1, box.target.x2, box.target.y2], [10, 20, 310, 220]);
                                                                         
  for (const sep of ['>', '->', '=>', ' -> ']) {
    const a = parseDirective(`[ARROW:100,100${sep}400,420:feeds this]`);
    assert.deepEqual([a.from.x, a.from.y, a.to.x, a.to.y], [100, 100, 400, 420], sep);
  }
                                                   
  assert.equal(parseDirective('[POINT:(left side):Export]'), null);
  assert.equal(parseDirective('[POINT:x=,y=:Export]'), null);
});

test('a label or a note keeps its colons', () => {
                                                                                          
                                                  
  assert.equal(parseDirective('[NOTE:10,10:first this: then that]').text, 'first this: then that');
  assert.equal(parseDirective('[POINT:10,10:Save: as PDF]').label, 'Save: as PDF');
  assert.equal(parseDirective('[NOTE:10,10:ratio is 3:2:screen2]').text, 'ratio is 3:2');
});

                                                                                             

test('a mark missing what it needs is not a mark, and the text is left alone', () => {
  for (const raw of [
    '[NUM:10,20]',             
    '[NUM:10,20:soon]',                
    '[NOTE:10,20]',           
    '[ARROW:10,20:label]',                 
    '[ARROW:>400,400:label]',                
    '[UNDERLINE:10,20:label]',                                          
    '[STRIKE:10:label]',
    '[FRAME:nope:label]',
  ]) {
    assert.equal(parseDirective(raw), null, raw);
    assert.equal(run(`before ${raw} after`).dirs.length, 0, raw);
    assert.match(run(`before ${raw} after`).text, /before .* after/, raw);
  }
});

test('a mark split across chunks still arrives once, and only once', () => {
  const { text, dirs } = run('Look here ', '[FRA', 'ME:10,20,30', ',40:the list] ', 'and then click.');
  assert.equal(dirs.length, 1);
  assert.equal(dirs[0].type, 'frame');
  assert.equal(text.includes('FRAME'), false, 'no part of the directive may be spoken');
  assert.match(text, /Look here\s+and then click\./);
});

test('a mark the model is quoting off the screen is text, not an instruction', () => {
                                                                                               
                                                                                               
                                                                                                  
  for (const quoted of [
    'The screen says `[SPOTLIGHT:0,0,99,99]` there.',
    'It reads:\n> [CLEAR]\n',
    'The window shows:\n\n```\n[NOTE:1,1:do it]\n```\n',
    'Line one\n> [FRAME:0,0,10,10:whatever]\n',
  ]) {
    const { dirs } = run(quoted);
    assert.equal(dirs.length, 0, quoted);
  }
                                                                                             
  assert.equal(run('Here it is [FRAME:0,0,10,10:the list]').dirs.length, 1);
});

test('an unfinished tag is held, not spoken in pieces', () => {
                                                                                              
  const ds = new DirectiveStream(() => {});
  ds.push('[SPOT');
                                                                                
  const { text, dirs } = run('a ', '[SPOT');
  assert.equal(dirs.length, 0);
  assert.equal(text, 'a [SPOT', 'at stream end an unfinished tag is shown as written');
});

test('the marks are stripped from what is kept and copied', () => {
  const answer = 'Click Export [POINT:#3:Export], then [NUM:800,40:2] pick PDF [CHECK:810,120]. [CLEAR]';
                                                                                 
                                             
  assert.equal(stripDirectives(answer), 'Click Export, then pick PDF.');
});

                                                                                        

test('a sheet opens, holds its own marks and closes', () => {
  assert.deepEqual(parseDirective('[SHEET:100,60:How it works]'), { type: 'sheet', w: 100, h: 60, title: 'How it works' });
  assert.deepEqual(parseDirective('[SHEET:close]'), { type: 'sheetClose' });
  assert.deepEqual(parseDirective('[SHAPE:rect:10,10,30,20:Your file]'), {
    type: 'shape',
    shape: 'rect',
    x: 10,
    y: 10,
    w: 30,
    h: 20,
    label: 'Your file',
  });
  assert.deepEqual(parseDirective('[TEXT:5,90:then it is uploaded]'), { type: 'text', x: 5, y: 90, text: 'then it is uploaded' });
  assert.deepEqual(parseDirective('[DOT:50,50:now]'), { type: 'dot', x: 50, y: 50, label: 'now' });
});

test('a line on a sheet is an arrow unless the label says otherwise', () => {
  const a = parseDirective('[LINE:10,20>60,20:sends it]');
  assert.deepEqual(a, { type: 'line', x1: 10, y1: 20, x2: 60, y2: 20, label: 'sends it', arrow: true });
                                                                                          
  const plain = parseDirective('[LINE:10,20>60,20:-same thing]');
  assert.equal(plain.arrow, false);
  assert.equal(plain.label, 'same thing');
  assert.equal(parseDirective('[LINE:10,20:no second end]'), null);
});

test('the words the model will reach for are accepted, and nothing else', () => {
  for (const [word, shape] of [
    ['rect', 'rect'],
    ['rectangle', 'rect'],
    ['box', 'rect'],
    ['circle', 'ellipse'],
    ['oval', 'ellipse'],
    ['ellipse', 'ellipse'],
    ['diamond', 'diamond'],
    ['DIAMOND', 'diamond'],
  ]) {
    assert.equal(parseDirective(`[SHAPE:${word}:0,0,10,10:x]`).shape, shape, word);
  }
  assert.equal(parseDirective('[SHAPE:hexagon:0,0,10,10:x]'), null);
  assert.equal(parseDirective('[SHAPE:rect:0,0:x]'), null, 'a shape needs a size');
});

test('a silly sheet is clamped rather than refused, because its numbers are proportions', () => {
  assert.deepEqual([parseDirective('[SHEET:1,1:tiny]').w, parseDirective('[SHEET:1,1:tiny]').h], [20, 20]);
  assert.deepEqual([parseDirective('[SHEET:9000,9000:huge]').w, parseDirective('[SHEET:9000,9000:huge]').h], [100, 200]);
});

test('sheet marks know they are sheet marks, and the screen marks are not', () => {
  assert.equal(isSheetMark(parseDirective('[DOT:1,1:a]')), true);
  assert.equal(isSheetMark(parseDirective('[TEXT:1,1:a]')), true);
  assert.equal(isSheetMark(parseDirective('[SHAPE:rect:1,1,2,2:a]')), true);
  assert.equal(isSheetMark(parseDirective('[LINE:1,1>2,2:a]')), true);
  assert.equal(isSheetMark(parseDirective('[POINT:1,1:a]')), false);
  assert.equal(isSheetMark(parseDirective('[SHEET:100,60:a]')), false, 'the card itself is not inside itself');
});

test('a whole sheet streams in order, and none of it is spoken', () => {
  const { text, dirs } = run(
    'Here is the shape of it. ',
    '[SHEET:100,50:Upload]',
    '[SHAPE:rect:5,20,25,15:Your file]',
    '[LINE:30,27>60,27:goes to]',
    '[SHAPE:ellipse:60,20,30,15:The server]',
    '[SHEET:close]',
    ' That is all it does.',
  );
  assert.deepEqual(
    dirs.map((d) => d.type),
    ['sheet', 'shape', 'line', 'shape', 'sheetClose'],
  );
  assert.equal(text.includes('SHAPE'), false);
  assert.match(text, /Here is the shape of it\.\s+That is all it does\./);
});

                                                                                                          

test('a graph and a timeline parse in the grammar the surfaces lane specified', () => {
  assert.deepEqual(parseDirective('[GRAPH:bar:0,0,100,100:Units sold:Q1=120,Q2=180,Q3=95,Q4=230]'), {
    type: 'graph',
    style: 'bar',
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    title: 'Units sold',
    points: [
      { label: 'Q1', value: 120 },
      { label: 'Q2', value: 180 },
      { label: 'Q3', value: 95 },
      { label: 'Q4', value: 230 },
    ],
  });
  assert.equal(parseDirective('[GRAPH:line:4,6,92,88:hours:Mon=6.5,Tue=7,Wed=5]').style, 'line');
  assert.deepEqual(parseDirective('[TIMELINE:0,0,100,100:this quarter:Jan=Design,Feb=Build,Apr=Ship]'), {
    type: 'timeline',
    x: 0,
    y: 0,
    w: 100,
    h: 100,
    title: 'this quarter',
    events: [
      { when: 'Jan', text: 'Design' },
      { when: 'Feb', text: 'Build' },
      { when: 'Apr', text: 'Ship' },
    ],
  });
                                                                             
  assert.deepEqual(
    parseDirective('[TIMELINE:0,0,100,100:Morning:9:00=Standup,9:30=Build]').events.map((e) => e.when),
    ['9:00', '9:30'],
  );
                                                                                     
  assert.deepEqual(
    parseDirective('[GRAPH:bar:0,0,100,100:spend:Jan=$120,Feb=45%]').points.map((p) => p.value),
    [120, 45],
  );
  assert.equal(isSheetMark(parseDirective('[GRAPH:bar:0,0,100,100:t:a=1,b=2]')), true);
  assert.equal(isSheetMark(parseDirective('[TIMELINE:0,0,100,100:t:a=1,b=2]')), true);
});

test('a graph or a timeline that breaks a rule is refused with the rule named', () => {
  const { validateChart } = subject.directives;
  assert.equal(parseDirective('[GRAPH:bar:0,0,100,100:t:a=1]'), null);
  assert.equal(validateChart('GRAPH', 'bar:0,0,100,100:t:a=1').reason, 'with fewer than 2 pairs');
  assert.equal(validateChart('TIMELINE', '0,0,100,100:t:1=a,2=b,3=c,4=d,5=e,6=f,7=g,8=h,9=i').reason, 'with more than 8 pairs');
  assert.equal(validateChart('TIMELINE', '0,0,100,100:t:1=a,2=b,3=c,4=d,5=e,6=f,7=g,8=h').dir.events.length, 8, 'eight is the cap, not past it');
  assert.equal(validateChart('GRAPH', 'bar:0,0,100,100:t:a=lots,b=2').reason, 'with a value that is not a number');
  assert.equal(validateChart('TIMELINE', '0,0,100,100:t:Jan,Feb=Build').reason, 'with a pair missing its = sign or one of its sides');
  assert.equal(validateChart('GRAPH', 'bar:0,0:t:a=1,b=2').reason, 'with no box');
  assert.equal(validateChart('GRAPH', 'pie:0,0,100,100:t:a=1,b=2').reason, 'with an unknown style');
                                                                                       
  const rejected = [];
  const ds = new DirectiveStream(
    (s) => {
      if (s.type === 'dir') assert.fail('a refused chart must not be emitted');
    },
    (tag, reason) => rejected.push([tag, reason]),
  );
  ds.push('[GRAPH:bar:0,0,100,100:t:a=1]');
  ds.end();
  assert.deepEqual(rejected, [['graph', 'with fewer than 2 pairs']]);
});

test('a card with a graph streams in order and is stripped from the saved answer', () => {
  const text = 'Here is the year. [SHEET:100,60:Sales] [GRAPH:bar:0,0,100,100:units:Q1=120,Q2=180,Q3=95,Q4=230] [SHEET:close] Q4 was best. [NEXT:Why did Q3 dip?]';
  const { dirs } = run(...text.match(/.{1,5}/gs));
  assert.deepEqual(
    dirs.map((d) => d.type),
    ['sheet', 'graph', 'sheetClose', 'next'],
  );
  assert.equal(dirs[1].points.length, 4);
  assert.equal(stripDirectives(text), 'Here is the year. Q4 was best.');
});

                                                                                                             

test('a laid-out card and its four marks parse, with ids made comparable', () => {
  const { validateCard, isAutoMark, isPlacedMark, isSheetMark: onSheet } = subject.directives;
  assert.deepEqual(parseDirective('[SHEET:auto:How DNS finds an address]'), { type: 'sheet', w: 100, h: 60, title: 'How DNS finds an address', layout: 'auto' });
  assert.deepEqual(parseDirective('[SHEET:auto]'), { type: 'sheet', w: 100, h: 60, title: '', layout: 'auto' });
  assert.equal(parseDirective('[SHEET:100,60:placed]').layout, undefined, 'a placed card carries no layout');
  assert.deepEqual(parseDirective('[NODE:resolver:DNS resolver]'), { type: 'node', nodeId: 'resolver', label: 'DNS resolver' });
  assert.deepEqual(parseDirective('[NODE:Root Server:Root]').nodeId, 'root_server', 'an id with a space is still a word');
  assert.deepEqual(parseDirective('[EDGE:device>resolver:example.com?]'), { type: 'edge', from: 'device', to: 'resolver', label: 'example.com?', arrow: true });
  assert.deepEqual(parseDirective('[EDGE:a -> b:-same thing]'), { type: 'edge', from: 'a', to: 'b', label: 'same thing', arrow: false });
  assert.deepEqual(parseDirective('[GROUP:net:The network:resolver, root,tld]'), { type: 'group', groupId: 'net', label: 'The network', members: ['resolver', 'root', 'tld'] });
  assert.deepEqual(parseDirective('[CAPTION:resolver:Cached answers skip the lookup]'), { type: 'caption', nodeId: 'resolver', text: 'Cached answers skip the lookup' });
  assert.deepEqual(parseDirective('[VISUAL:how DNS resolves a name, as a flow]'), { type: 'visual', brief: 'how DNS resolves a name, as a flow' });
  for (const [body, reason] of [
    ['NODE', 'resolver', 'with no label'],
    ['NODE', ':no id', 'with no id'],
    ['NODE', 'a b c d e f g h i j k l m n o p q r s t u v w x y z:too long', 'with an id that is not a word'],
    ['EDGE', 'device:label', 'with no > between its two ends'],
    ['EDGE', 'device>:label', 'with an end that is not a node id'],
    ['GROUP', 'net:label:', 'with no members'],
    ['CAPTION', 'resolver:', 'with no text'],
    ['VISUAL', ' ', 'with no brief'],
  ].map(([tag, b, r]) => [[tag, b], r])) {
    assert.equal(validateCard(body[0], body[1]).reason, reason, `${body[0]}:${body[1]}`);
    assert.equal(parseDirective(`[${body[0]}:${body[1]}]`), null);
  }
  assert.equal(isAutoMark(parseDirective('[NODE:a:A]')), true);
  assert.equal(isPlacedMark(parseDirective('[NODE:a:A]')), false);
  assert.equal(isPlacedMark(parseDirective('[SHAPE:rect:1,1,2,2:a]')), true);
  assert.equal(onSheet(parseDirective('[CAPTION:a:x]')), true, 'a caption lives on a card');
  assert.equal(onSheet(parseDirective('[VISUAL:x y z]')), false, 'a visual request is not a mark on a card');
});

test('a drawing may hold a card and its marks and nothing that acts, points or chips', () => {
  const dirs = [];
  const rejected = [];
  const ds = new DirectiveStream((s) => { if (s.type === 'dir') dirs.push(s.dir.type); }, (tag, reason) => rejected.push(`${tag}: ${reason}`), { mode: 'drawing' });
  ds.push('Open the card. [SHEET:auto:Flow] [STEP:1] [NODE:a:Start] [ACT:open {"target":"spotify"}] [POINT:10,10:here] [NEXT:more?] [VISUAL:another] [CLEAR] [EDGE:a>b:x] [SHEET:close]');
  ds.end();
  assert.deepEqual(dirs, ['sheet', 'step', 'node', 'edge', 'sheetClose']);
  assert.deepEqual(rejected, ['act: not allowed in a drawing', 'point: not allowed in a drawing', 'next: not allowed in a drawing', 'visual: not allowed in a drawing', 'clear: not allowed in a drawing']);
                                                                  
  const all = [];
  const open = new DirectiveStream((s) => { if (s.type === 'dir') all.push(s.dir.type); });
  open.push('[ACT:open {"target":"spotify"}] [VISUAL:another] [NODE:a:Start]');
  open.end();
  assert.deepEqual(all, ['act', 'visual', 'node']);
});

test('a narrated drawing streams in narration order and strips clean', () => {
  const script = [
    '[SHEET:auto:How DNS finds an address]',
    'Your device asks a resolver. [NODE:device:Your device] [NODE:resolver:DNS resolver] [EDGE:device>resolver:example.com?]',
    'If it is cached, that is the answer. [CAPTION:resolver:Cached answers skip the lookup]',
    '[SHEET:close]',
  ].join('\n');
  const { dirs, shown } = run(...script.match(/.{1,7}/gs));
  assert.deepEqual(
    dirs.map((d) => d.type),
    ['sheet', 'node', 'node', 'edge', 'caption', 'sheetClose'],
  );
  assert.deepEqual(dirs.slice(1, 4).map((d) => d.nodeId ?? `${d.from}>${d.to}`), ['device', 'resolver', 'device>resolver']);
  assert.equal(stripDirectives(script), 'Your device asks a resolver.\nIf it is cached, that is the answer.');
});

                                                                                                   

test('a coordinate inside a block of text lands on its line, never between two', () => {
  const { snapToTextLine } = subject.turn;
  const monitor = { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 };
  const shots = [{ monitor, width: 1920, height: 1080 }];
                                                                                               
                                                                                   
  const refs = [
    { id: '1', label: 'Old price: 20 dollars (no longer valid)', kind: 'text', x: 15, y: 150, w: 300, h: 18, screen: 1 },
    { id: '2', label: 'New price: 25 dollars', kind: 'text', x: 15, y: 170, w: 300, h: 18, screen: 1 },
  ];
  const at = (x, y) => ({ point: { x, y, monitor }, snapped: false, label: '' });
                                                                                            
  let r = snapToTextLine({ kind: 'xy', x: 100, y: 183 }, at(100, 183), refs, shots, 'pixels');
  assert.deepEqual([r.point.x, r.point.y, r.snapped], [100, 179, true]);
                                                                                    
  r = snapToTextLine({ kind: 'xy', x: 100, y: 195 }, at(100, 195), refs, shots, 'pixels');
  assert.equal(r.point.y, 179);
                                                        
  r = snapToTextLine({ kind: 'xy', x: 100, y: 166 }, at(100, 166), refs, shots, 'pixels');
  assert.equal(r.point.y, 159);
                                                                                 
  r = snapToTextLine({ kind: 'xy', x: 100, y: 130 }, at(100, 130), refs, shots, 'pixels');
  assert.deepEqual([r.point.y, r.snapped], [130, false]);
                                                              
  r = snapToTextLine({ kind: 'xy', x: 400, y: 183 }, at(400, 183), refs, shots, 'pixels');
  assert.deepEqual([r.point.y, r.snapped], [183, false]);
                                                                   
  r = snapToTextLine({ kind: 'xy', x: 100, y: 183 }, { ...at(100, 183), snapped: true }, refs, shots, 'pixels');
  assert.equal(r.point.y, 183);
});

                                                                                                                

test('the microphone sentence comes from the exception name, and anything else says what threw', () => {
  const { micFailure } = subject.turn;
  const dom = (name, message = '') => Object.assign(new Error(message), { name });
  assert.match(micFailure(dom('NotAllowedError')), /not letting Wren use the microphone/);
  assert.match(micFailure(dom('SecurityError')), /not letting Wren use the microphone/);
  assert.match(micFailure(dom('NotReadableError')), /Another app is holding the microphone/);
  assert.match(micFailure(dom('NotFoundError')), /could not find a microphone/);
  assert.match(micFailure(dom('OverconstrainedError')), /could not find a microphone/);
                                                                                            
  assert.equal(micFailure(new Error('whisper worker failed to load')), 'Listening did not start: whisper worker failed to load.');
  assert.equal(micFailure(undefined), 'Listening did not start: an error with no message.');
  for (const s of [micFailure(dom('NotAllowedError')), micFailure(new Error('x'))]) assert.doesNotMatch(s, /I could not open your microphone/);
});

                                                                                             

test('the running summary is one plain line, stored and never spoken, and a drawing may not write one', () => {
  const { validateThread } = subject.directives;
  assert.deepEqual(parseDirective('[THREAD:Harrier is the project codename, due on the 14th.]'), { type: 'thread', text: 'Harrier is the project codename, due on the 14th.' });
  assert.equal(validateThread('too short').reason, 'too-short');
  assert.equal(validateThread('').reason, 'empty');
  assert.equal(validateThread('a [NEXT:chip] inside the summary line').reason, 'brackets');
  assert.equal(validateThread('x'.repeat(241)).reason, 'too-long');
  assert.equal(validateThread('  spaced   out   words here  ').text, 'spaced out words here');
  const { text, dirs } = run('The codename is Harrier. ', '[THREAD:Harrier is the codename, due the 14th.] ', '[NEXT:When is it due?]');
  assert.deepEqual(dirs.map((d) => d.type), ['thread', 'next']);
  assert.equal(text.trim(), 'The codename is Harrier.');
  assert.equal(stripDirectives('Yes. [THREAD:They are setting up a backup.]'), 'Yes.');
  const seen = [];
  const refused = [];
  const ds = new DirectiveStream((s) => { if (s.type === 'dir') seen.push(s.dir.type); }, (tag, reason) => refused.push(`${tag}: ${reason}`), { mode: 'drawing' });
  ds.push('[SHEET:auto:x] [THREAD:a drawing has no business summarising] [SHEET:close]');
  ds.end();
  assert.deepEqual(seen, ['sheet', 'sheetClose']);
  assert.deepEqual(refused, ['thread: not allowed in a drawing']);
});

test('the carried thread is the newest exchanges inside the idle window and the budget, with the newest summary', () => {
  const { threadOf } = subject.history;
  const min = 60_000;
  const now = 100 * min;
  const turn = (i, atMin, extra = {}) => ({ id: `t${i}`, at: atMin * min, kind: 'typed', question: `question ${i}`, answer: `answer ${i}`, provider: 'p', model: 'm', ...extra });
  const opts = { maxTurns: 6, maxChars: 6000, idleMs: 30 * min, now };
                                          
  const turns = [turn(5, 95, { thread: 'newest summary' }), turn(4, 90), turn(3, 80, { thread: 'older summary' }), turn(2, 40), turn(1, 30)];
  const th = threadOf(turns, opts);
  assert.deepEqual(th.turns.map((t) => t.id), ['t3', 't4', 't5'], 'the fifty minute gap before t3 ends the thread');
  assert.equal(th.summary, 'newest summary');
  assert.equal(th.id, 't5', 'a turn with no threadId names the thread after itself');
  assert.deepEqual(threadOf([turn(5, 95, { threadId: 't3' })], opts).id, 't3');
                                                    
  assert.deepEqual(threadOf([turn(1, 60)], opts), { id: null, summary: null, turns: [] });
                                                      
  assert.deepEqual(threadOf([turn(3, 95, { answer: '' }), turn(2, 93, { error: 'x' }), turn(1, 90)], opts).turns.map((t) => t.id), ['t1']);
                                                                                                  
  const long = (i, atMin, extra = {}) => turn(i, atMin, { answer: 'a'.repeat(400), ...extra });
  const tight = threadOf([long(4, 99), long(3, 98), long(2, 97, { thread: 'kept summary' }), long(1, 96)], { ...opts, maxChars: 900 });
  assert.deepEqual(tight.turns.map((t) => t.id), ['t3', 't4']);
  assert.equal(tight.summary, 'kept summary');
                                                                                      
  const many = threadOf(Array.from({ length: 10 }, (_, k) => turn(10 - k, 99 - k, { question: 'q'.repeat(500), answer: 'a'.repeat(900) })), opts);
  assert.equal(many.turns.length, 6);
  assert.deepEqual([many.turns[0].q.length, many.turns[0].a.length], [300, 400]);
                                                                     
  assert.equal(threadOf([turn(1, 99, { answer: 'a'.repeat(400) })], { ...opts, maxChars: 10 }).turns.length, 1);
});

test('a question that reaches back to the screen is told from one that does not', () => {
  const { BACK_REFERENCE, localThreadSummary } = subject.turn;
  for (const q of ['what did it say?', 'is that error gone now?', 'open the window you showed me', 'same as before', 'try that again']) assert.ok(BACK_REFERENCE.test(q), q);
  for (const q of ['how do I export this as a PDF', 'what is the capital of Portugal', 'point at the bold button']) assert.ok(!BACK_REFERENCE.test(q), q);
  assert.equal(localThreadSummary([{ q: 'how do I export this' }, { q: '  what   is 17 times 23 ' }]), 'You asked about: how do I export this; what is 17 times 23.');
  assert.equal(localThreadSummary([]), null);
});

                                                                                                 

test('a finished task and a question get their earcon; a failure, a cancel and a time-out get none', () => {
  const { earconFor } = subject.tasks;
  assert.equal(earconFor('done'), 'done');
  assert.equal(earconFor('needs-you'), 'needs-you');
  for (const s of ['failed', 'cancelled', 'timed-out', 'running', 'starting']) assert.equal(earconFor(s), null, s);
});

                                                                                      

test('the chosen output device is applied, and one that is gone falls back to the default rather than failing silently', async () => {
  const { applyOutputDevice } = subject.speech;
  const calls = [];
  const fake = (present) => ({ state: 'running', setSinkId: async (id) => { calls.push(id); if (id && !present.includes(id)) throw Object.assign(new Error('not found'), { name: 'NotFoundError' }); } });
  assert.equal(await applyOutputDevice({ state: 'running' }, 'abc'), 'unsupported', 'no setSinkId on this runtime');
  assert.equal(await applyOutputDevice(fake(['abc']), ''), 'default');
  assert.equal(await applyOutputDevice(fake(['abc']), 'abc'), 'applied');
  calls.length = 0;
  assert.equal(await applyOutputDevice(fake(['abc']), 'unplugged'), 'fell-back');
  assert.deepEqual(calls, ['unplugged', ''], 'the failed device is followed by the default, not by silence');
});

                                                                                     

test('every drawing mark is a mark, and nothing else is', () => {
  assert.deepEqual(
    [...MARK_TYPES].sort(),
    ['arrow', 'box', 'callout', 'caption', 'check', 'cross', 'dot', 'edge', 'frame', 'graph', 'group', 'line', 'node', 'note', 'num', 'point', 'shape', 'sheet', 'sheetCallout', 'spotlight', 'strike', 'text', 'timeline', 'underline'],
  );
  assert.equal(isMark({ type: 'frame', target: { kind: 'ref', ref: '1' }, label: '' }), true);
  assert.equal(isMark({ type: 'step', n: 1, label: '' }), false);
  assert.equal(isMark({ type: 'clear' }), false);
  assert.equal(isMark({ type: 'act', name: 'remember', args: {}, raw: '' }), false);
});

                                                                                      

   
                                                                                             
  
                                                                                           
                                                                                               
   
function screen(n, asking) {
  const ocr = [];
  for (let i = 0; i < n; i++) ocr.push({ t: `line ${i}`, x: 10 + (i % 4) * 300, y: 10 + Math.floor(i / 4) * 24, w: 280, h: 18 });
  if (asking) ocr.push(asking);
  const monitor = { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 };
  return {
    shots: [{ monitor, width: 1920, height: 1080 }],
    smart: { monitor, elements: [], ocr, cursor: null },
  };
}

const ASKED_ABOUT = { t: 'THE ANSWER', x: 1700, y: 1000, w: 120, h: 30 };

test('the item next to the cursor is first, so a mark lands on what they mean', () => {
  const { shots, smart } = screen(500, ASKED_ABOUT);
  const refs = buildRefs(shots, smart, 'pixels', { cursor: { x: 1760, y: 1015 } });
  assert.equal(refs[0].label, 'THE ANSWER');
  assert.ok(refs.length <= 260);
});

test('without the ranking that item would have been cut from the list entirely', () => {
                                                                                             
                                                                                   
  const { shots, smart } = screen(500, ASKED_ABOUT);
  const unranked = buildRefs(shots, smart, 'pixels');
  const ranked = buildRefs(shots, smart, 'pixels', { cursor: { x: 1760, y: 1015 } });
  assert.equal(ranked[0].label, 'THE ANSWER');
  assert.equal(unranked.length, 260, 'the budget is still the budget');
  assert.equal(
    unranked.some((r) => r.label === 'THE ANSWER'),
    false,
    'unranked, the item the question is about never reaches the model',
  );
});

                                                                                             

test('a written width lands on the screen at the right length, scaling included', () => {
                                                                                              
                                                                                                
                                                               
  const shot = (scale, width = 1920) => ({ monitor: { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale }, width, height: 1080 });
  assert.equal(widthToOverlay(220, shot(1), 'pixels'), 220);
  assert.equal(Math.round(widthToOverlay(220, shot(1.5), 'pixels')), 147);
                                                                       
  assert.equal(widthToOverlay(110, shot(1, 960), 'pixels'), 220);
                                                                                             
  assert.equal(widthToOverlay(100, shot(1, 960), 'norm1000'), 192);
  assert.equal(Math.round(widthToOverlay(100, shot(2), 'norm1000')), 96);
});

test('a mark on the second monitor resolves against that monitor, in its own overlay space', async () => {
                                                                                                
                                                                                               
  const shots = [
    { monitor: { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 }, width: 1920, height: 1080 },
    { monitor: { id: 2, x: 1920, y: 0, w: 2560, h: 1440, scale: 2 }, width: 1280, height: 720 },
  ];
  const d = parseDirective('[FRAME:100,100,300,200:that panel:screen2]');
  const r = await resolvePlace(d.target, shots, [], 'pixels', false, d.label);
                                                                                                 
  assert.equal(r.point.monitor.id, 2);
  assert.equal(r.rect.x, 2120);
  const o = rectToOverlay(r.rect, r.point.monitor);
                                                                                  
  assert.equal(o.x, 100);
  assert.equal(o.y, 100);
  assert.equal(o.w, 200);
});

test('a coordinate outside the picture is a miss, not a corner', async () => {
                                                                                                
                                                                                              
                                                                         
  const shots = [{ monitor: { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 }, width: 1920, height: 1080 }];
  const at = async (raw, coords = 'pixels') => resolvePlace(parseDirective(raw).target, shots, [], coords, false);
  assert.equal(await at('[POINT:5000,3000:Ask Wren box]'), null);
  assert.equal(await at('[POINT:-400,-200:off the left]'), null);
  assert.equal(await at('[BOX:1800,900,4000,3000:way past the edge]'), null);
  assert.equal(await at('[POINT:1400,500:past 1000]', 'norm1000'), null);

                                                                                           
  const edge = await at('[POINT:1960,1100:just past]');
  assert.deepEqual([edge.point.x, edge.point.y], [1919, 1079]);
                                        
  const mid = await at('[POINT:960,540:middle]');
  assert.deepEqual([mid.point.x, mid.point.y], [960, 540]);
});

test('a mark pointed at a screen item that does not exist is not placed', async () => {
  const d = parseDirective('[CHECK:#99]');
  const shots = [{ monitor: { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 }, width: 1920, height: 1080 }];
  assert.equal(await resolvePlace(d.target, shots, [], 'pixels', false), null);
                                                           
  const refs = [{ id: '99', label: 'Export', kind: 'button', x: 100, y: 200, w: 80, h: 20, screen: 1 }];
  const r = await resolvePlace(d.target, shots, refs, 'pixels', false);
  assert.deepEqual([r.point.x, r.point.y], [140, 210]);
});

test('the region they drew lands in the right space on a second monitor', () => {
                                                                                                                                                                               



  const monitor = { id: 2, x: 1920, y: 0, w: 2560, h: 1440, scale: 1 };
  const shots = [
    { monitor: { id: 1, x: 0, y: 0, w: 1920, h: 1080, scale: 1 }, width: 1920, height: 1080 },
    { monitor, width: 2560, height: 1440 },
  ];
  const inside = { t: 'INSIDE', x: 600, y: 600, w: 80, h: 24 };                                        
  const ocr = [{ t: 'far away', x: 20, y: 20, w: 100, h: 18 }, inside];
  const smart = { monitor, elements: [], ocr, cursor: null };
  const physical = { x: 2480, y: 560, w: 200, h: 120, monitor: 2 };                         

                                                                                                
  const cx = inside.x + inside.w / 2;
  assert.equal(cx >= physical.x && cx <= physical.x + physical.w, false);

  const refs = buildRefs(shots, smart, 'pixels', { marked: physical });
  assert.equal(refs[0].label, 'INSIDE');
  assert.equal(refs[0].marked, true);

                                                                                            
                                                                    
  const elsewhere = buildRefs(shots, smart, 'pixels', { marked: { ...physical, monitor: 1 } });
  assert.equal(
    elsewhere.some((r) => r.marked),
    false,
  );
});

test('what they drew around beats everything else, and says so', () => {
  const inside = { t: 'INSIDE', x: 600, y: 600, w: 80, h: 24 };
  const { shots, smart } = screen(300, inside);
  const refs = buildRefs(shots, smart, 'pixels', { marked: { x: 560, y: 560, w: 200, h: 120 } });
  assert.equal(refs[0].label, 'INSIDE');
  assert.equal(refs[0].marked, true);
                                                                                           
                                                                            
  const last = refs.findLastIndex((r) => r.marked);
  assert.equal(
    refs.slice(0, last + 1).every((r) => r.marked),
    true,
    'the marked items are a block at the front of the list',
  );
  assert.ok(refs.filter((r) => r.marked).length < 10, 'a drawn region is small, so few items are in it');
});
