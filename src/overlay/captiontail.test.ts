                                                                    
  
                                              
import test from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('./captiontail.ts');
const captionMod = (await import(new URL('./captiontail.ts', import.meta.url).href)) as Mod;
const { captionTail, CAPTION_MAX } = captionMod;

test('the sentence being written is the line', () => {
  assert.equal(captionTail('A jet engine pulls in air. It squeezes the air and burns fuel in'), 'It squeezes the air and burns fuel in');
  assert.equal(captionTail('One sentence only, still going'), 'One sentence only, still going');
  assert.equal(captionTail('Done here. And done there.'), 'And done there.');
});

test('a sentence that has barely begun keeps the one before it', () => {
  assert.equal(captionTail('The fan pushes air around the core. Most'), 'The fan pushes air around the core. Most');
  assert.equal(captionTail('The fan pushes air around the core. Most of the'), 'Most of the');
});

test('markup, code and directives are not shown', () => {
  assert.equal(captionTail('## Heading\n\n- **Bold** point with `code` and a [link](https://example.com) here'), 'Bold point with code and a link here');
  assert.equal(captionTail('Opening it now. [ACT:open {"target":"https://example.com"}] It should be up'), 'It should be up');
  assert.equal(captionTail('Here is the script.\n```js\nconst x = 1;\n```\nRun it with node'), 'Run it with node');
  assert.equal(captionTail('Here is the script.\n```js\nconst x = 1;'), 'Here is the script.', 'a code block still being written shows nothing of itself');
  assert.equal(captionTail('Pointing at it [POINT:120,300'), 'Pointing at it');
});

test('a long sentence keeps its end, from a word boundary', () => {
  const long = `${'word '.repeat(60)}end`;
  const line = captionTail(long);
  assert.ok(line.length <= CAPTION_MAX, String(line.length));
  assert.ok(line.endsWith('word end'));
  assert.ok(line.startsWith('word '), 'the line begins inside a word');
});

test('names with underscores and tables read as words', () => {
  assert.equal(captionTail('Set `max_tokens` and then call read_file on it'), 'Set max_tokens and then call read_file on it');
  assert.equal(captionTail('This is _really_ the point, _honestly_.'), 'This is really the point, honestly.');
  assert.equal(captionTail('| Part | Job |\n|---|:--:|\n| Fan | Moves air'), 'Fan Moves air');
  assert.equal(captionTail('Above the rule.\n\n---\n\nBelow the rule it carries on'), 'Below the rule it carries on');
});

test('a very long answer is read from its end, and stays quick on hostile text', () => {
  const { CAPTION_READ } = captionMod;
  const long = `${'Earlier sentence that is long gone. '.repeat(400)}\nThe last line is the one shown`;
  assert.ok(long.length > CAPTION_READ * 4);
  assert.equal(captionTail(long), 'The last line is the one shown');
                                                                                            
  const code = `Here it is.\n\`\`\`js\n${'const value = compute(value);\n'.repeat(300)}`;
  assert.equal(captionTail(code), '', 'the inside of a code block was shown');
  assert.equal(captionTail(`${code}\`\`\`\nThat is the whole script`), 'That is the whole script');
                                                                              
                    
  for (const hostile of ['['.repeat(20_000), '[x]('.repeat(8_000), '`'.repeat(20_000), '[ACT:'.repeat(6_000)]) {
    const t0 = performance.now();
    captionTail(hostile);
    const ms = performance.now() - t0;
    assert.ok(ms < 40, `${hostile.slice(0, 6)}: ${ms.toFixed(1)} ms`);
  }
});

test('nothing in, nothing out', () => {
  assert.equal(captionTail(''), '');
  assert.equal(captionTail('  \n '), '');
  assert.equal(captionTail('[ACT:remember {"text":"x"}]'), '');
});
