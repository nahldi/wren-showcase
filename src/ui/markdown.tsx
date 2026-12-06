import { Fragment, memo, type ReactNode } from 'react';
import { cx } from './cx';

   
                                                                                                                                                                                                                                                                                       
   






export function Markdown({ text, className }: { text: string; className?: string }) {
  const blocks = splitBlocks(text);
  return (
    <div className={cx('md', className)}>
      {blocks.map((b, i) => (
        <Block key={i} src={b} />
      ))}
    </div>
  );
}

const Block = memo(function Block({ src }: { src: string }) {
  return <>{render(src)}</>;
});

                                                                                                 
                                                                                                
                                                                              
export function splitBlocks(src: string): string[] {
  const out: string[] = [];
  let cur: string[] = [];
  let fence = false;
  for (const line of src.replace(/\r\n?/g, '\n').split('\n')) {
    if (/^```/.test(line)) fence = !fence;
    if (!fence && !line.trim()) {
      if (cur.length) out.push(cur.join('\n'));
      cur = [];
      continue;
    }
    cur.push(line);
  }
  if (cur.length) out.push(cur.join('\n'));
  return out;
}

const KEY = /^(Ctrl|Alt|Shift|Win|Esc|Enter|Space|Tab|Backspace|Delete|Up|Down|Left|Right|F\d{1,2}|[A-Z0-9])$/;

function render(src: string): ReactNode[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n');
  const out: ReactNode[] = [];
  let i = 0;
  let key = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i++;
      continue;
    }
    const fence = /^```(\w*)/.exec(line);
    if (fence) {
      const buf: string[] = [];
      i++;
      while (i < lines.length && !/^```/.test(lines[i])) buf.push(lines[i++]);
      i++;
      out.push(
        <pre key={key++}>
          <code>{buf.join('\n')}</code>
        </pre>,
      );
      continue;
    }
    const h = /^(#{1,3})\s+(.*)/.exec(line);
    if (h) {
      const Tag = `h${h[1].length}` as 'h1' | 'h2' | 'h3';
      out.push(<Tag key={key++}>{inline(h[2])}</Tag>);
      i++;
      continue;
    }
    if (/^(-{3,}|\*{3,})\s*$/.test(line)) {
      out.push(<hr key={key++} />);
      i++;
      continue;
    }
    if (/^>\s?/.test(line)) {
      const buf: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i])) buf.push(lines[i++].replace(/^>\s?/, ''));
      out.push(<blockquote key={key++}>{render(buf.join('\n'))}</blockquote>);
      continue;
    }
    if (/^\|/.test(line) && /^\|?\s*:?-{2,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && /^\|/.test(lines[i])) rows.push(cells(lines[i++]));
      out.push(
        <table key={key++}>
          <thead>
            <tr>
              {head.map((c, j) => (
                <th key={j}>{inline(c)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, j) => (
              <tr key={j}>
                {r.map((c, k) => (
                  <td key={k}>{inline(c)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>,
      );
      continue;
    }
    const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)/.exec(line);
    if (li) {
      const ordered = /\d/.test(li[2]);
      const items: string[] = [];
      while (i < lines.length) {
        const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)/.exec(lines[i]);
        if (m && m[1].length === li[1].length) {
          items.push(m[3]);
          i++;
        } else if (lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
          items[items.length - 1] += '\n' + lines[i].trim();
          i++;
        } else break;
      }
      const Tag = ordered ? 'ol' : 'ul';
      out.push(
        <Tag key={key++}>
          {items.map((t, j) => (
            <li key={j}>{inline(t)}</li>
          ))}
        </Tag>,
      );
      continue;
    }
                                                                                                                                                                                                   




    const buf: string[] = [lines[i++]];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3}\s|```|>|\||\s*([-*+]|\d+[.)])\s)/.test(lines[i])) buf.push(lines[i++]);
    out.push(<p key={key++}>{inline(buf.join(' '))}</p>);
  }
  return out;
}

function cells(row: string): string[] {
  return row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());
}

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\*[^*]+\*)|(\[[^\]]+\]\([^)]+\))|(https?:\/\/[^\s)]+)/g;

function inline(text: string): ReactNode {
  const parts: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(INLINE)) {
    const idx = m.index ?? 0;
    if (idx > last) parts.push(withBreaks(text.slice(last, idx), k++));
    const tok = m[0];
    if (m[1]) {
      const code = tok.slice(1, -1);
      parts.push(KEY.test(code) ? <kbd key={k++}>{code}</kbd> : <code key={k++}>{code}</code>);
    } else if (m[2]) parts.push(<strong key={k++}>{inline(tok.slice(2, -2))}</strong>);
    else if (m[3]) parts.push(<em key={k++}>{inline(tok.slice(1, -1))}</em>);
    else if (m[4]) {
      const mm = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(tok)!;
      parts.push(
        <a key={k++} href={mm[2]} target="_blank" rel="noreferrer">
          {mm[1]}
        </a>,
      );
    } else if (m[5])
      parts.push(
        <a key={k++} href={tok} target="_blank" rel="noreferrer">
          {tok}
        </a>,
      );
    last = idx + tok.length;
  }
  if (last < text.length) parts.push(withBreaks(text.slice(last), k++));
  return parts.length === 1 ? parts[0] : parts;
}

function withBreaks(s: string, key: number): ReactNode {
  const bits = s.split('\n');
  if (bits.length === 1) return s;
  return (
    <Fragment key={key}>
      {bits.map((b, i) => (
        <Fragment key={i}>
          {i > 0 && <br />}
          {b}
        </Fragment>
      ))}
    </Fragment>
  );
}
