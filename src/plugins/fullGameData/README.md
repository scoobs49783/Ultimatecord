# Full Game Data

**Version 1.0.0 · by Scoobs · GPL-3.0-or-later**

A plugin, built into Ultimatecord (and usable as a Vencord userplugin), that adds a **FULL GAME DATA** section to Discord user profiles showing the game that person is playing right now: artwork, platform, activity details, and (where a platform legitimately provides it) achievement progress.

It is a normal Vencord userplugin. It is not a separate client.

---

## Honest status of this build

| Claim | Status |
|---|---|
| Type-checks against Vencord's current source (HEAD `02579c4`, 30 Nov 2026) | Yes. `tsc` reported 0 errors in this plugin's files. `react` and `node` types were the real ones; `electron` was stubbed. |
| Tracker, 10-minute timeout, Steam/Xbox/Epic logic, caching, error handling | Yes. Run in a test harness with a fake network layer (not shipped). |
| Profile patches match the current Discord client | **Not tested.** They reuse the exact find/match patterns from Vencord's own ReviewDB plugin, but I could not run Discord in the build environment. Check the console after first launch (see Troubleshooting). |
| Steam API calls against the live Steam API | **Not tested live.** Endpoint paths and parameters were checked against Valve's documentation. Response parsing follows the community-documented shapes. |
| Xbox (OpenXBL) against a live account | **Not tested live.** Routes and fields are written from OpenXBL's documented v2 API and parsed defensively, but no real account was used. Treat Xbox as experimental. |
| Endcord compatibility | **None.** Endcord is a terminal client, not a Vencord fork. See "Compatibility". |
| Builds with `pnpm build` inside Vencord | Not run (the build environment had no network access for `pnpm install`). |

---

## What it shows

Only the game the person is **currently playing** (never a library):

- Game name and artwork (official Steam or Xbox artwork when it can be matched, then Rich Presence artwork, then a generated fallback)
- Platform badge, with a tooltip saying how it was determined (confirmed / reported / inferred / unknown)
- Playing status, elapsed time, Rich Presence details, state, and party size
- Completion percentage, achievements earned / total, latest unlock (Steam), gamerscore (Xbox)
- Which of Steam / Xbox / Epic Games the person has linked on their profile

Anything that can't be established is left out and replaced by a short explanation. Nothing is made up.

### 10 minute timeout

- While someone plays, their game is shown as **Playing now**.
- When they stop, the card stays as **Recently played** and counts down.
- 10 minutes after they stopped, the section is removed.
- If they start another game, the card updates immediately.

The "last game" memory is in RAM only. It covers people whose presence Discord sent while your client was running. It is capped at 1000 users, expired entries are pruned, and everything is cleared when the plugin stops. If someone stopped playing before you started Discord, there is nothing to show, because the plugin never saw them playing.

---

## Platforms, authentication and limitations

