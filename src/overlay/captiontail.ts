                                                                                                 
                                                                               
  
                                                                                                  
                                                                                                

                                                                                 
export const CAPTION_MAX = 120;

                                                                                               
                                                                                         
                                                 
export const CAPTION_READ = 2400;

   
                                                                                               
                                                                                                 
                                       
   
function tailOf(answer: string): string {
  if (answer.length <= CAPTION_READ) return answer;
  let from = answer.length - CAPTION_READ;
  const nl = answer.indexOf('\n', from);
  if (nl >= 0 && nl < from + CAPTION_READ / 2) from = nl + 1;
  let fences = 0;
  for (let i = answer.indexOf('```'); i >= 0 && i < from; i = answer.indexOf('```', i + 3)) fences++;
  return fences % 2 ? `\`\`\`\n${answer.slice(from)}` : answer.slice(from);
}

   
                                                                                                 
                                                                                             
                                                                                  
   
export function captionTail(answer: string): string {
  const plain = tailOf(answer)
                                                             
    .replace(/\[(?:ACT|POINT|BOX|VISUAL|CLEAR)[^\]]*\]?/gi, ' ')
    .replace(/```[\s\S]*?(?:```|$)/g, ' ')
    .replace(/`([^`]*)`/g, '$1')
                                                                             
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/^[ \t]*(?:#{1,6}|[-*+]|\d+[.)])[ \t]+/gm, '')
                                                     
    .replace(/^[ \t|:-]*-{3,}[ \t|:-]*$/gm, '')
    .replace(/[*~|>]+/g, ' ')
                                                                                        
    .replace(/(^|[\s(])_+(?=\S)/gm, '$1')
    .replace(/(\S)_+(?=$|[\s).,;:!?])/gm, '$1');
                                                                                               
  const sentences = plain
    .split(/\n+/)
    .map((l) => l.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .flatMap((l) => l.split(/(?<=[.!?])\s+/))
    .filter(Boolean);
  if (!sentences.length) return '';
  let line = sentences[sentences.length - 1];
  if (line.split(' ').length < 3 && sentences.length > 1) line = `${sentences[sentences.length - 2]} ${line}`;
  if (line.length <= CAPTION_MAX) return line;
  const tail = line.slice(line.length - CAPTION_MAX);
  const at = tail.indexOf(' ');
  return at >= 0 && at < 40 ? tail.slice(at + 1) : tail;
}
