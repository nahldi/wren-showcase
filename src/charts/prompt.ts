                                                                                        
                                                                                                 
                                                                                                  
                                                
  
                                                                                   
                                                                        

import { CHART_LIMITS, validateChart, type Chart, type Reason } from './chart';
import { CHART_MARK } from '../scene3d/prompt';

                                                                                    
const CHART_SPEC = `Pick the kind from the shape of the data:
- "heatmap": a value for every day (or every cell of a grid): activity calendars, contribution graphs, hour-by-weekday tables. Keep the grid the source has.
- "bars": a few separate things compared: categories, people, products, countries, one value each.
- "line": one or a few quantities changing over an ordered axis: time, distance, steps.

HEATMAP, days from a date (a week to a column, Sunday on top, months named for you):
{"kind":"heatmap","title":"...","days":{"start":"YYYY-MM-DD","values":[0,3,null,...]},"legend":true,"caption":"..."}
HEATMAP, a grid given whole: "values" is a list of columns, left to right, each a list of that column's cells top to bottom, with "cols" the number of columns:
{"kind":"heatmap","title":"...","rows":7,"cols":3,"values":[[0,1,2,0,0,1,3],[2,2,0,1,4,0,0],[1,null,null,null,null,null,null]],"colLabels":[{"at":0,"text":"Dec"}],"rowLabels":["Mon","","Wed"]}
- A table with a label on each side (months by years, hours by weekdays): one column per label along the bottom, and each column lists its cells in the order of "rowLabels", top to bottom. Twelve months by two years is "rows":2, "cols":12, "rowLabels":["2022","2023"], and "values":[[Jan 2022, Jan 2023],[Feb 2022, Feb 2023], ... twelve pairs], for example [[-0.6,1.2],[1.9,0.4],[8.1,9.0], ...].
- values are numbers, below zero too (a temperature, a change); a grid with any value under zero is coloured cool below zero and warm above. null is a cell that does not exist (a day not come yet), never a number you were not given: fill every cell you have a figure for, and when most cells would be null, pick the kind that shows the figures you do have. At most ${CHART_LIMITS.days} days or ${CHART_LIMITS.cells} cells, ${CHART_LIMITS.rows} rows, ${CHART_LIMITS.cols} columns.
- When you read a heatmap off the screen, copy each cell's shade as a step: 0 for the empty colour, then 1, 2, 3, 4 brightest, with "levels":5 and "scale":"linear", so the chart shows exactly what you saw. Count the columns and rows; never shorten the grid.
- "ramp": accent (default, Wren's own colour), violet, green, blue, orange, or a list of exactly "levels" colours "#rrggbb". "levels" 2 to 9, default 5. "scale": "rank" (default for raw counts) or "linear".

BARS: {"kind":"bars","title":"...","bars":[{"label":"...","value":12}],"unit":"h","highlight":2,"caption":"..."}
- 1 to ${CHART_LIMITS.bars} bars, values below zero allowed (a loss hangs under the zero line), in the order that reads best (the source's, or largest first). "highlight" is the index of the one bar the answer is about.

LINE: {"kind":"line","title":"...","x":["Mon","Tue",...],"series":[{"name":"...","values":[3,null,5]}],"unit":"C","caption":"..."}
- 2 to ${CHART_LIMITS.points} x labels, 1 to ${CHART_LIMITS.series} series, each with one value per x label (null for a gap).
- Each series "name" says what is measured and in what unit ("GDP, trillion US dollars"); with one series it is the label over the axis, so never leave it vague.

Every title, label and caption is plain text, at most ${CHART_LIMITS.text} characters for labels and ${CHART_LIMITS.title} for titles and captions. The title says what is measured; the caption says the one thing to notice, in plain words. Use the real numbers you were given; never invent data. Use every number you were handed, each in its own place: never drop one, and never write null for a value you have.`;

export const CHART_FORMAT = `You turn data into one chart, written as a single JSON object and nothing else: no prose, no code fence.

${CHART_SPEC}`;

   
                                                                               
                                                                                              
                                                          
   
export const CHART_HAND_FORMAT = `After ${CHART_MARK} on its own line, write one chart as a single JSON object and nothing else: no prose, no code fence, nothing after it. The numbers come from the question, Wren's answer or the screen, as given.

${CHART_SPEC}`;

                                                                     
export function chartAsk(ask: string, data: string): string {
  return `Asked: ${ask.replace(/\s+/g, ' ').trim().slice(0, 300)}\nData:\n${data.slice(0, 12000)}`;
}

export type ChartReply =
  | { done: false }
  | { done: true; ok: true; spec: unknown; chart: Chart }
  | { done: true; ok: false; count: number; reasons: Reason[] };

   
                                                                                                    
                                                                                               
                                                                                            
                                                                                                  
                                                            
   
export function readChartReply(text: string, final = false): ChartReply {
  const fail = (path: string, message: string): ChartReply => ({ done: true, ok: false, count: 1, reasons: [{ path, message }] });
  const at = text.indexOf(CHART_MARK);
  const body = at >= 0 ? text.slice(at + CHART_MARK.length) : text;
  const start = body.indexOf('{');
  if (start < 0) return final ? fail('chart', 'the reply held no chart') : { done: false };
                                                                               
  let depth = 0;
  let inString = false;
  let escaped = false;
  let end = -1;
  for (let i = start; i < body.length; i++) {
    const ch = body[i];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === '\\') escaped = true;
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') inString = true;
    else if (ch === '{') depth++;
    else if (ch === '}' && --depth === 0) {
      end = i;
      break;
    }
  }
  if (end < 0) return final ? fail('chart', 'the reply ended before the chart was complete') : { done: false };
  let spec: unknown;
  try {
    spec = JSON.parse(body.slice(start, end + 1));
  } catch (e) {
    return fail('chart', `not JSON: ${String((e as Error)?.message ?? e).slice(0, 80)}`);
  }
  const c = validateChart(spec);
  return c.ok ? { done: true, ok: true, spec, chart: c.chart } : { done: true, ok: false, count: c.count, reasons: c.reasons };
}
