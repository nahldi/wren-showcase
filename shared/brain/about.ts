                                                                                          
                                                                   
  
                                                                                                  
                                                                                                  
                                                                                                                    
                                                                        

                                                                                  
export type About = { title: string; parts: string[] };

                                                                        
export const ABOUT_PARTS = 40;
export const ABOUT_NAME = 60;
export const ABOUT_TITLE = 120;

                                                                                              
                                                                                        
function clean(s: string, n: number): string {
  return String(s ?? '').replace(/[<>\r\n]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);
}

export function aboutBlock(about: About): string {
  const title = clean(about.title, ABOUT_TITLE);
  const parts = (about.parts ?? []).map((p) => clean(p, ABOUT_NAME)).filter(Boolean).slice(0, ABOUT_PARTS);
  return [
    '<drawn_model>',
    `This question is about a 3D model that Wren drew for them a moment ago and that is on their screen now${title ? `: "${title.replace(/"/g, "'")}"` : ''}. They clicked one of its parts to ask about it.`,
    parts.length ? `The parts the model names: ${parts.join('; ')}.` : '',
    'No screenshot was taken for this question on purpose: the answer is about the model and the real thing it shows, not about any app on their screen. Do not say you cannot see it, and do not mention their screen.',
    'Answer in words. Draw nothing new: the model stays up beside your answer.',
    '</drawn_model>',
  ]
    .filter(Boolean)
    .join('\n');
}
