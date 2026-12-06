export type Part =
  | { type: 'text'; text: string }
  | { type: 'image'; mime: string; data: string };

export type Msg = { role: 'user' | 'assistant'; content: Part[] };

                                                                                             
                                                                                                
export type Effort = 'none' | 'low' | 'medium' | 'high' | 'xhigh' | 'max' | 'ultra';

export type StreamOpts = {
  model: string;
  system: string;
  messages: Msg[];
  maxTokens?: number;
  temperature?: number;
  signal?: AbortSignal;
                                                             
  effort?: Effort;
                                       
  cwd?: string;
     
                                                                                           
                                                                                          
                                                                                                 
                                                                                         
     
  speed?: 'fast';
     
                                                                                   
                                                                                          
                                                                                              
                                                             
     
  timing?: StreamTiming;
     
                                                                                    
                                                                                                
                                                                                                   
                                                                                                  
                                                                                                  
                                     
     
  thinking?: 'off';
     
                                                                                                   
                                                                                                  
                                                            
    
                                                                                               
                                                                                   
                                                                                                 
                                                                                                
                            
     
  fresh?: boolean;
     
                                                                                               
                                                                                          
                                                                                
                                                  
     
  live?: boolean;
     
                                                                                                  
                                                                                                   
                                                                  
     
  noSearch?: boolean;
};

                                                  
  
                                                                                           
                                                                                  
                                                                                             
  
                                                                                        
                                                                                         
                                                                                                  
                                                             
export type Usage = { input?: number; output?: number; cachedInput?: number; cacheRead?: number; cacheWrite?: number; thinking?: number };

                                                                                                   
                                                                                                
                                                                                                   
                                                                                          
                                     
  
                                                                                              
                                                                                 
                                                                                               
                                                                                            
  
                                                                                                  
                                                                                                
                                                                            
export type StreamTiming = { firstByte?: number; thinking?: number; firstText?: number; firstChunk?: number; chunks?: number; lastChunk?: number; thinkingOff?: boolean };

                                                                                          
                                                                                    
export type PlanWindow = { window: '5h' | '7d'; usedPct: number; resetsAt?: number };
export type PlanUsage = PlanWindow[];

export type StreamResult = {
  text: string;
  usage?: Usage;
                                                                                    
  model?: string;
  plan?: PlanUsage;
     
                                                                                                
                                                                                               
                                                                                                
                                                                                                  
                                                                                                 
                                                                                       
     
  truncated?: boolean;
                                                                                     
  timing?: StreamTiming;
                                                                                                  
                                                                                            
                                                                                                 
                                                                                        
  stop?: string;
};

export type ModelInfo = {
  id: string;
  label?: string;
  vision?: boolean;
  free?: boolean;
  note?: string;
                                                                                
  efforts?: Effort[];
  defaultEffort?: Effort;
};

export type ProviderKind =
  | 'anthropic'
  | 'openai'
  | 'gemini'
  | 'claude-cli'
  | 'codex-cli'
                                                                                            
                                                                   
  | 'chatgpt-web';

export type Role = 'chat' | 'fast' | 'agent' | 'vision';

                                     
export type AuthKind =
  | 'claude-cli'                                                                
  | 'codex-cli'                                                                
  | 'key'                                                              
     
                                                                                            
                                                                                        
                                                                                            
                                                                                           
     
  | 'web-session'
  | 'none';                               

export type HealthState =
  | 'ready'
  | 'needs-key'
     
                                                                                              
                                                                                             
                                                                       
     
  | 'keys-unreadable'
  | 'not-installed'
  | 'not-signed-in'
  | 'no-models'
  | 'offline'
  | 'blocked-local-only'
  | 'error';

export type Health = {
  id: string;
  state: HealthState;
  ok: boolean;
                                          
  detail: string;
                                                                   
  fix?: string;
                                                                          
  plan?: string;
                                                                                
  usage?: PlanUsage;
  ms: number;
  checkedAt: number;
};

export type ProviderDef = {
  id: string;
  label: string;
  kind: ProviderKind;
  auth: AuthKind;
                                                                                     
  transport: 'http' | 'cli';
  baseUrl?: string;
  secret?: string;
  blurb: string;
  free?: boolean;
  local?: boolean;
                                                            
  coords?: 'pixels' | 'norm1000';
  defaultModel: string;
  fastModel?: string;
  suggested: ModelInfo[];
  keyUrl?: string;
                                                                                           
  efforts?: Effort[];
  defaultEffort?: Effort;
                                                                                           
  oneShot?: boolean;
                                                                                           
  stream?: boolean;
                                                         
  program?: string;
                                                                  
  install?: string;
};

export interface Provider {
  def: ProviderDef;
  stream(opts: StreamOpts, onDelta: (text: string) => void): Promise<StreamResult>;
  listModels(): Promise<ModelInfo[]>;
  health(): Promise<Health>;
     
                                                                                                                                                                                             
     

  warm?(connections?: number): Promise<void>;
                                                                                              
                                                                                                
                                
  prepare?(opts: StreamOpts): void;
}

                                                                                          
export class UnsupportedSetting extends Error {
  constructor(public setting: string, detail: string) {
    super(detail);
    this.name = 'UnsupportedSetting';
  }
}
