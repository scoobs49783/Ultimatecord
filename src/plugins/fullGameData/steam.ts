/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { getJson } from "./api";
import type { LatestUnlock } from "./types";

const DAY = 24 * 60 * 60_000;

export const normalizeName = (s: string) =>
    s.toLowerCase().replace(/[™®©]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

// ---------------------------------------------------------------------------------------------
// Public Steam Store endpoints (no key needed)
// ---------------------------------------------------------------------------------------------

interface StoreSearchResponse {
    items?: Array<{ id: number; name: string; type?: string; }>;
}

/**
 * Finds a Steam app id for a game name. Only an exact (normalised) name match is accepted, because
 * a wrong guess would attach the wrong artwork or achievements to someone's profile.
 */
export async function findSteamAppId(name: string): Promise<number | null> {
    const url = `https://store.steampowered.com/api/storesearch/?term=${encodeURIComponent(name)}&l=english&cc=us`;
    const res = await getJson<StoreSearchResponse>(url, { ttlMs: DAY });
    const items = res.data?.items;
    if (!res.ok || !items?.length) return null;

    const wanted = normalizeName(name);
    const match = items.find(i => (i.type === undefined || i.type === "app") && normalizeName(i.name) === wanted);
    return match?.id ?? null;
}

export interface SteamAppInfo {
    headerImage?: string;
    capsuleImage?: string;
    developers?: string[];
    genres?: string[];
}

interface AppDetailsResponse {
    [appId: string]: {
        success: boolean;
        data?: {
            header_image?: string;
            capsule_image?: string;
            developers?: string[];
            genres?: Array<{ description: string; }>;
        };
    };
}

export async function getSteamAppInfo(appId: number): Promise<SteamAppInfo | null> {
    const url = `https://store.steampowered.com/api/appdetails?appids=${appId}&l=english`;
    const res = await getJson<AppDetailsResponse>(url, { ttlMs: DAY });
    const entry = res.data?.[String(appId)];
    if (!res.ok || !entry?.success || !entry.data) return null;

    return {
        headerImage: entry.data.header_image,
        capsuleImage: entry.data.capsule_image,
        developers: entry.data.developers,
        genres: entry.data.genres?.map(g => g.description)
    };
}

// ---------------------------------------------------------------------------------------------
// Steam Web API (needs the viewer's own API key; the target's "Game details" must be public)
// ---------------------------------------------------------------------------------------------

interface PlayerSummariesResponse {
    response?: {
        players?: Array<{ steamid: string; gameid?: string; gameextrainfo?: string; }>;
    };
}

export interface SteamNowPlaying {
    gameId: string;
    gameName?: string;
}

/** The game Steam says this user is playing right now, if their profile shares it. */
export async function getSteamNowPlaying(steamId: string, apiKey: string): Promise<SteamNowPlaying | null> {
    const url = `https://api.steampowered.com/ISteamUser/GetPlayerSummaries/v2/?key=${encodeURIComponent(apiKey)}&steamids=${encodeURIComponent(steamId)}`;
    const res = await getJson<PlayerSummariesResponse>(url, { ttlMs: 60_000 });
    const player = res.data?.response?.players?.[0];
    if (!res.ok || !player?.gameid) return null;
    return { gameId: player.gameid, gameName: player.gameextrainfo };
}

interface PlayerAchievementsResponse {
    playerstats?: {
        success?: boolean;
        error?: string;
        achievements?: Array<{
            apiname: string;
            achieved: number;
            unlocktime?: number;
            name?: string;
            description?: string;
        }>;
    };
}

interface SchemaResponse {
    game?: {
        availableGameStats?: {
            achievements?: Array<{ name: string; displayName?: string; icon?: string; }>;
        };
    };
}

export type SteamAchievementResult =
    | { kind: "ok"; earned: number; total: number; latest?: LatestUnlock; }
    | { kind: "private"; }
    | { kind: "none"; }
    | { kind: "error"; message: string; };

export async function getSteamAchievements(steamId: string, appId: number, apiKey: string): Promise<SteamAchievementResult> {
    const key = encodeURIComponent(apiKey);
    const url = `https://api.steampowered.com/ISteamUserStats/GetPlayerAchievements/v1/?key=${key}&steamid=${encodeURIComponent(steamId)}&appid=${appId}&l=english`;
    const res = await getJson<PlayerAchievementsResponse>(url);
    const stats = res.data?.playerstats;

    if (res.status === -1) return { kind: "error", message: "Couldn't reach Steam." };

    if (!stats) {
        if (res.status === 401 || res.status === 403) return { kind: "error", message: "Steam rejected the API key." };
        return { kind: "error", message: `Steam returned HTTP ${res.status}.` };
    }

    if (stats.success === false || !stats.achievements) {
        const err = (stats.error ?? "").toLowerCase();
        if (err.includes("not public") || err.includes("private")) return { kind: "private" };
        if (err.includes("no stats") || err.includes("not have stats")) return { kind: "none" };
        return { kind: "error", message: stats.error || "Steam returned no achievement data." };
    }

    const list = stats.achievements;
    if (list.length === 0) return { kind: "none" };

    const unlocked = list.filter(a => a.achieved === 1);
    const newest = unlocked.reduce<typeof unlocked[number] | undefined>(
        (best, a) => (!best || (a.unlocktime ?? 0) > (best.unlocktime ?? 0) ? a : best),
        undefined
    );

    let latest: LatestUnlock | undefined;
    if (newest) {
        latest = {
            name: newest.name || newest.apiname,
            description: newest.description || undefined,
            unlockedAt: newest.unlocktime ? newest.unlocktime * 1000 : undefined
        };

        const iconUrl = await getAchievementIcon(appId, newest.apiname, apiKey);
        if (iconUrl) latest.iconUrl = iconUrl;
    }

    return { kind: "ok", earned: unlocked.length, total: list.length, latest };
}

async function getAchievementIcon(appId: number, apiName: string, apiKey: string): Promise<string | undefined> {
    const url = `https://api.steampowered.com/ISteamUserStats/GetSchemaForGame/v2/?key=${encodeURIComponent(apiKey)}&appid=${appId}&l=english`;
    const res = await getJson<SchemaResponse>(url, { ttlMs: DAY });
    if (!res.ok) return undefined;
    return res.data?.game?.availableGameStats?.achievements?.find(a => a.name === apiName)?.icon;
}
