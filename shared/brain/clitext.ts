                                                                                                                                                                                                                                                                                                                                                                                                       
























const ZERO_WIDTH_SPACE = '\u200B';

                                                                                  
export function asWords(text: string): string {
                                                                                               
                                                                                             
                                                                 
  const safe = text.replace(/(^|[^\p{L}\p{N}])@(?=\S)/gu, `$1@${ZERO_WIDTH_SPACE}`);
  return safe.startsWith('/') ? ` ${safe}` : safe;
}
