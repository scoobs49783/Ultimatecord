/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/** A game taken from a Discord "Playing" activity (Rich Presence). Plain JSON so it can be used as a stable signature. */
export interface PlayedGame {
    key: string;
    name: string;
    applicationId?: string;
    /** Platform reported by Discord's activity object (desktop, xbox, playstation, ...). */
    platformHint?: string;
    details?: string;
    state?: string;
    /** Epoch milliseconds. */
    startedAt?: number;
    partySize?: [number, number];
    /** Resolved image URL from the Rich Presence assets, if any. */
    largeImage?: string;
    largeText?: string;
}

export interface TrackedGame {
    game: PlayedGame;
    /** Last time we saw the user playing this game (epoch ms). */
    lastSeen: number;
    /** When we saw them stop (epoch ms). Undefined while they are still playing. */
    endedAt?: number;
}

export type LinkedAccountType = "steam" | "xbox" | "epicgames";

/** A connected account the viewed user chose to show on their Discord profile. */
export interface LinkedAccount {
    type: LinkedAccountType;
    id: string;
    name: string;
}

/**
 * confirmed: a platform API confirmed the user is playing this game there
 * reported:  Discord's own activity data named the platform
 * inferred:  the game exists on the platform's store and the user has that account linked
 * unknown:   nothing proves the platform
 */
export type PlatformSource = "confirmed" | "reported" | "inferred" | "unknown";

export interface PlatformInfo {
    label: string;
    source: PlatformSource;
}

export interface LatestUnlock {
    name: string;
    description?: string;
    iconUrl?: string;
    /** Epoch milliseconds. */
    unlockedAt?: number;
}

export interface Completion {
    provider: "Steam" | "Xbox";
    earned: number;
    total: number;
    /** Whole-number percentage, derived from earned / total. */
    percent: number;
    /** Xbox gamerscore, the closest Xbox equivalent to trophies. */
    gamerscore?: { earned: number; total: number; };
    latest?: LatestUnlock;
}

export interface Enrichment {
    platform: PlatformInfo;
    /** Artwork candidates, best first. The UI falls through the list and finally to a generated fallback. */
    artwork: string[];
    completion?: Completion;
    /** Human readable reason when no completion data is shown. */
    completionNote?: string;
    developers?: string[];
    genres?: string[];
    linked: LinkedAccount[];
}
