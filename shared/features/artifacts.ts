                                                                                                                                                                                                                        








import { ipc } from '../ipc';

export type Artifact = {
  kind: 'file' | 'folder' | 'link';
                                                   
  label: string;
                                                             
  target: string;
                                          
  detail: string;
};

const BY_EXT: { test: RegExp; label: string }[] = [
  { test: /\.pdf$/i, label: 'Open the PDF' },
  { test: /\.(docx?|rtf|odt)$/i, label: 'Open the document' },
  { test: /\.(xlsx?|csv|ods)$/i, label: 'Open the spreadsheet' },
  { test: /\.(pptx?|odp)$/i, label: 'Open the slides' },
  { test: /\.(png|jpe?g|gif|webp|svg|bmp)$/i, label: 'Open the image' },
  { test: /\.(mp4|mov|mkv|webm|avi)$/i, label: 'Play the video' },
  { test: /\.(mp3|wav|m4a|flac|ogg)$/i, label: 'Play the audio' },
  { test: /\.(html?|htm)$/i, label: 'Open the page' },
  { test: /\.(md|markdown|txt|log)$/i, label: 'Open the notes' },
  { test: /\.(zip|7z|tar|gz)$/i, label: 'Open the archive' },
];

function labelFor(path: string): string {
  for (const row of BY_EXT) if (row.test.test(path)) return row.label;
  return 'Open the file';
}

function linkLabel(url: string): string {
  if (/github\.com\/[^/]+\/[^/]+\/pull\//i.test(url)) return 'Open the pull request';
  if (/github\.com\/[^/]+\/[^/]+\/issues\//i.test(url)) return 'Open the issue';
  if (/docs\.google\.com\/document/i.test(url)) return 'Open the doc';
  if (/docs\.google\.com\/spreadsheets/i.test(url)) return 'Open the sheet';
  if (/docs\.google\.com\/presentation/i.test(url)) return 'Open the slides';
  if (/localhost|127\.0\.0\.1/i.test(url)) return 'Open the preview';
  return 'Open the link';
}

const WINDOWS_PATH = /(?:^|[\s"'(`])((?:[A-Za-z]:\\|\\\\)[^\s"'`)*?<>|]+\.[A-Za-z0-9]{1,6})/g;
const FILE_URL = /file:\/\/\/?([^\s"'`)<>]+)/gi;
const WEB_URL = /\bhttps?:\/\/[^\s"'`)<>\]]+/gi;
const NOISE = /node_modules|\.git[\\/]|package-lock|\.lock$|\.tmp$|\.map$/i;

   
                                                                                             
  
                                                                                             
                                                                                             
                                                                                                
                                                                                               
                                                                                            
                                                                                           
          
   
const RUNNABLE = /\.(exe|com|scr|bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|msi|msp|cpl|hta|jar|lnk|pif|reg|inf|scf|url|appref-ms|sct|msc)$/i;

                                                                               
function openable(path: string): boolean {
  if (RUNNABLE.test(path)) return false;
                                                                                   
  if (path.startsWith('\\\\')) return false;
  return true;
}

   
                                                                         
  
                                                                                                 
                                                                                                
                                                                          
   
export async function find(task: { cwd?: string; lines?: string[]; summary?: string; result?: string }, folderRel?: string): Promise<Artifact[]> {
  const out: Artifact[] = [];
  const seen = new Set<string>();
  const push = (a: Artifact) => {
    const key = a.target.toLowerCase();
    if (seen.has(key) || out.length >= 8) return;
                                                                                                
                                                                                            
                                                                                              
                                     
    if (a.kind !== 'link' && !openable(a.target)) return;
    seen.add(key);
    out.push(a);
  };

  const text = [task.summary ?? '', task.result ?? '', ...(task.lines ?? []).slice(-60)].join('\n');

  for (const m of text.matchAll(FILE_URL)) {
    const path = decodeURIComponent(m[1]!).replace(/\//g, '\\');
    if (!NOISE.test(path)) push({ kind: 'file', label: labelFor(path), target: path, detail: short(path) });
  }
  for (const m of text.matchAll(WINDOWS_PATH)) {
    const path = m[1]!.replace(/[.,;:]$/, '');
    if (!NOISE.test(path)) push({ kind: 'file', label: labelFor(path), target: path, detail: short(path) });
  }
  for (const m of text.matchAll(WEB_URL)) {
    const url = m[0].replace(/[.,;:)]$/, '');
    push({ kind: 'link', label: linkLabel(url), target: url, detail: short(url, 60) });
  }

  if (folderRel) {
                                                                                               
                                                                                               
                                                                                             
                                         
    const files = await ipc.fsList(`${folderRel}/output`);
    for (const f of files) {
      const name = f.replace(/^.*[\\/]/, '');
      if (!name || name.startsWith('.') || NOISE.test(name)) continue;
      const abs = await absolute(`${folderRel}/output/${name}`);
      push({ kind: 'file', label: labelFor(name), target: abs, detail: name });
    }
    if (files.some((f) => !f.replace(/^.*[\\/]/, '').startsWith('.'))) {
      push({ kind: 'folder', label: 'Open the folder', target: await absolute(`${folderRel}/output`), detail: 'everything it made' });
    }
  } else if (task.cwd) {
    push({ kind: 'folder', label: 'Open the folder', target: task.cwd, detail: short(task.cwd) });
  }
  return out;
}

async function absolute(rel: string): Promise<string> {
  const base = (await ipc.dataDir()).replace(/[\\/]+$/, '');
  return `${base}\\${rel.replace(/\//g, '\\')}`;
}

function short(value: string, max = 48): string {
  const v = value.replace(/\\/g, '\\');
  if (v.length <= max) return v;
  return `...${v.slice(-(max - 3))}`;
}

                                                                                           
export async function open(a: Artifact): Promise<void> {
  await ipc.open(a.target);
}
