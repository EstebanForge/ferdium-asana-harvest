# AGENTS.md

Ferdium custom recipe (`asana-harvest`) for `https://app.asana.com` that injects a Harvest time-tracking clock button into Asana task panes and opens a Shadow DOM modal backed by Harvest's official `platform.harvestapp.com/platform/timer` iframe (with Harvest v2 API + PAT fallback).

## Commands

- `npm run check`: syntax-checks every runtime JS file (`node --check`).
- `npm test`: runs `node --test test/*.test.js` (zero external dependencies, Node stdlib only).
- `bash -n scripts/install.sh` (and `shellcheck scripts/install.sh` when installed): run after touching installer scripts.
- Reload Ferdium's Asana service (`Cmd+R` / `Ctrl+R`) to test UI changes live via the dev recipe symlink/junction.

## Architecture and Non-Obvious Rules

- Zero runtime npm dependencies: keep everything pure Node stdlib + browser DOM APIs so Ferdium loads the recipe without `node_modules`.
- `webview.js` runs in Ferdium's Electron preload context with Node access; `lib/harvest-api.js` uses `node:https` specifically to bypass Asana CSP and CORS.
- `lib/asana-dom.js`: `SELECTORS` mirror the official Harvest Chrome (`4.1.40.0`) and Firefox (`3.1.29`) extensions. Keep semantic selectors first and attribute fallbacks second for Asana's hashed CSS-module redesign. Prefer `taskPane.dataset.taskId` and `taskPane.getAttribute('aria-label')` over URL parsing.
- `lib/modal.js`: render everything inside the Shadow DOM root using `createElement` + `textContent` (never `innerHTML` with API/DOM data). Drive UI states exclusively through `MODAL_STATE` and `transition()`.
- Default auth flow is the embedded `platform.harvestapp.com/platform/timer` iframe (`MODAL_STATE.SIGN_IN`). It persists login via Ferdium's session cookie, so open it directly whenever no manual PAT config exists.
- `lib/harvest-auth.js`: enforce strict origin check (`event.origin === 'https://platform.harvestapp.com'`) on every `postMessage` handler (`auth:credentials`, `frame:resize`, `frame:close`, `timer:started`, `timer:stopped`). Remove `window` `message` and `document` `keydown` listeners in `close()`.
- `lib/config.js`: write credentials with `mode: 0o600` inside `~/.config/ferdium-asana-harvest/config.json`; never commit `config.json` or `.xpi`/`.crx` files.
- CSS cascade inside `SHADOW_CSS` in `lib/modal.js`: keep modifier rules like `.footer--split` after their base rules (`.footer`).
- Cross-platform installers: keep `scripts/install.sh` working on macOS (`Darwin`), Linux (`XDG_CONFIG_HOME:-~/.config`), and Windows Git Bash/MSYS (`APPDATA`), and keep `scripts/install.ps1` using a directory junction (no admin rights required).

## Verification

Before finishing any edit, run `npm run check && npm test` and confirm all tests pass. Write or update tests in `test/*.test.js` for any logic change in `lib/` or `scripts/`.
