                                                                
                                                                                      
                                                                                     
                                                                    
                                                                          
                                                                                         












                                                                           
export const CLAUDE_TOKEN_SECRET = 'claude_plan_token';
export const CLAUDE_TOKEN_ENV = 'CLAUDE_CODE_OAUTH_TOKEN';

                                                                                           
export function isClaudeProgram(program: string): boolean {
  const base = program.replace(/^.*[\\/]/, '').toLowerCase();
  return /^claude(\.(exe|cmd|bat|ps1))?$/.test(base);
}

   
                                                                                                   
                                                                                                
   
export function withPlanSignIn(program: string, env?: Record<string, string | null>): Record<string, string | null> {
  const own = env ?? {};
  if (!isClaudeProgram(program) || CLAUDE_TOKEN_ENV in own) return own;
  return { ...own, [CLAUDE_TOKEN_ENV]: `{{secret:${CLAUDE_TOKEN_SECRET}}}` };
}

   
                                                                                              
                                                                                                    
                                                                                             
   
export function cleanToken(pasted: string): { ok: true; token: string } | { ok: false; why: string } {
                                                                                            
                                                                                             
  const t = String(pasted ?? '').trim().replace(/[ \t]*[\r\n]+[ \t]*/g, '').replace(/^["']+|["']+$/g, '');
  if (!t) return { ok: false, why: 'Paste the token that claude setup-token printed.' };
  if (/^sk-ant-api/i.test(t)) return { ok: false, why: 'That is an API key, which is billed per request. It goes in the Anthropic API key field. The token from claude setup-token starts with sk-ant-oat.' };
  if (!/^sk-ant-[A-Za-z0-9_-]{30,}$/.test(t)) return { ok: false, why: 'That does not look like the token claude setup-token prints (it starts with sk-ant-oat and has no spaces). Copy all of it, and only it.' };
  return { ok: true, token: t };
}
