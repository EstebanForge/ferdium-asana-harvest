# ferdium-asana-harvest

Ferdium custom recipe for Asana that injects a Harvest time tracking button into task toolbars and opens an inline Shadow DOM modal powered by Harvest API v2.

## Requirements

- Ferdium desktop app
- Harvest account with a Personal Access Token (create one at https://id.getharvest.com/developers)

## Install in Ferdium

### macOS and Linux (and Windows Git Bash)

```bash
chmod +x scripts/install.sh
./scripts/install.sh
```

Target directories:

- macOS: `~/Library/Application Support/Ferdium/recipes/dev/asana-harvest`
- Linux: `${XDG_CONFIG_HOME:-~/.config}/Ferdium/recipes/dev/asana-harvest`
- Windows (Git Bash): `$APPDATA/Ferdium/recipes/dev/asana-harvest`

### Windows (PowerShell)

```powershell
.\scripts\install.ps1
```

Creates a directory junction at `%APPDATA%\Ferdium\recipes\dev\asana-harvest` (no admin rights required).

### Finish setup

2. Restart Ferdium.
3. Add a new service from **Development / Custom recipes** and select **Asana + Harvest**.
4. Open any Asana task, click the Harvest clock icon in the task toolbar, and click **Sign in with Harvest** (uses the same `platform.harvestapp.com` `auth:credentials` flow as the official Chrome/Firefox extensions). If Asana's CSP blocks the iframe, use the manual Account ID and Personal Access Token fields in the same modal as fallback.

Credentials are stored locally at `~/.config/ferdium-asana-harvest/config.json` with file mode `0600`.

You can also provide credentials through environment variables:

- `FERDIUM_HARVEST_ACCOUNT_ID`
- `FERDIUM_HARVEST_TOKEN`

## Development

```bash
npm run check
npm test
```

## Notes

- Requests go through Node's `https` module from Ferdium's preload context to bypass Asana CSP and CORS.
- The modal renders inside a Shadow DOM root so Asana styles do not leak into it.
- If Asana changes its task toolbar classes, update `SELECTORS` in `lib/asana-dom.js`.
