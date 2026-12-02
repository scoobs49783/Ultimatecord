/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Xbox data comes from OpenXBL (https://xbl.io), a third party service that signs the user in with
// their own Microsoft account and exposes Xbox Live data through a personal API key. Microsoft's own
// Xbox services APIs need per-user XSTS tokens that expire every few hours, which is not practical
// for a client-side plugin.
//
// NOTE: written against OpenXBL's documented v2 routes. The response parsing below is deliberately
// defensive (every field is optional), but it has not been exercised against a live OpenXBL account
// in this build. See the README.

import { getJson } from "./api";
import { normalizeName } from "./steam";
import type { Completion, LinkedAccount } from "./types";

const BASE = "https://xbl.io/api/v2";

const num = (v: unknown): number | undefined => {
    const n = typeof v === "string" && v.trim() !== "" ? Number(v) : v;
    return typeof n === "number" && Number.isFinite(n) ? n : undefined;
};

function xbl<T>(path: string, apiKey: string, ttlMs?: number) {
    return getJson<T>(`${BASE}${path}`, {
        headers: { "X-Authorization": apiKey, "Accept": "application/json" },
        ttlMs
    });
}

/** XUIDs are plain digits. If Discord gave us a gamertag-like id instead, look it up and require an exact gamertag match. */
export async function resolveXuid(account: LinkedAccount, apiKey: string): Promise<string | null> {
    if (/^\d{10,20}$/.test(account.id)) return account.id;

    const res = await xbl<{ people?: Array<{ xuid?: string; gamertag?: string; }>; }>(
        `/search/${encodeURIComponent(account.name)}`, apiKey, 24 * 60 * 60_000
    );
    if (!res.ok) return null;

    const wanted = account.name.toLowerCase();
    const match = res.data?.people?.find(p => p.gamertag?.toLowerCase() === wanted && p.xuid);
    return match?.xuid ?? null;
}

interface XboxTitle {
    name?: string;
    displayImage?: string;
    achievement?: {
        currentAchievements?: unknown;
        totalAchievements?: unknown;
        currentGamerscore?: unknown;
        totalGamerscore?: unknown;
    };
}

export type XboxResult =
    | { kind: "ok"; completion: Completion; artwork?: string; }
    | { kind: "notfound"; }
    | { kind: "error"; message: string; };

export async function getXboxCompletion(gameName: string, xuid: string, apiKey: string): Promise<XboxResult> {
    const res = await xbl<{ titles?: XboxTitle[]; }>(`/achievements/player/${encodeURIComponent(xuid)}`, apiKey);

    if (res.status === -1) return { kind: "error", message: "Couldn't reach OpenXBL." };
    if (res.status === 401 || res.status === 403) return { kind: "error", message: "OpenXBL rejected the API key or this player's data is private." };
    if (!res.ok || !Array.isArray(res.data?.titles)) return { kind: "error", message: `OpenXBL returned HTTP ${res.status}.` };

    const wanted = normalizeName(gameName);
    const title = res.data.titles.find(t => t.name && normalizeName(t.name) === wanted);
    if (!title) return { kind: "notfound" };

    const a = title.achievement;
    const earned = num(a?.currentAchievements);
    const total = num(a?.totalAchievements);
    if (earned === undefined || total === undefined || total <= 0) return { kind: "notfound" };

    const gsEarned = num(a?.currentGamerscore);
    const gsTotal = num(a?.totalGamerscore);

    return {
        kind: "ok",
        artwork: title.displayImage,
        completion: {
            provider: "Xbox",
            earned,
            total,
            percent: Math.round((earned / total) * 100),
            gamerscore: gsEarned !== undefined && gsTotal !== undefined ? { earned: gsEarned, total: gsTotal } : undefined
        }
    };
}
