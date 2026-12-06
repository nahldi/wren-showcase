# Wren

A Windows desktop AI companion that stays in a small screen-edge notch, answers by voice, reads the screen when asked, draws pointers over other applications, and runs background tasks.

Wren combines a native Rust core with a React interface in Tauri. This is a source showcase of an actively developed prototype; it is not a prebuilt installer.

## What it does

- Voice and text conversations, with a screen-aware overlay and an expandable answer view.
- Speech recognition and speech output, including optional local engines.
- On-screen pointing, annotations, charts and 3D explanations.
- Background tasks and integration with locally installed Claude Code and Codex sessions.
- Multiple model providers, local model servers and a configurable OpenAI-compatible endpoint.
- Local history, memory, tasks and settings, with a selectable local-only mode.

## Architecture

| Area | Responsibility |
| --- | --- |
| `src-tauri/src/` | Native Windows integration, capture, input hooks, HTTP, encrypted secret storage and process/session bridges |
| `shared/brain/` | Conversation flow, speech, context, tasks, memory and history |
| `shared/providers/` | Model and CLI provider adapters |
| `src/overlay/` | Screen-edge notch, answer peek, pointers and annotations |
| `src/panel/` | Chat, tasks, sessions, models and settings |
| `tests/` | Behavior and regression tests |

The native core owns provider credentials. Users configure their own accounts, keys or local servers; no account credentials or conversation data are included.

## Development

Native builds target Windows and require Rust with the MSVC toolchain, the Windows C++ build tools and WebView2. Use Node.js with native TypeScript support for the tests (Node 24 or newer).

```sh
npm ci
npm run typecheck
npm test
npm run build:web
npm run dev
```

Create a Windows application bundle with `npm run build`. Provider integrations require your own credentials or independently installed CLI tools. Optional local speech/model engines may download model weights when configured.

## Source showcase

This snapshot contains application source, tests, app icons and fonts. Private development journals, recorded evidence, machine-specific repository synchronization, personal settings and previous Git history are omitted. The individual UI probes under `tools/gate/` use relative imports and require an installed test-channel-enabled app.

The Windows native application has not been built or exercised as part of preparing this source export. Existing tests and build commands are included so the project can be validated on the target platform.

Third-party notices, including the bundled font license, remain with the relevant assets. No project-wide license has been added to this snapshot.

