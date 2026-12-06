                                                         
  
                                            







import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

                                                                                                  
                                                                                            
globalThis.window ??= globalThis;
globalThis.addEventListener ??= () => {};
globalThis.removeEventListener ??= () => {};
globalThis.__TAURI_INTERNALS__ ??= { transformCallback: () => 1, unregisterCallback() {}, invoke: async (cmd) => (cmd === 'settings_get' ? {} : null) };
const base = 'https://huggingface.co/onnx-community/Kokoro-82M-v1.0-ONNX/resolve/main/';
const files = ['onnx/model_fp16.onnx', 'config.json', 'tokenizer.json', 'tokenizer_config.json', 'voices/af_heart.bin'];
globalThis.caches = {
  keys: async () => ['transformers-cache'],
  open: async () => ({ keys: async () => files.map((f) => ({ url: base + f })) }),
};
const pc = { voices: [] };
globalThis.speechSynthesis = { getVoices: () => pc.voices, addEventListener() {}, removeEventListener() {}, speak() {}, cancel() {} };

const { voicelang: vl, voices, picker } = await loadTogether({ voicelang: 'shared/brain/voicelang.ts', voices: 'shared/brain/voices.ts', picker: 'src/ui/voicepicker.tsx' });

const DAVID = { name: 'Microsoft David', lang: 'en-US' };
const HELENA = { name: 'Microsoft Helena', lang: 'es-ES' };
const ELVIRA = { name: 'Microsoft Elvira Online (Natural) - Spanish (Spain)', lang: 'es-ES' };
const SABINA = { name: 'Microsoft Sabina', lang: 'es-MX' };
const HORTENSE = { name: 'Microsoft Hortense', lang: 'fr-FR' };
const HARUKA = { name: 'Microsoft Haruka', lang: 'ja-JP' };

test('English, and what cannot be told, is no language: nothing moves on it', () => {
  const stays = [
    'Sure, I can help with that.',
    'The file is in your Downloads folder.',
    'Open Settings, then click Display.',
    'Done.',
    'OK',
    '',
    '42',
    'npm run build',
    'const total = items.length;',
                                                    
    'The Spanish phrase hola, cómo estás means hello, how are you.',
    'Open the Los Angeles folder and press San José.',
    'Los Angeles, San Francisco and Las Vegas are in the west.',
    'El Niño is the warm phase of the cycle.',
    'Casa del Mar has a new menu.',
    'In French, merci beaucoup means thank you very much.',
    'Señor García called about the invoice.',
    'The de facto standard is JSON.',
    'Type que tal into the box, then press Enter.',
    'Voilà, the build is green.',
    'Schadenfreude is a German word.',
                                                                                    
    'In Spanish you say: el archivo está en la carpeta.',
    'The Vietnamese for thank you is cảm ơn bạn.',
                                                                         
    'Las Vegas, El Paso, Reno.',
                                                                             
    'MacBook Pro, iPad Air, El Capitan, La Jolla, Los Gatos, Mavericks, Yosemite, Sierra, Mojave, Catalina, Monterey, Ventura, Sonoma.',
                          
    'Sí.',
    'Bonjour.',
    'Claro que sí',
                                                   
    'Para que se como',
  ];
  for (const s of stays) assert.equal(vl.textLanguage(s), '', `read as a language: ${JSON.stringify(s)}`);
});

test('an answer plainly in another language written in Latin letters is told from its small words', () => {
  const told = [
    ['es', 'Claro, puedo ayudarte con eso.'],
    ['es', 'El archivo está en la carpeta de descargas.'],
    ['es', '¡Hola! ¿En qué puedo ayudarte hoy?'],
    ['es', 'Abre Settings y luego haz clic en Display.'],
    ['es', 'Puedo Ayudarte Con Eso, Claro.'],
    ['es', '¡Sí, claro!'],
                                                                           
    ['es', 'El archivo está en la carpeta 東京.'],
    ['pt', 'Claro, posso ajudar com isso.'],
    ['pt', 'O arquivo está na pasta de downloads, você pode abrir agora.'],
    ['it', 'Certo, posso aiutarti con questo.'],
    ['it', 'Il file è nella cartella dei download.'],
    ['fr', 'Bien sûr, je peux vous aider avec ça.'],
    ['fr', 'Le fichier est dans le dossier des téléchargements.'],
    ['de', 'Natürlich, ich kann dir dabei helfen.'],
    ['de', 'Die Datei ist im Ordner für Downloads.'],
    ['nl', 'Natuurlijk, ik kan je daarmee helpen.'],
    ['sv', 'Självklart, jag kan hjälpa dig med det.'],
    ['tr', 'Tabii, bu konuda sana yardımcı olabilirim.'],
    ['vi', 'Tất nhiên, tôi có thể giúp bạn việc đó.'],
  ];
  for (const [lang, s] of told) assert.equal(vl.textLanguage(s), lang, JSON.stringify(s));
});

