                                                  
  
                                                                                           
                                                                                                 
                                                                                              
                                         
  
                                           
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

const { directives: d } = await loadTogether({ directives: 'shared/brain/directives.ts' });

function run(text, cuts = []) {
  const out = { said: '', acts: [], rejected: [] };
  const s = new d.DirectiveStream(
    (seg) => {
      if (seg.type === 'text') out.said += seg.text;
      else if (seg.type === 'dir' && seg.dir.type === 'act') out.acts.push(seg.dir);
    },
    (tag, reason) => out.rejected.push(`${tag}: ${reason}`),
  );
  let at = 0;
  for (const c of [...cuts, text.length]) {
    s.push(text.slice(at, c));
    at = c;
  }
  s.end();
  return out;
}

const steps = [
  { do: 'click', what: 'Settings tab' },
  { do: 'click', what: 'Display name field' },
  { do: 'type', what: 'Display name field', text: 'Quarterly report' },
  { do: 'click', what: 'Save' },
];
const example = `On it. [ACT:plan ${JSON.stringify({ steps })}] [ACT:click {"ref":"#4","what":"Settings tab"}] Starting now.`;

test('a plan directive arrives with every step, before the click that follows it', () => {
  const r = run(example);
  assert.deepEqual(r.rejected, []);
  assert.equal(r.acts.length, 2, `parsed ${r.acts.length} actions from: ${JSON.stringify(r)}`);
  assert.equal(r.acts[0].name, 'plan');
  assert.deepEqual(r.acts[0].args.steps, steps);
  assert.equal(r.acts[1].name, 'click');
                                    
  assert.doesNotMatch(r.said, /ACT|steps|Settings tab|\[|\]|\{|\}/);
  assert.match(r.said, /On it\./);
  assert.match(r.said, /Starting now\./);
  assert.doesNotMatch(d.stripDirectives(example), /ACT|steps|\[|\{/);
});

test('typed text with brackets and braces in it does not end the directive early', () => {
  const tricky = [
    { do: 'click', what: 'Notes field' },
    { do: 'type', what: 'Notes field', text: 'see [draft] and {final}] }] "quoted" \\ done' },
    { do: 'click', what: 'Save' },
  ];
  const text = `Sure. [ACT:plan ${JSON.stringify({ steps: tricky })}] Then I will go on.`;
  const r = run(text);
  assert.deepEqual(r.rejected, []);
  assert.equal(r.acts.length, 1, JSON.stringify(r));
  assert.deepEqual(r.acts[0].args.steps, tricky);
  assert.doesNotMatch(r.said, /draft|final|ACT|steps/);
  assert.match(r.said, /Then I will go on\./);
});

test('the same answer split anywhere in the stream parses the same', () => {
  const whole = run(example);
  for (let i = 1; i < example.length; i++) {
    const r = run(example, [i]);
    assert.equal(r.acts.length, 2, `split at ${i}: ${r.acts.length} actions`);
    assert.deepEqual(r.acts[0].args.steps, steps, `split at ${i}`);
    assert.equal(r.said.replace(/\s+/g, ' ').trim(), whole.said.replace(/\s+/g, ' ').trim(), `split at ${i}`);
  }
                                                                       
  const from = example.indexOf('[ACT:plan');
  for (let i = from + 1; i < from + 60; i += 7) {
    const r = run(example, [i, i + 5]);
    assert.deepEqual(r.acts[0]?.args.steps, steps, `split at ${i} and ${i + 5}`);
  }
});
