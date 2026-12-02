/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Epic Games integration, and why it is limited.
//
// Epic offers no public API that returns another person's achievements, playtime or current game.
// Epic Online Services is a developer SDK that only works from inside a game you publish, and the
// Epic launcher does not publish a user's activity anywhere we may legitimately read. So this plugin
// does NOT pretend to have Epic completion data. What it can do honestly:
//   * show that the user has an Epic Games account linked on their Discord profile
//   * show whatever the game itself publishes through Discord Rich Presence
// Artwork for Epic games comes from Rich Presence or the public Steam Store when the same title is
// sold there; otherwise the generated fallback image is used.

import type { LinkedAccount } from "./types";

export const EPIC_LIMITATION =
    "Epic Games doesn't provide a public API for achievements or play history, so only Rich Presence details are shown for Epic games.";

export function findEpicAccount(accounts: LinkedAccount[]): LinkedAccount | undefined {
    return accounts.find(a => a.type === "epicgames");
}