test('another script is told by its letters, and a few of them in an English sentence are not', () => {
  assert.equal(vl.textLanguage('Конечно, я могу помочь с этим.'), 'ru');
  assert.equal(vl.textLanguage('Звісно, я можу допомогти з цим, їжак.'), 'uk');
  assert.equal(vl.textLanguage('もちろん、お手伝いできます。'), 'ja');
  assert.equal(vl.textLanguage('東京都は日本の首都です。'), 'ja', 'Chinese characters with kana are Japanese');
  assert.equal(vl.textLanguage('当然，我可以帮你。'), 'zh');
  assert.equal(vl.textLanguage('물론이죠, 도와드릴게요.'), 'ko');
  assert.equal(vl.textLanguage('بالتأكيد، يمكنني المساعدة.'), 'ar');
  assert.equal(vl.textLanguage('ज़रूर, मैं मदद कर सकता हूँ।'), 'hi');
  assert.equal(vl.textLanguage('Φυσικά, μπορώ να βοηθήσω.'), 'el');
  assert.equal(vl.textLanguage('The word for thanks is спасибо in Russian.'), '', 'a quoted word moved an English answer');
  assert.equal(vl.textLanguage('Tokyo is written 東京.'), '');
  assert.equal(vl.textLanguage('日本'), '', 'two letters are not an answer');
  assert.equal(vl.textLanguage('日本語'), 'zh', 'three characters with no kana read as Chinese');
  assert.equal(vl.textLanguage('π is about 3.14159'), '');
});

test('a first chunk too short to tell is read on from only when it could be another language', () => {
                                                                           
  for (const s of ['Por supuesto,', 'Claro que sí,', 'Sí,', 'Ça va,', 'La La Land,', 'Natürlich,', 'Bien,']) assert.equal(vl.mightBeOther(s), true, `not read on from: ${JSON.stringify(s)}`);
                                                                                       
  for (const s of ['I can do that,', 'Got it,', 'Sure, here you go:', 'Opening Spotify now.', 'Done.', 'Okay, no problem,', 'Absolutely, yes,', 'The file is here,', 'Voilà, here it is:', '', '42.']) {
    assert.equal(vl.mightBeOther(s), false, `an English opener would wait: ${JSON.stringify(s)}`);
  }
                                                         
  assert.equal(vl.mightBeOther('Claro, puedo ayudarte con eso.'), false);
  assert.equal(vl.mightBeOther('もちろん、お手伝いできます。'), false);
});

test('what each kind of voice can speak', () => {
  const here = [DAVID, HELENA];
  for (const v of ['kokoro:af_heart', 'phonon:hadley']) {
    assert.equal(vl.speaks(v, 'en', here), true);
    assert.equal(vl.speaks(v, 'es', here), false, `${v} was taken to speak Spanish`);
  }
  for (const v of ['eleven:abc', 'gemini:Kore', 'openai:alloy']) assert.equal(vl.speaks(v, 'ja', here), true, 'a hosted voice reads any language');
  assert.equal(vl.speaks('system:Microsoft Helena', 'es', here), true);
  assert.equal(vl.speaks('system:Microsoft Helena', 'fr', here), false);
  assert.equal(vl.speaks('system:Microsoft David', 'es', here), false);
  assert.equal(vl.speaks('system:default', 'es', here), false, 'the default Windows voice is the English one');
  assert.equal(vl.speaks('system:default', 'en', here), true);
  assert.equal(vl.speaks('system:A voice that was removed', 'es', here), false);
  assert.equal(vl.baseLang('es-MX'), 'es');
  assert.equal(vl.baseLang('pt_BR'), 'pt');

                                                                                               
                                                                                                 
  const english = [DAVID, { name: 'Microsoft Zira', lang: 'en-US' }, { name: 'Microsoft Hazel', lang: 'en-GB' }];
  for (const v of ['kokoro:af_heart', 'phonon:hadley', 'system:Microsoft David', 'system:default']) {
    assert.equal(vl.couldMove(v, english), false, `${v} could move on a PC with English voices alone`);
    assert.equal(vl.couldMove(v, []), false);
    assert.equal(vl.couldMove(v, [DAVID, HELENA]), true, `${v} could not move with a Spanish voice installed`);
  }
  for (const v of ['eleven:abc', 'gemini:Kore', 'openai:alloy']) assert.equal(vl.couldMove(v, [DAVID, HELENA, HARUKA]), false, `${v} reads every language and was taken to move`);
  assert.equal(vl.couldMove('system:Microsoft Helena', [DAVID, HELENA]), true, 'a Spanish voice chosen and an English one installed');
  assert.equal(vl.couldMove('system:Microsoft Helena', [HELENA, SABINA]), false);
});

