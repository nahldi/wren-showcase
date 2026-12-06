import type { ButtonHTMLAttributes } from 'react';
import { cx } from './cx';

                                                                                                  
export type ProviderId = 'claude-plan' | 'chatgpt-plan' | 'chatgpt-web' | 'gemini' | 'groq' | 'openrouter' | 'ollama' | 'lmstudio' | 'llamacpp' | 'anthropic-key' | 'openai-key' | 'custom' | (string & {});

                                                                                                                      
export function ProviderLogo({ id, size = 18, className }: { id: ProviderId; size?: number; className?: string }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.75, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, className: cx('flex-none', className), 'aria-hidden': true };
  switch (id) {
    case 'claude-plan':
    case 'anthropic-key':
                                
      return (
        <svg {...p}>
          <path d="M12 3c.6 4.2 2.8 6.4 7 7-4.2.6-6.4 2.8-7 7-.6-4.2-2.8-6.4-7-7 4.2-.6 6.4-2.8 7-7Z" />
          {id === 'anthropic-key' && <circle cx="19" cy="19" r="2" />}
        </svg>
      );
    case 'chatgpt-plan':
    case 'chatgpt-web':
    case 'openai-key':
                                                                         
      return (
        <svg {...p}>
          <path d="M12 3.5 19.4 7.8v8.4L12 20.5l-7.4-4.3V7.8L12 3.5Z" />
          {id === 'chatgpt-web' ? <path d="M8.7 10.5h6.6M11 10.5v4" /> : <path d="M12 8.2 15.3 10v4L12 15.8 8.7 14v-4L12 8.2Z" />}
        </svg>
      );
    case 'gemini':
                                                
      return (
        <svg {...p}>
          <path d="M12 2.5c.2 5.4 4.1 9.3 9.5 9.5-5.4.2-9.3 4.1-9.5 9.5-.2-5.4-4.1-9.3-9.5-9.5 5.4-.2 9.3-4.1 9.5-9.5Z" fill="currentColor" stroke="none" opacity=".9" />
        </svg>
      );
    case 'groq':
      return (
        <svg {...p}>
          <path d="M13 3 5 14h6l-1 7 9-12h-6l0-6Z" />
        </svg>
      );
    case 'openrouter':
                         
      return (
        <svg {...p}>
          <path d="M3 12h4c3 0 3-5 6-5h8M3 12h4c3 0 3 5 6 5h8" />
          <path d="m18 4 3 3-3 3M18 14l3 3-3 3" />
        </svg>
      );
    case 'ollama':
                                 
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="2.5" fill="currentColor" stroke="none" />
          <path d="M12 4V2M12 22v-2M4 12H2M22 12h-2" />
        </svg>
      );
    case 'llamacpp':
                               
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="m7 9 3 3-3 3M12 15h5" />
        </svg>
      );
    case 'lmstudio':
                  
      return (
        <svg {...p}>
          <rect x="3" y="4" width="18" height="12" rx="2" />
          <path d="M8 20h8M12 16v4" />
        </svg>
      );
    case 'custom':
               
      return (
        <svg {...p}>
          <path d="M9 3v5M15 3v5M7 8h10v3a5 5 0 0 1-10 0V8ZM12 16v5" />
        </svg>
      );
    default:
      return (
        <svg {...p}>
          <circle cx="12" cy="12" r="8" />
        </svg>
      );
  }
}

                                       

const PROVIDER_NAMES: Record<string, string> = {
  'claude-plan': 'Claude',
  'anthropic-key': 'Claude',
  'chatgpt-plan': 'ChatGPT',
  'chatgpt-web': 'ChatGPT website',
  'openai-key': 'OpenAI',
  gemini: 'Gemini',
  groq: 'Groq',
  openrouter: 'OpenRouter',
  ollama: 'Ollama',
  lmstudio: 'LM Studio',
  llamacpp: 'llama.cpp',
  custom: 'Custom server',
};

                                                                                                                        
                                                                                                       
