                                                                                                                                                                                                                                                                                             
  
                                              








import test from 'node:test';
import assert from 'node:assert/strict';
import { loadTogether } from './load.mjs';

globalThis.window ??= globalThis;
const { history } = await loadTogether({ history: 'shared/brain/history.ts' });

const MIN = 60_000;
const now = 10_000 * MIN;
const opts = { maxTurns: 6, maxChars: 6000, idleMs: 30 * MIN, withinMs: 4 * 60 * MIN, now, closedAt: now - 1 * MIN };
const turn = (id, minsAgo, question, answer, thread) => ({ id, at: now - minsAgo * MIN, kind: 'voice', question, answer, provider: 'p', model: 'm', ...(thread ? { thread } : {}) });
                                                                       
const older = turn('old', 150, 'What is the capital of Australia?', 'Canberra.');

const chats = {
  solar: (m) => turn('solar', m, 'How do solar panels turn sunlight into electricity?', 'Photovoltaic cells free electrons when light hits silicon, which makes a current.', 'How solar panels make electricity from sunlight.'),
  python: (m) => turn('python', m, 'How does a list comprehension work in Python?', 'It builds a list from an expression and a for clause, like [x * 2 for x in nums].', 'Python list comprehensions.'),
  sistine: (m) => turn('sistine', m, 'Who painted the Sistine Chapel ceiling?', 'Michelangelo, between 1508 and 1512.', 'Who painted the Sistine Chapel ceiling: Michelangelo.'),
  cities: (m) => turn('cities', m, 'Chart the population of the five largest US cities.', 'New York, Los Angeles, Chicago, Houston and Philadelphia, charted.', 'A chart of the five largest US cities by population.'),
  sourdough: (m) => turn('sourdough', m, "What's a good beginner sourdough recipe?", 'Flour, water, salt and starter; mix, stretch and fold, then bake at 250 C.', 'A beginner sourdough recipe.'),
  heat: (m) => turn('heat', m, 'Show me a heat map of the average monthly high temperature in Chicago for 2022 and 2023.', 'Here are the monthly highs; July was warmest in both years.', 'Chicago monthly average highs for 2022 and 2023, as a heat map.'),
  plates: (m) => turn('plates', m, 'Explain how plate tectonics moves the continents.', 'Mantle convection drags the plates a few centimetres a year.', 'How plate tectonics moves continents.'),
  gas: (m) => turn('gas', m, 'Chart the yearly average US regular gasoline price from 2015 through 2024.', 'It peaked at $3.95 in 2022 and fell to $3.30 in 2024.', 'Yearly average US gasoline prices 2015 to 2024, charted.'),
  headphones: (m) => turn('headphones', m, 'How do noise-cancelling headphones work?', 'Microphones hear the noise and the speakers play its opposite, so the two cancel.', 'How noise-cancelling headphones work.'),
  basil: (m) => turn('basil', m, "What's the best way to store fresh basil?", 'Stems in a glass of water on the counter, loosely covered.', 'Storing fresh basil.'),
  mrna: (m) => turn('mrna', m, 'How do mRNA vaccines train the immune system?', 'They give cells a short recipe for one viral protein, and the immune system learns it.', 'How mRNA vaccines train the immune system.'),
};

                                                                                                 
const PAIRS = [
  ['follow-up: pronoun after a topic', chats.solar(20), 'And do they still work on cloudy days?', true],
  ['follow-up: "what about" the same thing', chats.python(8), 'What about doing the same thing with a dictionary?', true],
                                                                                     
                                                                                       
  ['bare pronouns, no shared word: him and it', chats.sistine(35), 'How long did it take him to finish it?', false],
  ['follow-up: add to that chart', chats.cities(12), 'Can you add Phoenix to that chart?', true],
  ['follow-up: back to it from earlier', chats.sourdough(50), 'Go back to the sourdough recipe from earlier, how long should the dough rise?', true],
                                                                                                         

  ['same topic within 30 min: solar cost (M9)', chats.solar(15), 'How much does it cost to install solar panels on a house in Texas?', true],
  ['same topic within 30 min: other years of Chicago highs (build 77, M9)', chats.heat(3), 'Make a grid of the average high temperature in Chicago for every month of 2020 and 2021.', true],
  ['new on a shared topic: plate speed', chats.plates(40), 'How fast do tectonic plates move each year?', false],
  ['new on a shared topic: a Python script', chats.python(25), 'Write a Python script that renames every file in a folder.', false],
  ['new on a shared topic: older gas prices (build 77)', chats.gas(60), 'Chart the yearly average US gasoline price from 2000 to 2010.', false],
                                                                                           
                                                                                            
                                  
  ['same topic at 5 min resumes', chats.headphones(5), 'Do noise-cancelling headphones damage your hearing?', true],
  ['same topic at 20 min resumes', chats.basil(20), 'How long does fresh basil last in the fridge?', true],
  ['same topic at 45 min starts fresh', chats.mrna(45), 'Do mRNA vaccines change the immune system for good?', false],
  ['a word-for-word re-ask at 10 min resumes', chats.gas(10), 'Chart the yearly average US regular gasoline price from 2015 through 2024.', true],
  ['a word-for-word re-ask at 45 min starts fresh', chats.gas(45), 'Chart the yearly average US regular gasoline price from 2015 through 2024.', false],
];

