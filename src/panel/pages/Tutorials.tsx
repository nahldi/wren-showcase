/// <reference types="vite/client" />
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BookOpen, ChevronRight, RotateCcw } from 'lucide-react';
import { Button, Card, Markdown } from '../../ui';
import { Page } from '../shell';
import { go } from '../App';

const files = import.meta.glob('/docs/tutorials/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

type Lesson = { id: string; order: number; title: string; summary: string; minutes: number; body: string };

function parse(path: string, raw: string): Lesson {
  const lines = raw.replace(/\r\n?/g, '\n').split('\n');
  const title = (lines.find((l) => l.startsWith('# ')) ?? '# Lesson').slice(2).trim();
  const summary = (lines.find((l) => l.startsWith('> ')) ?? '').slice(2).trim();
  const id = path.split('/').pop()!.replace(/\.md$/, '');
  const order = Number(/^(\d+)/.exec(id)?.[1] ?? 99);
  const body = lines.filter((l) => !l.startsWith('# ') && !l.startsWith('> ')).join('\n').trim();
  const minutes = Math.max(1, Math.round(body.split(/\s+/).length / 160));
  return { id, order, title, summary, minutes, body };
}

export default function Tutorials() {
  const lessons = useMemo(
    () =>
      Object.entries(files)
        .map(([p, raw]) => parse(p, raw))
        .sort((a, b) => a.order - b.order),
    [],
  );
  const [openId, setOpenId] = useState<string | null>(null);
  const open = lessons.find((l) => l.id === openId) ?? null;

                                                                                                
                                                                                                
                                                               
  const listAt = useRef(0);
  const scroller = () => document.getElementById('main');
  const show = (id: string | null) => {
    const sc = scroller();
    if (!openId && sc) listAt.current = sc.scrollTop;
    setOpenId(id);
  };
  useLayoutEffect(() => {
    const sc = scroller();
    if (sc) sc.scrollTop = openId ? 0 : listAt.current;
  }, [openId]);

  if (open) {
    const i = lessons.indexOf(open);
    const next = lessons[i + 1];
    return (
      <Page
        title={open.title}
        lede={open.summary}
        actions={
          <Button variant="ghost" icon={<ArrowLeft size={14} />} onClick={() => show(null)}>
            All lessons
          </Button>
        }
      >
        <Card>
          <Markdown text={open.body} />
        </Card>
        <div className="flex items-center justify-between gap-2">
          <span className="t-xs font-normal text-ink-3">
            Lesson {i + 1} of {lessons.length}
          </span>
          {next ? (
            <Button variant="primary" onClick={() => show(next.id)} icon={<ChevronRight size={14} />}>
              Next: {next.title}
            </Button>
          ) : (
            <Button variant="primary" onClick={() => go('chat')}>
              Done, open Chat
            </Button>
          )}
        </div>
      </Page>
    );
  }

  return (
    <Page
      title="Tutorials"
      lede="Five short lessons. Each one is a real thing to try, with the exact keys."
      actions={
        <Button icon={<RotateCcw size={14} />} onClick={() => go('welcome')}>
          Replay setup
        </Button>
      }
    >
      {lessons.length === 0 && (
        <Card>
          <p className="t-sm text-ink-2 flex items-center gap-2">
            <BookOpen size={16} /> No lessons found in docs/tutorials.
          </p>
        </Card>
      )}
      {                                                                                       
                                                                                                    }
      <div className="card overflow-hidden flex flex-col">
        {lessons.map((l, i) => (
                                                                                                     
                                                                                    
          <button key={l.id} type="button" onClick={() => show(l.id)} className="lesson-row text-left px-4 py-3 flex items-center gap-4 border-t border-line first:border-t-0 group">
            <span className="w-7 h-7 rounded-full bg-surface-3 text-ink-2 grid place-items-center t-xs font-medium tnum flex-none">{i + 1}</span>
            <span className="min-w-0 flex-1">
              <span className="block t-sm font-medium">{l.title}</span>
              <span className="block t-xs font-normal text-ink-2 mt-0.5">{l.summary}</span>
            </span>
            <span className="t-xs font-normal text-ink-3 tnum flex-none">{l.minutes} min</span>
            <ChevronRight size={16} className="text-ink-3 group-hover:text-ink flex-none" />
          </button>
        ))}
      </div>
    </Page>
  );
}
