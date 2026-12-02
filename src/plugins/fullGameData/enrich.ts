/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { EPIC_LIMITATION, findEpicAccount } from "./epic";
import { settings } from "./settings";
import { findSteamAppId, getSteamAchievements, getSteamAppInfo, getSteamNowPlaying, normalizeName } from "./steam";
import type { Completion, Enrichment, LinkedAccount, PlatformInfo, PlayedGame } from "./types";
import { getXboxCompletion, resolveXuid } from "./xbox";

const STEAM_ID_RE = /^\d{17}$/;

interface Attempt { (): Promise<{ completion?: Completion; note?: string; }>; }

function platformFromHint(hint: string | undefined): PlatformInfo {
    switch (hint) {
        case "xbox": return { label: "Xbox", source: "reported" };
        case "playstation": return { label: "PlayStation", source: "reported" };
        case "android": return { label: "Android", source: "reported" };
        case "ios": return { label: "iOS", source: "reported" };
        case "samsung": return { label: "Samsung", source: "reported" };
        default: return { label: "PC", source: "unknown" };
    }
}

/**
 * Gathers everything we can legitimately know about the game a user is playing.
 * Every field that cannot be established is simply left out. Nothing is guessed.
 */
export async function enrichGame(game: PlayedGame, accounts: LinkedAccount[]): Promise<Enrichment> {
    const s = settings.store;
    const steam = accounts.find(a => a.type === "steam" && STEAM_ID_RE.test(a.id));
    const xbox = accounts.find(a => a.type === "xbox");
    const epic = findEpicAccount(accounts);

    const out: Enrichment = {
        platform: platformFromHint(game.platformHint),
        artwork: [],
        linked: accounts
    };

    // ---- Steam: identify the app --------------------------------------------------------------
    let steamAppId: number | null = null;
    let steamConfirmed = false;

    if (s.useSteamStoreLookup) {
        steamAppId = await findSteamAppId(game.name);
    }

    if (steam && s.steamApiKey) {
        const nowPlaying = await getSteamNowPlaying(steam.id, s.steamApiKey);
        if (nowPlaying) {
            const sameName = !!nowPlaying.gameName && normalizeName(nowPlaying.gameName) === normalizeName(game.name);
            const sameId = steamAppId !== null && String(steamAppId) === nowPlaying.gameId;
            if (sameName || sameId) {
                steamAppId = Number(nowPlaying.gameId);
                steamConfirmed = true;
            }
        }
    }

    // ---- Platform label -----------------------------------------------------------------------
    if (steamConfirmed) {
        out.platform = { label: "Steam", source: "confirmed" };
    } else if (out.platform.source === "unknown" && steamAppId !== null && steam) {
        out.platform = { label: "Steam", source: "inferred" };
    }

    // ---- Official artwork + game info ---------------------------------------------------------
    if (steamAppId !== null && s.useSteamStoreLookup) {
        const info = await getSteamAppInfo(steamAppId);
        if (info) {
            if (info.headerImage) out.artwork.push(info.headerImage);
            if (info.capsuleImage) out.artwork.push(info.capsuleImage);
            if (info.developers?.length) out.developers = info.developers.slice(0, 2);
            if (info.genres?.length) out.genres = info.genres.slice(0, 3);
        }
    }

    // ---- Completion ---------------------------------------------------------------------------
    if (s.showAchievements) {
        const canSteam = !!steam && !!s.steamApiKey && steamAppId !== null;
        const canXbox = !!xbox && !!s.openXblApiKey;

        const tryXbox: Attempt = async () => {
            const xuid = await resolveXuid(xbox!, s.openXblApiKey);
            if (!xuid) return { note: "Couldn't identify this player's Xbox account." };

            const r = await getXboxCompletion(game.name, xuid, s.openXblApiKey);
            if (r.kind === "ok") {
                if (r.artwork) out.artwork.unshift(r.artwork);
                if (out.platform.source === "unknown") out.platform = { label: "Xbox", source: "inferred" };
                return { completion: r.completion };
            }
            if (r.kind === "notfound") return { note: "No Xbox achievement data found for this game." };
            return { note: r.message };
        };

        const trySteam: Attempt = async () => {
            const r = await getSteamAchievements(steam!.id, steamAppId!, s.steamApiKey);
            switch (r.kind) {
                case "ok":
                    return {
                        completion: {
                            provider: "Steam",
                            earned: r.earned,
                            total: r.total,
                            percent: Math.round((r.earned / r.total) * 100),
                            latest: r.latest
                        }
                    };
                case "private": return { note: "This player's Steam game details are private." };
                case "none": return { note: "This game has no Steam achievements." };
                default: return { note: r.message };
            }
        };

        const attempts: Attempt[] = [];
        if (game.platformHint === "xbox") {
            if (canXbox) attempts.push(tryXbox);
            if (canSteam) attempts.push(trySteam);
        } else {
            if (canSteam) attempts.push(trySteam);
            if (canXbox) attempts.push(tryXbox);
        }

        let note: string | undefined;

        if (attempts.length === 0) {
            if (!steam && !xbox) {
                note = epic
                    ? EPIC_LIMITATION
                    : "No Steam or Xbox account is linked on this profile, so there is no completion data.";
            } else if (steam && !s.steamApiKey && !canXbox) {
                note = "Add a Steam Web API key in the plugin settings to show achievements.";
            } else if (xbox && !s.openXblApiKey && !canSteam) {
                note = "Add an OpenXBL API key in the plugin settings to show Xbox achievements.";
            } else if (steam && steamAppId === null) {
                note = "This game couldn't be matched to a Steam app, so there is no completion data.";
            } else {
                note = "Completion data isn't available for this game.";
            }
        }

        for (const attempt of attempts) {
            const r = await attempt();
            if (r.completion && r.completion.total > 0) {
                out.completion = r.completion;
                note = undefined;
                break;
            }
            note ??= r.note;
        }

        if (!out.completion) out.completionNote = note;
    }

    return out;
}
