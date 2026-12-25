# pi-gui

A minimal, restrained **cross-platform desktop GUI** for the [Pi coding agent](https://github.com/earendil-works/pi), built with **Tauri v2 (Rust)** directly over `pi --mode rpc`.

## Design philosophy

Pi stays minimal on purpose. `pi-gui` follows the same rule:

- **Thin desktop shell over `pi --mode rpc`** — no rewritten agent loop, no duplicate config or auth store, full inheritance of your existing Pi settings, models, extensions, skills, and MCP servers.
- **No local HTTP port in desktop mode** — the Rust backend spawns `pi --mode rpc` directly over stdio with strict LF-delimited JSONL framing (avoiding Unicode line-separator bugs).
- **Codex-inspired 3-column workbench** — collapsible left sidebar (sessions + slash commands), clean center transcript with model & thinking controls anchored in the composer, and collapsible right toolbar (tool activity + context & usage).
- **Zero frontend build step** — plain HTML, CSS, and vanilla ES modules packaged directly into a lightweight `~10.8 MiB` macOS app bundle.

## Features

- **Bilingual UI (`EN` / `中文`)** — auto-detected from system locale, instant toggle, persisted locally
- **Desktop session management** — search, `All / Here` workspace scope filter, `Time / Folder` grouping, local pinning, inline rename (`Enter`/`Esc`), and two-click inline delete (strictly restricted to `~/.pi/agent/sessions/*.jsonl`)
- **Codex-style composer** — model selector, thinking-level selector, image attachments (picker / paste / drag-and-drop), `/` slash command autocomplete (including built-in `/compact`, `/clone`, `/export`), and quiet running state (`Stop` + `Send`)
- **Collapsible sidebars with shortcuts** — `⌘B` / `Ctrl+B` toggles sessions sidebar, `⌘⌥B` / `⌘⇧B` toggles right toolbar
- **Live tool & usage toolbar** — collapsible thinking and tool execution blocks with `durationMs`, click-to-jump tool history, context bar, token breakdown, and cost
- **Extension UI support** — inline handling for RPC `extension_ui_request` (`select`, `confirm`, `input`, `editor`, `notify`, `setStatus`, `setTitle`, `set_editor_text`)
- **Dark & light themes** — restrained palette with automatic sun/moon icon toggle
- **First-run `pi` CLI setup** — detects missing `pi` CLI and offers one-click install via `npm` (or copyable command + recheck) without bundling upstream Pi source into this repo

## Requirements

- `pi` CLI installed (auto-detected from `PI_BIN`, `/opt/homebrew/bin/pi`, `/usr/local/bin/pi`, or `PATH`)
- Rust + Cargo (for building the Tauri v2 desktop app)
- Node.js `>= 20` (for `@tauri-apps/cli` or optional local web dev mode)

## Development & Build

```bash
# Syntax check frontend & helper server
npm run check

# Run desktop app in dev mode
npm run desktop:dev

# Build macOS .app bundle
npm run desktop:build
```

An optional local web bridge (`node server.mjs`) is also kept for quick browser debugging:

```bash
node server.mjs --open
```

## Security

- Desktop mode communicates strictly via Tauri IPC and child-process stdio (no listening HTTP port)
- Session deletion canonicalizes paths and refuses any file outside the Pi sessions directory
- All rendered Markdown/HTML output is escaped
- Forwarded RPC commands are allowlisted

## License

MIT
