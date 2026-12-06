                                                                                     
                                                                                                 
                                                                       
import { useEffect, useState } from 'react';
import { Field, Tabs } from '../ui';
import { Row } from './shell';
import { ipc } from '../../shared/ipc';
import type { Settings } from './api';
import { plainRoot, resolveProjectsRoot, taskModel, TASK_MODELS } from '../../shared/brain/projects';

const inTauri = typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
type DeepPartial<T> = { [K in keyof T]?: T[K] extends object ? DeepPartial<T[K]> : T[K] };

                                                                                                  
                                                                                      
export function ProjectBuildRows({ s, patch }: { s: Settings; patch: (p: DeepPartial<Settings>) => unknown }) {
  const runner = s.models.agent?.runner === 'codex' ? 'codex' : 'claude';
  const models = TASK_MODELS[runner];
  const chosen = taskModel(runner, true, (key) => (key === `models.project.${runner}` ? (s.models.project?.[runner] ?? '') : ''));

  const saved = s.tasks?.projectsRoot ?? '';
  const [text, setText] = useState(saved);
  const [inUse, setInUse] = useState<string | null | undefined>(undefined);
  const [error, setError] = useState('');
  useEffect(() => setText(saved), [saved]);
                                                                                             
  useEffect(() => {
    if (!inTauri) return;
    let on = true;
    void (async () => {
      const home = await ipc.homeDir().catch(() => '');
      const root = await resolveProjectsRoot(saved, home, async (p) => (await ipc.pathKind(p)) === 'folder');
      if (on) setInUse(root);
    })();
    return () => {
      on = false;
    };
  }, [saved]);

  const save = async () => {
    const next = text.trim();
    if (next === saved) return;
    if (next) {
      if (!plainRoot(next)) return setError('Type the full path of a folder, starting at its drive letter.');
      const kind = await ipc.pathKind(next).catch(() => 'missing');
      if (kind !== 'folder') return setError('That is not a folder on this PC. Wren does not make this folder for you.');
    }
    setError('');
    patch({ tasks: { projectsRoot: next } });
  };

  const where = inUse === undefined ? 'Checking the folder' : inUse ? `A build that names a project works in ${inUse}, in that project's folder or a new one` : saved ? 'The folder saved here is not on this PC, so a project build is refused until it is' : 'No projects folder found. Type the full path of the folder your projects live in';

  return (
    <>
      {                                                                                           
                                                                                }
      <Row title="Project builds" sub="The model a build in a project folder runs on, strongest first">
        <Tabs aria-label="Project build model" tabs={models.map((m) => ({ id: m.id, label: m.name }))} value={chosen} onChange={(v) => patch({ models: { project: { [runner]: v } } })} />
      </Row>
      <Row title="Projects folder" sub={where} stack>
        {                                                                                          
                                                                                   }
        <Field
          aria-label="Projects folder"
          className="flex-1"
          placeholder="C:\Users\you\Desktop\projects"
          value={text}
          error={error || undefined}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => {
            setText(e.target.value);
            if (error) setError('');
          }}
          onBlur={() => void save()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save();
          }}
        />
      </Row>
    </>
  );
}