for (const [name, chat, question, resumes] of PAIRS) {
  test(name, () => {
    const c = history.conversationOf([chat, older], question, opts);
    if (resumes) {
      assert.ok(c.resumed, `"${question}" started a new chat`);
      assert.equal(c.thread.id, chat.id, `"${question}" went to ${c.thread.id}`);
      assert.deepEqual(c.thread.turns.map((t) => t.id), [chat.id], 'the earlier exchange was not carried');
    } else {
      assert.equal(c.resumed, null, `"${question}" returned to ${c.thread.id} on ${c.resumed?.shared}`);
      assert.equal(c.thread.turns.length, 0, 'an earlier exchange was carried into a new chat');
    }
  });
}

                                                             
test('an explicit return with many new words still finds its chat (VISUALS 01:50)', () => {
  const lift = turn('lift', 120, "What's a good beginner deadlift program?", 'Three days a week, three sets of five.', 'A beginner deadlift program.');
  const c = history.conversationOf([lift, older], 'Going back to the deadlift program you gave me earlier, how many sets on day two?', opts);
  assert.equal(c.thread.id, 'lift');
  assert.equal(c.resumed?.shape, 'strong');
});

test('an "it" whose subject is the "to" clause is not a follow-up (VISUALS 01:50)', () => {
  const rain = turn('rain', 20, 'Is it going to rain in Seattle tomorrow?', 'Light rain is likely in the afternoon.', 'Rain in Seattle tomorrow.');
  assert.equal(history.conversationOf([rain, older], 'Is it expensive to visit Iceland in winter?', opts).resumed, null);
  for (const q of ['Is it expensive to visit Iceland in winter?', "It's hard to say which is better.", 'Is it safe to swim after eating?', 'Is it going to snow?']) assert.equal(history.followUpShape(q), null, q);
  for (const q of ['Can you send it to me?', 'How long did it take him to finish it?', 'Is it broken?']) assert.equal(history.followUpShape(q), 'weak', q);
});

test('a bare pronoun or a leading "so" with nothing shared starts fresh (VISUALS 01:55)', () => {
  const sour = chats.sourdough(15);
  const css = turn('css', 10, 'How do I center a div with flexbox?', 'display: flex; justify-content: center.', 'Centering a div with flexbox.');
  assert.equal(history.conversationOf([sour, older], 'When did they first land on the moon?', opts).resumed, null);
  assert.equal(history.conversationOf([css, older], "So what's the weather going to be like in Denver this weekend?", opts).resumed, null);
  assert.equal(history.conversationOf([chats.sourdough(25), older], 'How old was she when Marie Curie won her first Nobel Prize?', opts).resumed, null);
                                                      
  assert.equal(history.conversationOf([chats.solar(20), older], 'Are they worth it on a north-facing roof with solar?', opts).thread.id, 'solar');
});

test('"Also" or "Then" on a new subject starts fresh; on nothing new it continues (VISUALS 02:01)', () => {
  const css = turn('css', 10, 'How do I center a div with flexbox?', 'display: flex; justify-content: center.', 'Centering a div with flexbox.');
  assert.equal(history.conversationOf([css, older], 'Also, what time is it in Tokyo right now?', opts).resumed, null);
  assert.equal(history.conversationOf([chats.sourdough(15), older], 'Then can you tell me who won the 2018 World Cup?', opts).resumed, null);
  assert.equal(history.conversationOf([chats.sourdough(15), older], 'Also, how long?', opts).thread.id, 'sourdough');
                                                                                       
  assert.equal(history.conversationOf([chats.solar(20), older], 'And do they still work on cloudy days?', opts).thread.id, 'solar');
});

test('a follow-up shape alone never reaches back past recency', () => {
                                                                                                      
  const c = history.conversationOf([chats.solar(150)], 'And do they still work on cloudy days?', { ...opts, closedAt: now - 140 * MIN });
  assert.equal(c.resumed, null);
});

