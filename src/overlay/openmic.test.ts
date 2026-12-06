                                                    
  
                                                                                                   
                                                                        
                                                                                                 
import { test } from 'node:test';
import assert from 'node:assert/strict';

type Mod = typeof import('../../shared/brain/recorder');
const { openMic } = (await import(new URL('../../shared/brain/recorder.ts', import.meta.url).href)) as Mod;

type Audio = { deviceId?: { exact?: string; ideal?: string } } & Record<string, unknown>;

function fakeDevices(fail?: (audio: Audio) => string | null) {
  const asked: Audio[] = [];
  const md = {
    getUserMedia: async (c: { audio: Audio }) => {
      asked.push(c.audio);
      const name = fail?.(c.audio);
      if (name) throw Object.assign(new Error(name), { name });
      return { id: c.audio.deviceId?.exact ?? 'default' } as unknown as MediaStream;
    },
  };
  Object.defineProperty(globalThis.navigator, 'mediaDevices', { value: md, configurable: true });
  return asked;
}

test('a chosen microphone is asked for as exact, with the voice settings kept', async () => {
  const asked = fakeDevices();
  const s = (await openMic('mic-2')) as unknown as { id: string };
  assert.equal(s.id, 'mic-2');
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].deviceId, { exact: 'mic-2' });
  assert.equal(asked[0].echoCancellation, true);
});

test('no choice opens the default without naming a device', async () => {
  const asked = fakeDevices();
  await openMic('');
  assert.equal(asked.length, 1);
  assert.equal(asked[0].deviceId, undefined);
});

for (const gone of ['OverconstrainedError', 'NotFoundError']) {
  test(`a chosen microphone that is gone (${gone}) falls back to the default`, async () => {
    const asked = fakeDevices((a) => (a.deviceId ? gone : null));
    const s = (await openMic('unplugged')) as unknown as { id: string };
    assert.equal(s.id, 'default');
    assert.equal(asked.length, 2);
    assert.equal(asked[1].deviceId, undefined);
  });
}

test('a refusal reaches the caller instead of quietly opening another microphone', async () => {
  const asked = fakeDevices(() => 'NotAllowedError');
  await assert.rejects(openMic('mic-2'), { name: 'NotAllowedError' });
  assert.equal(asked.length, 1);
});