export function providerName(id: string | undefined | null): string {
  if (!id) return '';
  return PROVIDER_NAMES[id] ?? id.replace(/[-_]/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
}

                                                      

                                                                                                                     
                                                                                                                      
const APP_NAMES: Record<string, string> = {
  chatgpt: 'ChatGPT',
  chrome: 'Google Chrome',
  msedge: 'Microsoft Edge',
  firefox: 'Firefox',
  brave: 'Brave',
  opera: 'Opera',
  iexplore: 'Internet Explorer',
  code: 'Visual Studio Code',
  devenv: 'Visual Studio',
  windowsterminal: 'Terminal',
  powershell: 'PowerShell',
  pwsh: 'PowerShell',
  cmd: 'Command Prompt',
  conhost: 'a console window',
  explorer: 'File Explorer',
  taskmgr: 'Task Manager',
  mspaint: 'Paint',
  notepad: 'Notepad',
  winword: 'Word',
  excel: 'Excel',
  powerpnt: 'PowerPoint',
  outlook: 'Outlook',
  onenote: 'OneNote',
  teams: 'Microsoft Teams',
  'ms-teams': 'Microsoft Teams',
  soffice: 'LibreOffice',
  vlc: 'VLC',
  obs64: 'OBS Studio',
  obs32: 'OBS Studio',
  photoshop: 'Photoshop',
  illustrator: 'Illustrator',
  afterfx: 'After Effects',
  blender: 'Blender',
  unity: 'Unity',
  unrealeditor: 'Unreal Editor',
  robloxplayerbeta: 'Roblox',
  robloxstudiobeta: 'Roblox Studio',
  steamwebhelper: 'Steam',
  epicgameslauncher: 'Epic Games Launcher',
  applicationframehost: 'a Windows app',
  searchhost: 'Windows Search',
  shellexperiencehost: 'the Windows shell',
  startmenuexperiencehost: 'the Start menu',
  textinputhost: 'a Windows input panel',
  lockapp: 'the lock screen',
  wren: 'Wren',
};

                                                                                                                 
                                                                                                               
export function appName(stem: string | undefined | null): string {
  if (!stem) return '';
  const raw = stem.replace(/\.exe$/i, '').trim();
  if (!raw) return '';
  const known = APP_NAMES[raw.toLowerCase()];
  if (known) return known;
                                                                                                                    
                                                                                                                      
                                          
  const spaced = raw
    .replace(/(?<=[A-Za-z])([a-z\d])([A-Z])(?![A-Z]*$)/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .trim();
  return /[A-Z]/.test(spaced) ? spaced : spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

const MODEL_NAMES: Record<string, string> = {
  current: 'Whatever ChatGPT is set to',
};
const ACRONYMS = new Set(['gpt', 'vl', 'ai', 'llm', 'qwq', 'moe']);
const LOWER = new Set(['mini', 'nano', 'instruct', 'chat', 'preview', 'latest', 'free', 'it', 'fast', 'thinking']);

                                                                                                                         
                                                                                                                          
export function modelName(id: string | undefined | null): string {
  if (!id) return 'no model';
  const known = MODEL_NAMES[id];
  if (known) return known;
  let s = id.split('/').pop() ?? id;
  s = s.replace(/:free$/, '').replace(/^claude-/, '');
                                                           
  s = s.replace(/(\d)-(\d)(?=\b|-|$)/g, '$1.$2');
                                                                                                             
                                                                                        
  s = s.replace(/([A-Za-z]{2,})(\d)/g, '$1 $2');
                                         
  s = s.replace(/(\d)(vl)\b/i, '$1 $2');
  const parts = s.split(/[-_:\s]+/).filter(Boolean);
  const words = parts.map((w, i) => {
    const lw = w.toLowerCase();
                                                                                                             
    if (/[A-Z]/.test(w.slice(1))) return w;
    if (/^gpt[\d.]*$/.test(lw)) return 'GPT' + lw.slice(3);
    if (/^\d+(\.\d+)?[bm]$/.test(lw)) return lw.toUpperCase();
    if (/^\d+e$/.test(lw)) return lw.toUpperCase();
    if (ACRONYMS.has(lw)) return lw.toUpperCase();
    if (i > 0 && LOWER.has(lw)) return lw;
    if (/^\d/.test(lw)) return lw;
    return lw.charAt(0).toUpperCase() + lw.slice(1);
  });
                                                            
  return words.join(' ').replace(/^GPT (\d)/, 'GPT-$1').replace(/(\d) ?(\d\.\d)vl/i, '$1$2 VL');
}

                                                                                                            
                                                                                                                                  
export type ModelPillProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & { provider: ProviderId; providerLabel?: string; model: string; modelLabel?: string; status?: 'ok' | 'warn' | 'err' | 'off' };
export function ModelPill({ provider, providerLabel, model, modelLabel, status = 'off', className, onClick, title, ...rest }: ModelPillProps) {
  const dot = status === 'ok' ? 'bg-success' : status === 'warn' ? 'bg-attention' : status === 'err' ? 'bg-danger' : 'bg-ink-3';
  const Tag = onClick ? 'button' : 'span';
  const fam = providerLabel ?? providerName(provider);
  const mod = modelLabel ?? modelName(model);
  return (
    <Tag type={onClick ? 'button' : undefined} onClick={onClick} title={title ?? `${fam ? `${fam}, ` : ''}${mod}${model ? ` (${provider} · ${model})` : ''}`} className={cx('inline-flex items-center gap-1.5 h-[22px] pl-1.5 pr-2 rounded-full bg-surface-2 t-xs text-ink max-w-full', onClick && 'hover:bg-surface-3 transition-colors', className)} {...(rest as any)}>
      <ProviderLogo id={provider} size={13} className="text-ink-2" />
      <span className="truncate">
        {fam && (
          <>
            {fam}
            <span className="text-ink-3"> · </span>
          </>
        )}
        {mod}
      </span>
      <span className={cx('w-1.5 h-1.5 rounded-full flex-none', dot)} aria-label={status} />
    </Tag>
  );
}