| Platform | What you get | What it needs | Limits |
|---|---|---|---|
| **Steam** | Artwork, genres/developer (public Store API). Platform confirmation, achievements, completion %, latest unlock (Web API). | Artwork: nothing. Achievements: **your own Steam Web API key** (https://steamcommunity.com/dev/apikey) **and** the viewed person must show a Steam account on their Discord profile **and** have "Game details" set to public on Steam. | Game is matched by exact name against the Steam Store, so unusual titles may not match. Private Steam profiles show a note instead of data. |
| **Xbox** | Artwork, achievements, completion %, gamerscore. | **Your own OpenXBL key** (https://xbl.io, sign in with your Microsoft account) **and** the viewed person must show an Xbox account on their Discord profile. | Third-party service, subject to its limits. Experimental, see status table. Xbox gamerscore is the Xbox equivalent of trophies. |
| **Epic Games** | Shows that the person has Epic linked, plus whatever Rich Presence provides. | Nothing. | **Epic has no public API for another player's achievements, playtime or current game.** Epic Online Services only works inside a game you publish. No Epic completion data is shown, and the plugin says so rather than pretending. |
| PlayStation | Not implemented. | | The spec asked for trophies "where supported". Only Xbox gamerscore is supported in 1.0.0. |

### How detection works

1. **Discord Rich Presence** is the source of truth for "what is this person playing". The plugin reads the "Playing" activity Discord already delivers to your client. It adds no tracking of its own.
2. Account links come from the **connections the person chose to display** on their Discord profile. The plugin never searches for accounts by name.
3. If you have set a Steam key and the person shows Steam, the plugin asks Steam what they are playing in order to confirm the platform. It only trusts Steam's answer if it matches the Rich Presence game.

### Privacy

- Nothing is read that Discord, Steam or Xbox would not already show you. Hidden activity, hidden connections and private Steam profiles produce less data, never a workaround.
- With **Look up artwork on the public Steam Store** enabled (default), the *name of the game being played* is sent to `store.steampowered.com`. Turn it off in settings to avoid this. Artwork then comes from Rich Presence only.
- API keys are stored **unencrypted** in Vencord's settings file on your computer. They are sent only to Steam / OpenXBL, and the plugin never logs request URLs.
- Network requests run in Electron's main process through an allowlist of three hosts (`api.steampowered.com`, `store.steampowered.com`, `xbl.io`), https only. Responses are cached (24 h for artwork/lookups, 5 min for achievements, 30 s after failures) and duplicate in-flight requests are merged.

---

## Installation

> In Ultimatecord this plugin is already built in (`src/plugins/fullGameData`). Build Ultimatecord as described in the root README and enable it in Settings, Plugins. The steps below are for adding it to a plain Vencord checkout as a userplugin.

> **Important:** Vencord loads userplugins only from a build made from its source code. The official one-click installer ships a prebuilt Vencord that cannot load them. So you build Vencord yourself and inject that build into Discord. This is how Vencord is designed. It is still Vencord, with no separate client, and you can switch back any time by running the official installer.

### Requirements

- [Git](https://git-scm.com/), [Node.js](https://nodejs.org/) (current LTS), and [pnpm](https://pnpm.io/installation)
- Discord desktop (stable, PTB or Canary), fully closed during inject

### 1. Get Vencord's source (skip if you already have a dev checkout)

```bash
git clone https://github.com/Vendicated/Vencord.git
cd Vencord
pnpm install --frozen-lockfile
```

### 2. Add the plugin to `userplugins`

Create `src/userplugins` if it doesn't exist and copy this whole folder into it, so you end up with:

```
Vencord/
  src/
    userplugins/
      FullGameData/
        index.tsx
        native.ts
        ...
```

macOS / Linux:

```bash
mkdir -p src/userplugins
cp -r /path/to/FullGameData src/userplugins/FullGameData
```

Windows (PowerShell):

```powershell
mkdir src\userplugins -Force
Copy-Item -Recurse C:\path\to\FullGameData src\userplugins\FullGameData
```

### 3. Build

```bash
pnpm build
```

(`pnpm build --dev` while developing, or `pnpm watch` to rebuild on change.)

### 4. Install the build into Discord

```bash
pnpm inject
```

Pick your Discord install when prompted. Then **fully quit and restart Discord** (right-click the tray icon → Quit). The plugin's native part only loads on a full restart.

### 5. Enable it

Discord **Settings → Vencord → Plugins**, search **Full Game Data**, toggle it on. Click the gear icon to open its settings:

- **Steam Web API key** (optional): enables Steam achievements
- **OpenXBL API key** (optional): enables Xbox achievements
- **Look up artwork on the public Steam Store**, **Show achievements**, **Show on own profile**
- **Show in popouts / DM sidebar** (restart required after changing)

Then open a profile popout of someone who is playing a game.

### Updating

Replace the files in `src/userplugins/FullGameData`, run `pnpm build`, and press Ctrl+R in Discord. Restart fully if `native.ts` changed.

### Uninstalling

Delete `src/userplugins/FullGameData`, run `pnpm build`, restart Discord. To go back to stock Vencord: `pnpm uninject`, then run the official installer.

---

## Where the section appears

- User profile **popout** (clicking a name or avatar)
- **DM profile sidebar**

The full-screen profile modal is **not** patched in 1.0.0. I found no stable patch anchor for it in current Vencord source and won't ship a guess.

---

## Troubleshooting

**The plugin isn't in the list.**
It must be in `src/userplugins/FullGameData/` (with `index.tsx` directly inside), and you must run `pnpm build` and `pnpm inject`, then restart Discord. Make sure you're running your own build, not the stock one: a dev build shows "(Dev)" next to the Vencord version.

**`pnpm build` fails with a TypeScript or esbuild error mentioning this plugin.**
Vencord's internal API changes often. Copy the first error line and check it against the file named. Make sure your Vencord checkout is current (`git pull`, then `pnpm install --frozen-lockfile`).

**Enabled, but nothing appears on profiles.**
- Open DevTools (Ctrl+Shift+I) and look for `Patch by Full Game Data had no effect`. If you see it, Discord changed the popout code and the patch needs updating.
- The person needs a "Playing" Rich Presence activity visible to you (you must share a server or be friends, and they must have "Display current activity" on). Streaming, listening and custom status are ignored on purpose.
- The section also disappears 10 minutes after they stop. It cannot show a game the plugin never saw them play.

**Artwork is a coloured tile with initials.**
No real artwork could be matched or loaded. Check that the Steam Store lookup setting is on, restart Discord fully so the image allowlist from `native.ts` is applied, and note that games not sold on Steam only get Rich Presence artwork.

**"Add a Steam Web API key…"**
Paste a key into the plugin settings. Get one at https://steamcommunity.com/dev/apikey.

**"This player's Steam game details are private."**
That person's Steam privacy settings hide it. This can't and shouldn't be bypassed.

**"Steam rejected the API key."**
Key was mistyped or revoked.

**No achievements, but Steam is linked.**
The Steam account must be shown on their *Discord* profile, the game name must match the Steam Store name exactly, and the game must actually have Steam achievements.

**Xbox shows nothing.**
Needs an OpenXBL key, an Xbox account shown on their Discord profile, and a game name matching their Xbox title name. Xbox support is experimental (see status table).

**Epic games show no completion.**
Expected. Epic offers no public API for this.

**Everything is blank on web / browser-extension builds.**
Steam/Xbox requests need the desktop (Electron) native helper. Web and extension builds have no `native.ts` support, so only Rich Presence data works there.

---

## Compatibility

- **Vencord desktop:** developed against Vencord's current source (HEAD of 30 Nov 2026, version 1.15.20). Not run in a live client yet.
- **Vesktop:** uses the same plugin system. Not tested.
- **Endcord:** **not compatible.** Endcord (https://github.com/sparklost/endcord) is a Python terminal client with its own extension API. It is not a Vencord fork, so this plugin cannot run there. An earlier version of this README wrongly treated it as one.

---

## Project layout

```
FullGameData/
  index.tsx        Plugin definition, patches, presence listener
  GameSection.tsx  The profile section (React component)
  styles.css       Steam-inspired styling that follows Discord's theme variables
  settings.ts      Plugin settings
  tracker.ts       Current/last game per user, 10-minute expiry
  enrich.ts        Combines Steam/Xbox/Epic data without guessing
  steam.ts         Steam Store + Steam Web API
  xbox.ts          OpenXBL (Xbox)
  epic.ts          Epic account detection + documented limits
  artwork.ts       Rich Presence image URLs + generated fallback art
  api.ts           Cached, de-duplicated JSON requests
  native.ts        Main-process fetch with host allowlist + image CSP rules
  constants.ts     Name, version, timeout
  types.ts         Shared types
  README.md
```

## License

GPL-3.0-or-later (it builds on Vencord's GPL-licensed plugin API). Copyright (c) 2026 Scoobs.