test('the answer moves only when it is plainly another language, its voice cannot speak it, and Windows has one that can', () => {
  const SPANISH = 'Claro, puedo ayudarte con eso.';
                                                                    
  assert.deepEqual(vl.fitVoice(SPANISH, 'kokoro:af_heart', [DAVID, HELENA]), { move: 'system:Microsoft Helena', language: 'es', why: 'moved' });
  assert.equal(vl.fitVoice(SPANISH, 'phonon:hadley', [DAVID, HELENA]).move, 'system:Microsoft Helena');
  assert.equal(vl.fitVoice(SPANISH, 'system:Microsoft David', [DAVID, HELENA]).move, 'system:Microsoft Helena');
  assert.equal(vl.fitVoice(SPANISH, 'system:default', [DAVID, SABINA]).move, 'system:Microsoft Sabina', 'another country\'s Spanish is Spanish');
                                                                                    
  assert.equal(vl.fitVoice(SPANISH, 'kokoro:af_heart', [DAVID, HELENA, ELVIRA]).move, `system:${ELVIRA.name}`);
  assert.equal(vl.fitVoice('もちろん、お手伝いできます。', 'kokoro:af_heart', [DAVID, HELENA, HARUKA]).move, 'system:Microsoft Haruka');
                                                                                      
  assert.deepEqual(vl.fitVoice(SPANISH, 'kokoro:af_heart', [DAVID]), { move: null, language: 'es', why: 'none' });
  assert.deepEqual(vl.fitVoice(SPANISH, 'kokoro:af_heart', [DAVID, HORTENSE]), { move: null, language: 'es', why: 'none' });
  assert.deepEqual(vl.fitVoice(SPANISH, 'kokoro:af_heart', []), { move: null, language: 'es', why: 'none' });
                                            
  assert.deepEqual(vl.fitVoice(SPANISH, 'system:Microsoft Helena', [DAVID, HELENA, ELVIRA]), { move: null, language: 'es', why: 'speaks' });
  for (const v of ['eleven:abc', 'gemini:Kore', 'openai:alloy']) assert.deepEqual(vl.fitVoice(SPANISH, v, [DAVID, HELENA]), { move: null, language: 'es', why: 'speaks' }, `${v} was moved off for a Windows voice`);
                                                                            
  for (const s of ['Sure, I can help with that.', 'Open the Los Angeles folder and press San José.', '', 'Done.']) {
    assert.deepEqual(vl.fitVoice(s, 'kokoro:af_heart', [DAVID, HELENA, HORTENSE, HARUKA]), { move: null, language: '', why: 'unsure' });
    assert.deepEqual(vl.fitVoice(s, 'system:Microsoft Helena', [DAVID, HELENA]), { move: null, language: '', why: 'unsure' }, 'an English answer is not moved off a voice the operator chose');
  }
  for (const s of [SPANISH, 'Bien sûr, je peux vous aider avec ça.']) {
    const fit = vl.fitVoice(s, 'kokoro:af_heart', [DAVID, HELENA, HORTENSE]);
    assert.match(fit.move, /^system:/);
  }
});

test('languages have names, a sample line of their own, and rows are grouped by them with English first', () => {
  assert.equal(vl.languageName('es-MX'), 'Spanish');
  assert.equal(vl.languageName('en-GB'), 'English');
  assert.equal(vl.languageName('xx-YY'), 'XX');
  assert.equal(vl.languageName(''), 'English');
  assert.match(vl.sampleLine('es-ES'), /^Hola/);
  assert.match(vl.sampleLine('fr-CA'), /^Bonjour/);
  assert.equal(vl.sampleLine('en-US'), 'Hi, this is how I sound when I answer you.');
  assert.equal(vl.sampleLine(undefined), vl.sampleLine('en'));
  assert.equal(vl.sampleLine('xx'), vl.sampleLine('en'), 'a language with no line of its own is not left silent');
                                                                                               
  for (const lang of ['es', 'fr', 'de', 'pt', 'it', 'ru', 'ja', 'ko', 'zh', 'hi', 'ar', 'uk', 'vi', 'sv']) assert.equal(vl.textLanguage(vl.sampleLine(lang)), lang, `the ${lang} sample`);
  assert.equal(vl.textLanguage(vl.sampleLine('en')), '');

  const rows = [
    { id: 'a', lang: 'en-US' },
    { id: 'b', lang: 'es-ES' },
    { id: 'c', lang: 'en-GB' },
    { id: 'd', lang: 'fr-FR' },
    { id: 'e' },
    { id: 'f', lang: 'es-MX' },
    { id: 'g', lang: 'nl-NL' },
  ];
  assert.deepEqual(vl.byLanguage(rows).map((r) => [r.name, r.items.map((v) => v.id).join('')]), [['English', 'ace'], ['Dutch', 'g'], ['French', 'd'], ['Spanish', 'bf']], 'English leads, then the languages by name');
  assert.deepEqual(vl.byLanguage([{ id: 'a', lang: 'en-US' }, { id: 'c', lang: 'en-GB' }]).length, 1, 'two accents of one language are one run');
  assert.deepEqual(vl.byLanguage([]), []);
});

