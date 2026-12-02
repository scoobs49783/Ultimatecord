/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { Activity } from "@vencord/discord-types";
import { ActivityType } from "@vencord/discord-types/enums";

import { resolveActivityImage } from "./artwork";
import { MAX_TRACKED_USERS, TIMEOUT_MS } from "./constants";
import type { PlayedGame, TrackedGame } from "./types";

// userId -> last game. Only users we have actually seen playing are stored, and entries are
// dropped once they are older than the timeout, so this cannot grow without bound.
const tracked = new Map<string, TrackedGame>();
let lastPrune = 0;

export function pickPlayingActivity(activities: Activity[] | null | undefined): Activity | undefined {
    return activities?.find(a => a.type === ActivityType.PLAYING && !!a.name);
}

export function toPlayedGame(a: Activity): PlayedGame {
    const size = a.party?.size;
    return {
        key: `${a.application_id ?? ""}:${a.name}`,
        name: a.name,
        applicationId: a.application_id,
        platformHint: a.platform,
        details: a.details,
        state: a.state,
        startedAt: a.timestamps?.start,
        partySize: Array.isArray(size) && size.length === 2 ? [size[0], size[1]] : undefined,
        largeImage: resolveActivityImage(a.assets?.large_image, a.application_id),
        largeText: a.assets?.large_text
    };
}

/** The moment the user stopped playing (or, while playing, the last time we saw them). */
function stoppedAt(entry: TrackedGame) {
    return entry.endedAt ?? entry.lastSeen;
}

function isExpired(entry: TrackedGame, now: number) {
    return entry.endedAt !== undefined && now - entry.endedAt >= TIMEOUT_MS;
}

function prune(now: number) {
    if (now - lastPrune < 30_000) return;
    lastPrune = now;
    for (const [id, entry] of tracked) {
        if (isExpired(entry, now)) tracked.delete(id);
    }
}

/**
 * Record what a user is playing right now (or null when they play nothing).
 * Starting a different game replaces the old entry immediately.
 */
export function recordGame(userId: string, game: PlayedGame | null, now = Date.now()) {
    const existing = tracked.get(userId);

    if (game) {
        // delete + set keeps Map insertion order usable as a cheap LRU
        tracked.delete(userId);
        tracked.set(userId, { game, lastSeen: now });

        if (tracked.size > MAX_TRACKED_USERS) {
            const oldest = tracked.keys().next().value;
            if (oldest !== undefined) tracked.delete(oldest);
        }
    } else if (existing && existing.endedAt === undefined) {
        existing.endedAt = now;
    }

    prune(now);
}

/** Returns a snapshot of the user's last game, or undefined once the 10 minute window has passed. */
export function getTracked(userId: string, now = Date.now()): TrackedGame | undefined {
    const entry = tracked.get(userId);
    if (!entry) return undefined;

    if (isExpired(entry, now)) {
        tracked.delete(userId);
        return undefined;
    }

    return { ...entry };
}

/** Milliseconds until a stopped game is removed. Infinity while the user is still playing. */
export function msUntilExpiry(entry: TrackedGame, now = Date.now()) {
    if (entry.endedAt === undefined) return Infinity;
    return Math.max(0, stoppedAt(entry) + TIMEOUT_MS - now);
}

export function resetTracker() {
    tracked.clear();
    lastPrune = 0;
}
