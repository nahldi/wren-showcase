                                                                                                                                                                                                                                                                                                                                                   


























                                                        
export type Lang = 'es' | 'fr' | 'de' | 'pt' | 'it' | 'nl' | 'tr' | 'pl' | 'sv' | 'vi' | 'ru' | 'uk' | 'ja' | 'ko' | 'zh' | 'hi' | 'ar' | 'he' | 'el' | 'th';

                                                                                              
                                                                                               
                                                              
const MARKERS: Record<string, string> = {
  es: 'el la de los las un una unos y es en con del pero muy también está están qué cómo puedo puedes puede hay eso esto esta este aquí usted gracias hola sí porque cuando para por que se su lo le al más como tiene hacer haz luego ahora claro tú yo mi nos son ser fue entre sobre sin hasta donde dónde todo cada otro ese esa abre cierra archivo',
  pt: 'os de um uma é em com da dos das não mas muito também está estão você obrigado obrigada olá sim porque quando para por que se seu sua ao mais como tem fazer agora claro eu meu minha são ser foi entre sobre sem até onde tudo cada outro esse essa isso isto aqui pode posso na nas nos pelo pela à já só então abra arquivo',
  it: 'il la lo gli le un una e è con del della dei delle ma molto anche sono che come posso puoi può questo questa qui grazie ciao sì perché quando per non si più ha fare adesso ora certo io mio tra su senza fino dove tutto ogni altro quello nel nella al alla di da ti ci apri',
  fr: 'le la les un une et est en dans avec du des mais très aussi sont que qui comme peux peut il elle ce cette ceci ici merci bonjour oui parce quand pour par ne pas se plus faire maintenant bien sûr je tu vous nous mon sur sans où tout chaque autre au aux de ouvre fichier',
  de: 'der das ein eine und ist im mit von dem den aber sehr auch sind dass wie kann kannst es dies diese hier danke hallo ja weil wenn für nicht sich mehr hat machen jetzt natürlich ich du sie wir mein auf ohne bis wo alle jede andere zu zum zur bei nach oder noch nur dir mir öffne datei',
  nl: 'het een en van met maar zeer ook zijn dat hoe kan kun je dit deze hier dank hallo ja omdat als voor niet zich meer heeft doen nu natuurlijk ik jij wij mijn op zonder tot waar alle elke andere te bij naar nog alleen er wel wat om aan uit',
  tr: 've bir bu için ile ama çok var yok evet hayır merhaba teşekkürler ben sen biz siz ne nasıl şimdi burada gibi daha olarak değil ki her sonra önce kadar',
  pl: 'w z na nie jest się że jak ale tak dla od po czy już tylko może bardzo dziękuję cześć tutaj teraz ja ty wy są być ten ta co gdzie kiedy przez bez mam masz proszę oraz lub',
  sv: 'och att det är på som för med inte har jag du vi den till av om men också kan hur här tack hej ja nej eftersom när mer nu min utan alla eller bara ett sig från ska vad',
};

                                                                                                 
                                                                                        
                                                                                              
                                                                                           
                              
const ENGLISH = new Set(
  'the and you that it with they this have from but not what were when your there which their would about them these some could people than been who its should does just where why any here press button folder window means meaning word called how each other many then make like into look first find down did get made for are his she him said say says out up if at be one had can more go see way now day time'.split(' '),
);