test('the list offers every Windows voice, of any language, and the picker groups a place with more than one language by language', async () => {
  const here = (list) => list.filter((v) => v.local);
  const shape = (groups) => groups.map((g) => [g.title, g.where, g.lead, g.items.map((v) => v.id.replace(/^system:Microsoft /, '').replace(/^kokoro:/, 'k:')).join(' ')]);

                                                                                                 
  pc.voices = [{ name: 'Microsoft David', lang: 'en-US' }, { name: 'Microsoft Zira', lang: 'en-US' }];
  const english = await voices.list([]);
  const one = picker.languageGroups([{ key: 'here', title: 'On this PC', items: here(english) }, { key: 'online', title: 'Online', items: [] }].filter((g) => g.items.length));
  assert.equal(one.length, 1);
  assert.deepEqual([one[0].key, one[0].where, one[0].title, one[0].lead], ['here', 'here', 'On this PC', true], 'a PC with English voices only was drawn differently');
  assert.equal(one[0].items.length, here(english).length);

                                                                             
  pc.voices = [DAVID, HELENA, { name: 'Microsoft Denise Online (Natural) - French (France)', lang: 'fr-FR' }];
  const list = await voices.list([]);
  const helena = list.find((v) => v.id === 'system:Microsoft Helena');
  assert.ok(helena, 'a Windows voice of another language was left out of the list');
  assert.deepEqual([helena.lang, helena.local, helena.realistic, helena.needs], ['es-ES', true, false, undefined]);
  assert.equal(list.find((v) => /Denise/.test(v.id))?.realistic, true);
  const groups = picker.languageGroups([{ key: 'here', title: 'On this PC', items: here(list) }]);
  assert.deepEqual(groups.map((g) => g.title), ['On this PC, English', 'On this PC, French', 'On this PC, Spanish']);
  assert.deepEqual(groups.map((g) => g.lead), [true, false, false], 'the rows for voices not downloaded yet belong to the first group only');
  assert.equal(groups.every((g) => g.where === 'here'), true);
  assert.equal(new Set(groups.map((g) => g.key)).size, 3, 'two groups share a key');
  assert.equal(groups[0].items.some((v) => v.engine === 'kokoro') && groups[0].items.some((v) => v.id === 'system:Microsoft David'), true);
  assert.deepEqual(shape(groups).slice(1).map((g) => g[3]), ['Denise Online (Natural) - French (France)', 'Helena']);
  assert.equal(groups.reduce((n, g) => n + g.items.length, 0), here(list).length, 'a voice was lost or drawn twice');
                                                                 
  const online = picker.languageGroups([{ key: 'online', title: 'Online', items: (await voices.list(['gemini_key', 'openai_key'])).filter((v) => !v.local) }]);
  assert.deepEqual(online.map((g) => g.title), ['Online']);
                                                                             
  const labelled = [{ id: 'eleven:a', lang: 'en-US' }, { id: 'eleven:b', lang: 'es' }, { id: 'eleven:c', lang: 'english' }];
  assert.deepEqual(picker.languageGroups([{ key: 'online', title: 'Online', items: labelled }]).map((g) => [g.title, g.items.length]), [['Online', 3]]);

                                                                
  assert.match(picker.previewLine(helena), /^Hola/);
  assert.match(picker.previewLine(list.find((v) => /Denise/.test(v.id))), /^Bonjour/);
  assert.equal(picker.previewLine(list.find((v) => v.id === 'kokoro:af_heart')), 'Hi, this is how I sound when I answer you.');
  assert.equal(picker.previewLine(undefined), 'Hi, this is how I sound when I answer you.');
});
