import { FolderOpen, Power, RotateCcw } from 'lucide-react';
import { Button, Keycaps } from '../../ui';
import { Page, Group, Row } from '../shell';
import { inTauri, ipc, useAsync, useSettings } from '../api';
import { go } from '../App';
import pkg from '../../../package.json';

export default function About() {
  const { s } = useSettings();
  const dir = useAsync(async () => (inTauri ? ipc.dataDir() : Promise.resolve('')), []);
  const home = useAsync(async () => (inTauri ? ipc.homeDir() : Promise.resolve('')), []);
  const open = (p: string) => inTauri && p && ipc.open(p);

  return (
    <Page title="About" lede="A helper in the notch that sees what you show it, talks back and points">
      <Group label="Quick keys">
        <Row title="Talk" sub="Hold, ask, let go">
          <Keycaps keys={s.hotkeys.talk} suffix="hold" />
        </Row>
        <Row title="Type" sub="Opens the quick bar">
          <Keycaps keys={[...s.hotkeys.talk, s.hotkeys.quickbarKey]} />
        </Row>
        <Row title="Stop" sub="Clears the screen and cancels">
          <Keycaps keys={['esc']} />
        </Row>
      </Group>
      <Group label="This install">
        <Row title="Version">
          <span className="t-sm tnum select-text">{pkg.version}</span>
        </Row>
        <Row title="Data folder" sub={<span className="select-text break-all">{dir.data || (dir.error ? 'Not connected to Wren core.' : '')}</span>}>
          <Button size="sm" icon={<FolderOpen size={13} />} onClick={() => open(dir.data!)} disabled={!dir.data}>
            Open
          </Button>
        </Row>
        <Row title="Logs" sub={<span className="select-text break-all">{dir.data ? `${dir.data}\\logs` : ''}</span>}>
          <Button size="sm" icon={<FolderOpen size={13} />} onClick={() => open(`${dir.data}\\logs`)} disabled={!dir.data}>
            Open
          </Button>
        </Row>
        <Row title="Home folder" sub={<span className="select-text break-all">{home.data}</span>} />
      </Group>
      <Group label="Setup">
        <Row title="Replay the setup" sub="The five short screens from the first run">
          <Button size="sm" icon={<RotateCcw size={13} />} onClick={() => go('welcome')}>
            Replay
          </Button>
        </Row>
        <Row title="Quit Wren" sub="Stops the hotkeys and the companion. Start it again from the Start menu.">
          <Button size="sm" variant="danger" icon={<Power size={13} />} onClick={() => inTauri && ipc.quit()} disabled={!inTauri}>
            Quit
          </Button>
        </Row>
      </Group>
      <p className="t-xs font-normal text-ink-3">Built with Tauri, React and system WebView2. No bundled browser, no bundled model, no account required.</p>
    </Page>
  );
}