test('a word of frequency is not a topic: a new request does not rejoin a chat on "every" (build 90)', () => {
                                                                                     
                                                                                                
                                                                                            
  const rhyme = turn('rhyme', 55, 'From now on always answer in rhyming couplets. What is a semaphore?', 'A semaphore is a counter that guards a shared thing.', 'They now want every answer in rhyming couplets; asked what a semaphore is.');
  const routine = 'Every Monday at 9 in the morning, look in my Downloads folder for installer files older than a month and write me a short list of them. Set that up as a routine.';
  assert.equal(history.conversationOf([rhyme, older], routine, opts).resumed, null);
                                                                                 
  const often = ['every', 'each', 'always', 'never', 'often', 'sometimes', 'usually', 'daily', 'weekly', 'monthly', 'hourly', 'yearly', 'today', 'tonight', 'tomorrow', 'yesterday', 'morning', 'afternoon', 'evening', 'new', 'time', 'good', 'first', 'last'];
  for (const w of often) {
    const chat = turn(`chat-${w}`, 20, 'How do tides form?', 'The moon pulls on the oceans.', `They ${w} ask about tides.`);
                                                                                             
    assert.equal(history.conversationOf([chat, older], `Should they ${w} carry an umbrella in Lisbon?`, opts).resumed, null, w);
  }
                                                                        
  assert.equal(history.topicWords('One window shows every sensor').has('every'), true);
                                                                          
  const backups = turn('backups', 20, 'How should I back up my photo library every week?', 'Use a scheduled copy to a second drive.', 'Weekly backups of a photo library.');
  assert.equal(history.conversationOf([backups, older], 'And should they always go to a second drive, or is the cloud enough for a photo library?', opts).thread.id, 'backups');
});

test('"they", "them" and "their" with their own noun earlier in the question are not a follow-up (build 92)', () => {
                                                                                  
                                                                                              
                                                                                               
                                                                                             
                    
  const engine = turn('engine', 55, 'Show me a 3D model of how a four stroke piston engine works.', 'Here is the engine.', 'They asked for a 3D four-stroke engine. Four strokes turn the crankshaft.');
  assert.equal(history.conversationOf([engine, older], 'In one sentence, how do owls turn their heads so far?', opts).resumed, null);
  assert.equal(history.followUpShape('In one sentence, how do owls turn their heads so far?'), null);
  assert.equal(history.followUpShape('Look in my Downloads folder for installer files and write me a short list of them.'), null);
  assert.equal(history.followUpShape('Do electric cars lose their range in winter?'), null);
                                                                  
  assert.equal(history.followUpShape('Do they hunt in daylight?'), 'weak');
  assert.equal(history.followUpShape('How far can they turn their heads?'), 'weak');
  assert.equal(history.followUpShape('What do scientists say about them?'), null, 'the scientists are named, so "them" may be theirs');
  assert.equal(history.followUpShape('What about them?'), 'weak');
  assert.equal(history.followUpShape('Is she still alive?'), 'weak', 'a person named in an earlier chat');
                                                                                      
  assert.equal(history.followUpShape('Does this always happen to them?'), 'weak');
  assert.equal(history.followUpShape('How does glass get their colour?'), 'weak');
                                                             
  const owls = turn('owls', 5, 'How do owls hunt at night?', 'They hear and see very well in the dark.', 'How owls hunt at night.');
  assert.equal(history.conversationOf([owls, older], 'Do they hunt in daylight too?', opts).thread.id, 'owls');
});

test('"they" about the very thing a recent chat was about is that chat\'s follow-up (review of 2026-11-14)', () => {
                                                                                                                                            

  for (const [chat, question] of [
    [chats.solar(6), 'Do the panels lose output as they age?'],
    [turn('owls', 8, 'How do owls hunt at night?', 'They hear and see very well in the dark.', 'How owls hunt at night.'), 'Can owls see colour, or do they only see in grey?'],
    [chats.headphones(10), 'Are headphones like that bad for their wearer over time?'],
  ]) {
    const c = history.conversationOf([chat, older], question, opts);
    assert.equal(c.thread.id, chat.id, question);
    assert.equal(c.resumed?.shape, 'weak', question);
  }
                                                                                   
  const engine = turn('engine', 20, 'Show me a 3D model of how a four stroke piston engine works.', 'Here is the engine.', 'Four strokes turn the crankshaft.');
  assert.equal(history.conversationOf([engine, older], 'In one sentence, how do owls turn their heads so far?', opts).resumed, null);
                                                                                               
  assert.equal(history.conversationOf([chats.solar(45), older], 'Do the panels lose output as they age?', opts).resumed, null);
});

test('a follow-up with no topic link goes to the most recent chat, not an older one', () => {
  const c = history.conversationOf([chats.cities(12), chats.solar(40)], 'Can you add Phoenix to that chart?', opts);
  assert.equal(c.thread.id, 'cities');
});
