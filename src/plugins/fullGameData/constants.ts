/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Must match the `name` in definePlugin() in index.tsx. Vencord keys native (IPC) helpers by this name.
export const PLUGIN_NAME = "Full Game Data";
export const PLUGIN_VERSION = "1.0.0";
export const PLUGIN_AUTHOR = "Scoobs";

// How long the last game stays visible after someone stops playing.
export const TIMEOUT_MS = 10 * 60 * 1000;

// Upper bound on remembered users so the in-memory tracker can never grow without limit.
export const MAX_TRACKED_USERS = 1000;
