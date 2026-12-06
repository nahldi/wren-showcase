                                                                                                 
                                                                                                 
                                                                             
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react';
import { Check, Copy, ExternalLink, X } from 'lucide-react';
import { Button, ErrorNote, IconButton, Markdown, Skeleton, toast } from '../ui';
import { inTauri, ipc } from './api';
import { capText, DOC_MAX, isMarkdown, type Doc } from './doc';

                                                                  
function kb(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString()} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function DocPane({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const [text, setText] = useState<string | null>(doc.kind === 'answer' ? doc.text : null);
                                                                           
  const [unread, setUnread] = useState(0);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [tick, setTick] = useState(0);
  const head = useRef<HTMLHeadingElement | null>(null);
  const key = doc.kind === 'answer' ? `a:${doc.id}` : `f:${doc.taskId}/${doc.name}`;

                                                                                                 
                                                                                       
                                                                                               
  useEffect(() => {
    setUnread(0);
    if (doc.kind === 'answer') {
      setText(doc.text);
      setErr(null);
      return;
    }
    let alive = true;
    setText(null);
    setErr(null);
                                                                                          
    ipc.taskOutputRead(doc.taskId, doc.name, DOC_MAX).then(
      (r) => {
        if (!alive) return;
        setText(r.text);
        setUnread(Math.max(0, r.size - r.read));
      },
      (e) => alive && setErr(`Could not read ${doc.title}: ${String((e as Error)?.message ?? e)}`),
    );
    return () => {
      alive = false;
    };
                                                     
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tick]);

                                                                                                   
                                 
  useEffect(() => {
    head.current?.focus({ preventScroll: true });
  }, [key]);

  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === 'Escape' && !e.defaultPrevented) {
      e.stopPropagation();
      onClose();
    }
  };

  const shown = text === null ? null : capText(text);
  const md = doc.kind === 'answer' || isMarkdown(doc.title);
  const copy = async () => {
    if (text === null) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1200);
    } catch (e) {
      toast({ title: 'Copy failed', description: String(e), tone: 'danger' });
    }
  };

  return (
    <section className="doc-pane" aria-label={`Document: ${doc.title}`} onKeyDown={onKey}>
      <header className="doc-head">
        <div className="min-w-0 flex-1">
          <h2 ref={head} tabIndex={-1} className="doc-title">
            {doc.title}
          </h2>
          <p className="doc-meta">{doc.kind === 'answer' ? doc.meta : `output/${doc.name}`}</p>
        </div>
        {doc.kind === 'file' && inTauri && (
          <Button size="sm" variant="secondary" icon={<ExternalLink size={16} />} title={doc.abs} onClick={() => void ipc.open(doc.abs).catch((e) => toast({ title: 'Could not open it', description: String(e), tone: 'danger' }))}>
            Open in its app
          </Button>
        )}
        <IconButton size="sm" label={copied ? 'Copied' : 'Copy the document'} onClick={copy} disabled={text === null}>
          {copied ? <Check size={16} /> : <Copy size={16} />}
        </IconButton>
        <IconButton size="sm" label="Close the document" onClick={onClose}>
          <X size={16} />
        </IconButton>
      </header>
      <div className="doc-body select-text">
        {err && <ErrorNote error={err} retry={() => setTick((n) => n + 1)} />}
        {!err && shown === null && (
          <div className="flex flex-col gap-3">
            <Skeleton className="w-[60%] h-5" />
            <Skeleton className="w-[90%] h-16" />
          </div>
        )}
        {!err && shown !== null && shown.text.trim() === '' && <p className="doc-note">This file is empty.</p>}
        {!err && shown !== null && shown.text.trim() !== '' && (md ? <Markdown text={shown.text} /> : <pre className="doc-pre">{shown.text}</pre>)}
        {!err && shown !== null && unread > 0 && (
          <p className="doc-note">
            The last {kb(unread)} of this file are not shown here. Open in its app for the whole file.
          </p>
        )}
        {!err && shown !== null && unread === 0 && shown.cut > 0 && (
          <p className="doc-note">
            The last {shown.cut.toLocaleString()} characters are not shown here.{doc.kind === 'file' ? ' Open in its app for the whole file.' : ''}
          </p>
        )}
      </div>
    </section>
  );
}