const WORDS: Record<string, Set<string>> = Object.fromEntries(Object.entries(MARKERS).map(([k, v]) => [k, new Set(v.split(' '))]));

                                                                                   
const LETTERS: [string, RegExp][] = [
  ['es', /[ñ¿¡]/g],
  ['pt', /[ãõ]/g],
  ['de', /[ß]/g],
  ['tr', /[ğış]/g],
  ['pl', /[ąćęłńśźż]/g],
  ['sv', /[å]/g],
  ['fr', /[œêû]/g],
];

                                                                                    
const VIETNAMESE = /[ăđơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/g;

                                                                      
const SCRIPTS: [Lang, RegExp][] = [
  ['ja', /[぀-ヿ]/g],
  ['ko', /[가-힯ᄀ-ᇿ]/g],
  ['zh', /[一-鿿]/g],
  ['ru', /[Ѐ-ӿ]/g],
  ['ar', /[؀-ۿ]/g],
  ['hi', /[ऀ-ॿ]/g],
  ['he', /[֐-׿]/g],
  ['el', /[Ͱ-Ͽ]/g],
  ['th', /[฀-๿]/g],
];

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

                                                                                               
                                                                                     
export const MIN_MARKERS = 3;

   
                                                                                                
                                                    
  
                                                                                               
                                                                                         
                                                                                                 
                                                                                         
  
                                                                                                 
                                                                                             
                                                                                                  
                                                                                                
   
export function textLanguage(text: string): Lang | '' {
  const s = String(text ?? '').toLowerCase();
  const letters = count(s, /\p{L}/gu);
  if (letters < 3) return '';
  let other = 0;
  const by: Partial<Record<Lang, number>> = {};
  for (const [lang, re] of SCRIPTS) {
    const n = count(s, re);
    by[lang] = n;
    other += n;
  }
  if (other * 2 > letters) {
                                                                                               
    if ((by.ja ?? 0) > 0) {
      by.ja = (by.ja ?? 0) + (by.zh ?? 0);
      by.zh = 0;
    }
    const top = (Object.entries(by) as [Lang, number][]).sort((a, b) => b[1] - a[1])[0];
    if (top[0] === 'ru' && /[іїєґ]/.test(s)) return 'uk';
    return top[0];
  }
  const words = s.match(/[\p{L}']+/gu) ?? [];
  const english = words.filter((w) => ENGLISH.has(w)).length;
  if (english * 10 > words.length) return '';
  if (count(s, VIETNAMESE) >= 3) return 'vi';
  const scores = Object.keys(WORDS).map((lang) => {
    const own = LETTERS.find(([l]) => l === lang);
    return { lang: lang as Lang, n: words.filter((w) => WORDS[lang].has(w)).length + Math.min(2, own ? count(s, own[1]) : 0) };
  });
  scores.sort((a, b) => b.n - a.n);
  const [best, next] = scores;
  if (best.n < MIN_MARKERS || best.n * 4 < words.length || best.n < next.n + 2) return '';
  return best.lang;
}

   
                                                                                             
                                                                                                 
                                                                                               
                                                                                                
                                                                                                
                                                   
   
export function mightBeOther(text: string): boolean {
  if (textLanguage(text)) return false;
  const s = String(text ?? '').toLowerCase();
  const words = s.match(/[\p{L}']+/gu) ?? [];
  if (!words.length || words.some((w) => ENGLISH.has(w))) return false;
  return /[^\x00-\x7f]/.test(words.join('')) || words.some((w) => Object.values(WORDS).some((set) => set.has(w)));
}

                                                                  
export type Installed = { name: string; lang: string };

                                    
export const baseLang = (tag: string): string => String(tag ?? '').toLowerCase().split(/[-_]/)[0];

   
                                                                                  
                                                                                                
                                                                                                  
                                 
   
export function speaks(voice: string, lang: string, installed: readonly Installed[]): boolean {
  const at = voice.indexOf(':');
  const engine = at < 0 ? 'system' : voice.slice(0, at);
  const name = at < 0 ? voice : voice.slice(at + 1);
  if (engine === 'eleven' || engine === 'gemini' || engine === 'openai') return true;
  if (engine === 'kokoro' || engine === 'phonon') return lang === 'en';
  const own = installed.find((v) => v.name === name);
  return baseLang(own?.lang ?? 'en') === lang;
}

   
                                                                                                  
                                                                                                
                                                                                            
                                                                                                
                                                                                           
                               
   
export function couldMove(voice: string, installed: readonly Installed[]): boolean {
  return installed.some((v) => !speaks(voice, baseLang(v.lang), installed));
}

export type Fit = {
                                                                                                 
  move: string | null;
                                                      
  language: Lang | '';
                                                                                                  
                                                           
  why: 'unsure' | 'speaks' | 'moved' | 'none';
};

   
                                                                                                 
                                                                                              
                                                                       
   
export function fitVoice(text: string, voice: string, installed: readonly Installed[]): Fit {
  const language = textLanguage(text);
  if (!language) return { move: null, language, why: 'unsure' };
  if (speaks(voice, language, installed)) return { move: null, language, why: 'speaks' };
  const able = installed.filter((v) => baseLang(v.lang) === language);
  const pick = able.find((v) => /natural|online/i.test(v.name)) ?? able[0];
  if (!pick) return { move: null, language, why: 'none' };
  return { move: `system:${pick.name}`, language, why: 'moved' };
}

                                                                                          

const NAMES: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', pt: 'Portuguese', it: 'Italian', nl: 'Dutch', tr: 'Turkish', pl: 'Polish', sv: 'Swedish',
  vi: 'Vietnamese', ru: 'Russian', uk: 'Ukrainian', ja: 'Japanese', ko: 'Korean', zh: 'Chinese', hi: 'Hindi', ar: 'Arabic', he: 'Hebrew', el: 'Greek', th: 'Thai',
};

                                                                                                 
export function languageName(tag: string): string {
  const base = baseLang(tag);
  return NAMES[base] ?? (base ? base.toUpperCase() : 'English');
}

                                                                                               
                                                                                     
const SAMPLES: Record<string, string> = {
  en: 'Hi, this is how I sound when I answer you.',
  es: 'Hola, así es como sueno cuando te respondo.',
  fr: 'Bonjour, voici ma voix quand je vous réponds.',
  de: 'Hallo, so klinge ich, wenn ich dir antworte.',
  pt: 'Olá, é assim que eu soo quando respondo.',
  it: 'Ciao, questa è la mia voce quando ti rispondo.',
  nl: 'Hallo, zo klink ik als ik je antwoord geef.',
  ru: 'Привет, так звучит мой голос, когда я отвечаю.',
  ja: 'こんにちは、これが私の声です。',
  ko: '안녕하세요, 제 목소리는 이렇습니다.',
  zh: '你好，这就是我回答你时的声音。',
  hi: 'नमस्ते, जवाब देते समय मेरी आवाज़ ऐसी है।',
  ar: 'مرحبا، هكذا يبدو صوتي عندما أجيبك.',
  tr: 'Merhaba, sana cevap verirken sesim böyle.',
  pl: 'Cześć, tak brzmi mój głos, kiedy odpowiadam.',
  sv: 'Hej, så här låter jag när jag svarar dig.',
  uk: 'Привіт, так звучить мій голос, коли я відповідаю.',
  vi: 'Xin chào, đây là giọng của tôi khi trả lời bạn.',
};

export function sampleLine(tag: string | undefined): string {
  return SAMPLES[baseLang(tag ?? 'en')] ?? SAMPLES.en;
}

                                            
export type LanguageRun<T> = { lang: string; name: string; items: T[] };

   
                                                                                                
                                                                                               
                                        
   
export function byLanguage<T extends { lang?: string }>(items: readonly T[]): LanguageRun<T>[] {
  const runs = new Map<string, LanguageRun<T>>();
  for (const v of items) {
    const lang = baseLang(v.lang || 'en') || 'en';
    const run = runs.get(lang) ?? { lang, name: languageName(lang), items: [] };
    run.items.push(v);
    runs.set(lang, run);
  }
  return [...runs.values()].sort((a, b) => Number(b.lang === 'en') - Number(a.lang === 'en') || a.name.localeCompare(b.name));
}
