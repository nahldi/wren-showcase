import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;

                                                                             
const surfaces = ['overlay', 'quickbar', 'panel'] as const;

   
                                                                                       
                                                                                              
                                                                      
   
const only = process.env.WREN_SURFACES?.split(',').map((s) => s.trim()).filter(Boolean);
const present = surfaces.filter(
  (s) => existsSync(resolve(root, `${s}.html`)) && (!only || (only.includes(s) && !only.includes('none'))),
);

   
                                                                                             
                                                                                               
                                                                                            
                                        
   
   
                                                                                                 
              
  
                                                                                              
                                                                                              
                                                                                              
                                                                                                
                                                  
   
function buildStamp(): Plugin {
  const at = new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString().replace('T', ' ').slice(0, 19);
  return {
    name: 'wren-build-stamp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(/<html(\s|>)/, `<html data-built="${at} CDT"$1`);
    },
  };
}

function placeholders(): Plugin {
  return {
    name: 'wren-placeholders',
    apply: 'build',
    writeBundle(options) {
      const dir = options.dir ?? resolve(root, 'dist');
      for (const s of surfaces) {
        if (present.includes(s)) continue;
        writeFileSync(
          resolve(dir, `${s}.html`),
          `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>Wren ${s}</title>
    <style>
      html, body { margin: 0; height: 100%; background: transparent; color: #e8ecff;
        font: 13px/1.5 "Segoe UI Variable Text", "Segoe UI", system-ui, sans-serif; }
      main { padding: 16px; }
      code { color: #7c9cff; }
    </style>
  </head>
  <body>
    <main><p>Wren <code>${s}</code> is not built yet.</p></main>
    <script>
      (function () {
        var t = window.__TAURI_INTERNALS__;
        if (!t) return;
        ['ptt', 'dictate', 'esc', 'overlay:monitor', 'settings', 'reminder:due', 'watch:hit',
         'watch:end', 'sessions:finished', 'bridge:say', 'bridge:ask', 'bridge:point',
         'bridge:notify', 'hotkey:captured', 'quickbar:open', 'paused'].forEach(function (name) {
          t.invoke('plugin:event|listen', {
            event: name,
            target: { kind: 'Any' },
            handler: t.transformCallback(function (e) {
              console.log('[' + name + '] ' + JSON.stringify(e.payload) + ' at ' + performance.now().toFixed(1) + 'ms');
              if ('${s}' === 'overlay') {
                t.invoke('latency_mark', { tag: 'event ' + name + ' ' + JSON.stringify(e.payload) });
              }
            }),
          });
        });
        console.log('${s} placeholder listening for core events');
        if ('${s}' !== 'overlay') return;
        // Core self-test: with diagnostics.selfTest on, every command this lane exposes is
        // called from a real webview and its answer is printed to the app log. This runs in the
        // placeholder only, so it disappears the moment the real overlay page lands.
        t.invoke('settings_get').then(function (s) {
          if (!s || !s.diagnostics || !s.diagnostics.selfTest) return;
          var say = function (line) { t.invoke('latency_mark', { tag: 'selftest ' + line }); };
          var fail = function (name) { return function (e) { say(name + ' FAILED ' + e); }; };
          t.invoke('privacy_check').then(function (p) { say('privacy_check ' + JSON.stringify(p)); }, fail('privacy_check'));
          t.invoke('monitors').then(function (mons) {
            say('monitors ' + mons.length + ' ' + JSON.stringify(mons));
            // Watch the monitor the test can actually change.
            t.invoke('watch_start', { what: 'self test watch', minutes: 1, monitor: mons[0].id })
              .then(function (w) { say('watch_start ' + w.id + ' monitor ' + w.monitor); }, fail('watch_start'));
          }, fail('monitors'));
          t.invoke('metrics').then(function (m) { say('metrics ' + JSON.stringify(m)); }, fail('metrics'));
          t.invoke('bridge_info').then(function (b) { say('bridge_info port ' + (b && b.port)); }, fail('bridge_info'));
          t.invoke('capture_take').then(function (shots) {
            say('capture_take ' + shots.length + ' shots ' + shots.map(function (x) {
              return x.kind + ' ' + x.width + 'x' + x.height + ' ' + x.ms + 'ms ' + Math.round(x.jpeg_b64.length / 1024) + 'kB';
            }).join(' | '));
          }, fail('capture_take'));
          t.invoke('capture_window', { maxEdge: 1200 }).then(function (w) {
            say('capture_window ' + w.width + 'x' + w.height + ' ' + w.ms + 'ms label=' + JSON.stringify(w.label));
          }, fail('capture_window'));
          t.invoke('smart_context_take', { waitMs: 2500 }).then(function (c) {
            say('smart_context ' + (c ? ('ocr=' + c.ocr.length + ' elements=' + c.elements.length + ' ms=' + c.ms + ' cached=' + c.cached + ' window=' + JSON.stringify(c.window.process)) : 'null'));
            // Point at the middle of the monitor and ask what a person would click there.
            var cx = Math.round(screen.width / 2), cy = Math.round(screen.height / 2);
            t.invoke('element_at', { x: cx, y: cy }).then(function (e) { say('element_at ' + JSON.stringify(e)); }, fail('element_at'));
            t.invoke('click_target', { x: cx, y: cy, radius: 200 }).then(function (e) { say('click_target ' + JSON.stringify(e)); }, fail('click_target'));
          }, fail('smart_context'));
          t.invoke('reminder_add', { text: 'self test reminder', inMinutes: 0.05, kind: 'timer' })
            .then(function (r) { say('reminder_add id=' + r.id + ' due in ' + Math.round(r.due_ms - Date.now()) + 'ms'); }, fail('reminder_add'));
          // Save one capture so a person can look at it and see that the overlay is not in it.
          t.invoke('capture_now', { all: false, maxEdge: 1600 }).then(function (shots) {
            if (!shots.length) return say('capture_now returned nothing');
            t.invoke('fs_write_b64', { rel: 'selftest-capture.jpg', b64: shots[0].jpeg_b64 })
              .then(function (p) { say('capture written to ' + p); }, fail('fs_write_b64'));
          }, fail('capture_now'));
          setTimeout(function () {
            t.invoke('reminder_list', {}).then(function (l) { say('reminder_list ' + JSON.stringify(l)); }, fail('reminder_list'));
            t.invoke('hotkey_capture', { timeoutMs: 1200 }).then(function (p) { say('hotkey_capture (no keys pressed) ' + JSON.stringify(p)); }, fail('hotkey_capture'));
          }, 9000);
        });
      })();
    </script>
  </body>
</html>
`,
        );
      }
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss(), buildStamp(), placeholders()],
                                                                                                    
  resolve: { alias: { '@shared': resolve(root, 'shared'), 'kokoro-js': resolve(root, 'node_modules/kokoro-js/dist/kokoro.web.js') } },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    target: 'chrome140',
    rollupOptions: {
                                                                                             
                                                    
      input: present.length
        ? Object.fromEntries(present.map((s) => [s, resolve(root, `${s}.html`)]))
        : { boot: resolve(root, 'shared/ipc.ts') },
    },
  },
  worker: { format: 'es' },
  server: {
    port: 5418,
    strictPort: true,
    watch: {
                                                                                             
                                                                                             
                                                                                            
                                                                                            
                                                                                           
      ignored: ['**/src-tauri/target/**', '**/.agent/**', '**/dist/**', '**/node_modules/**', '**/.git/**'],
    },
  },
});
