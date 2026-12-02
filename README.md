# Ultimatecord

A Discord client mod by **Scoobs**, built on [Vencord](https://github.com/Vendicated/Vencord).

Ultimatecord contains **all of Vencord's built-in plugins** plus plugins made for Ultimatecord:

| Plugin | Author | Notes |
|---|---|---|
| Every Vencord plugin | Vencord contributors | Unchanged, in `src/plugins` |
| **Full Game Data** v1.0.0 | Scoobs | `src/plugins/fullGameData`, see its README |

## Credits and license

Ultimatecord is a fork of Vencord (c) Vendicated and the Vencord contributors, and is licensed under
**GPL-3.0-or-later**, the same license. The full license text is in `LICENSE`. The original Vencord README is kept as
`README.vencord-original.md`. Ultimatecord is not affiliated with or endorsed by Vencord or Discord.

Using a client mod may go against Discord's Terms of Service. Use it at your own risk.

## Building on Windows

You need [Node.js](https://nodejs.org) (LTS) and pnpm (`npm install -g pnpm`).

```powershell
pnpm install --frozen-lockfile
.\scripts\build-windows.ps1
pnpm inject
```

`build-windows.ps1` works with or without git installed. If you cloned with git, plain `pnpm build` also works.
Fully quit Discord (system tray, Quit) before `pnpm inject`, then reopen it and enable plugins under
**Settings, Ultimatecord/Vencord, Plugins**.

Internal names (settings labels, `Vencord` globals, the `dist` file names) still say "Vencord" in this version.
That keeps every Vencord plugin and patch working. Deeper rebranding comes later.

## Adding your own plugins

Put each plugin in its own folder with an `index.ts` or `index.tsx` inside `src/plugins` (shipped with Ultimatecord)
or `src/userplugins` (private to your machine, git-ignored), then rebuild.

## Not done yet

- The `.exe` installer and the auto-updater. Today you build from source.
- Rebranding of in-app text.
