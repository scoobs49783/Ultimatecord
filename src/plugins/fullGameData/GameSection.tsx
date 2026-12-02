/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import type { User } from "@vencord/discord-types";
import { PresenceStore, useEffect, useMemo, useReducer, useState, useStateFromStores, UserProfileStore, UserStore } from "@webpack/common";

import { fallbackArtwork } from "./artwork";
import { PLUGIN_AUTHOR, PLUGIN_NAME, PLUGIN_VERSION, TIMEOUT_MS } from "./constants";
import { enrichGame } from "./enrich";
import { settings } from "./settings";
import { getTracked, msUntilExpiry, pickPlayingActivity, recordGame, toPlayedGame } from "./tracker";
import type { Completion, Enrichment, LinkedAccount, PlatformSource, PlayedGame } from "./types";

const logger = new Logger("FullGameData", "#66c0f4");

const PLATFORM_TITLES: Record<PlatformSource, string> = {
    confirmed: "Confirmed by the platform's own API",
    reported: "Reported by Discord's activity data",
    inferred: "Inferred from this user's linked account, not confirmed",
    unknown: "Platform couldn't be confirmed"
};

const ACCOUNT_LABELS: Record<LinkedAccount["type"], string> = {
    steam: "Steam",
    xbox: "Xbox",
    epicgames: "Epic Games"
};

// ---- store signatures --------------------------------------------------------------------------
// useStateFromStores compares with Object.is, so selectors return strings (stable) instead of
// fresh arrays or objects, which would re-render on every store change.

function playingSignature(userId: string): string {
    const activity = pickPlayingActivity(PresenceStore.getActivities(userId));
    return activity ? JSON.stringify(toPlayedGame(activity)) : "";
}

function accountsSignature(userId: string): string {
    const connections = UserProfileStore.getUserProfile(userId)?.connectedAccounts ?? [];
    const accounts: LinkedAccount[] = [];

    for (const c of connections) {
        if (c.type === "steam" || c.type === "xbox" || c.type === "epicgames") {
            accounts.push({ type: c.type, id: String(c.id), name: String(c.name) });
        }
    }

    return accounts.length ? JSON.stringify(accounts) : "";
}

// ---- formatting --------------------------------------------------------------------------------

function formatDuration(ms: number): string {
    const totalMinutes = Math.max(0, Math.floor(ms / 60_000));
    if (totalMinutes < 1) return "less than a minute";
    const h = Math.floor(totalMinutes / 60);
    const m = totalMinutes % 60;
    if (h === 0) return `${m} min`;
    return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

// ---- pieces ------------------------------------------------------------------------------------

function Artwork({ sources, name }: { sources: string[]; name: string; }) {
    const [index, setIndex] = useState(0);
    const fallback = useMemo(() => fallbackArtwork(name), [name]);
    const src = index < sources.length ? sources[index] : fallback;

    return (
        <img
            className="vc-fgd-art"
            src={src}
            alt=""
            draggable={false}
            onError={() => setIndex(i => (i < sources.length ? i + 1 : i))}
        />
    );
}

function CompletionBlock({ completion }: { completion: Completion; }) {
    const { earned, total, percent, gamerscore, latest, provider } = completion;

    return (
        <div className="vc-fgd-completion">
            <div className="vc-fgd-label">{provider === "Steam" ? "STEAM ACHIEVEMENTS" : "XBOX ACHIEVEMENTS"}</div>

            <div className="vc-fgd-progress-row">
                <div
                    className="vc-fgd-progress"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={percent}
                    aria-label="Game completion"
                >
                    <div className="vc-fgd-progress-fill" style={{ width: `${Math.min(100, percent)}%` }} />
                </div>
                <span className="vc-fgd-percent">{percent}%</span>
            </div>

            <div className="vc-fgd-stats">
                <span><strong>{earned}</strong> of <strong>{total}</strong> achievements</span>
                {gamerscore && <span><strong>{gamerscore.earned}</strong> / {gamerscore.total} G</span>}
            </div>

            {latest && (
                <div className="vc-fgd-latest">
                    {latest.iconUrl && <img className="vc-fgd-latest-icon" src={latest.iconUrl} alt="" draggable={false} />}
                    <div className="vc-fgd-latest-text">
                        <div className="vc-fgd-latest-name">{latest.name}</div>
                        {latest.description && <div className="vc-fgd-muted">{latest.description}</div>}
                        {latest.unlockedAt && (
                            <div className="vc-fgd-muted">Latest unlock · {new Date(latest.unlockedAt).toLocaleDateString()}</div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

// ---- main component ----------------------------------------------------------------------------

export function GameSection({ user }: { user: User; }) {
    const userId = user.id;
    const cfg = settings.use(["showOnOwnProfile", "steamApiKey", "openXblApiKey", "useSteamStoreLookup", "showAchievements"]);

    const liveSignature = useStateFromStores([PresenceStore], () => playingSignature(userId));
    const accountSignature = useStateFromStores([UserProfileStore], () => accountsSignature(userId));

    const live = useMemo<PlayedGame | null>(() => (liveSignature ? JSON.parse(liveSignature) : null), [liveSignature]);
    const accounts = useMemo<LinkedAccount[]>(() => (accountSignature ? JSON.parse(accountSignature) : []), [accountSignature]);

    const [tick, bump] = useReducer((n: number) => n + 1, 0);
    const [now, setNow] = useState(() => Date.now());
    const [enrichment, setEnrichment] = useState<Enrichment | null>(null);

    // Record what we see and read back the remembered game. Idempotent, so safe if React runs it twice.
    const tracked = useMemo(() => {
        recordGame(userId, live);
        return getTracked(userId);
    }, [userId, live, tick]);

    const game = tracked?.game ?? null;
    const gameKey = game?.key ?? "";
    const isPlaying = !!live;

    // Remove the section exactly when the 10 minute window ends.
    useEffect(() => {
        if (!tracked || isPlaying) return;
        const remaining = msUntilExpiry(tracked);
        if (!Number.isFinite(remaining)) return;

        const id = setTimeout(bump, remaining + 50);
        return () => clearTimeout(id);
    }, [tracked, isPlaying]);

    // Keep "playing for" and "hides in" text fresh, only while something is visible.
    useEffect(() => {
        if (!gameKey) return;
        setNow(Date.now());
        const id = setInterval(() => setNow(Date.now()), 30_000);
        return () => clearInterval(id);
    }, [gameKey]);

    // Fetch extra data once per game/account change. Results are cached in api.ts, so reopening a
    // profile does not repeat requests.
    useEffect(() => {
        if (!game) {
            setEnrichment(null);
            return;
        }

        let cancelled = false;
        setEnrichment(null);

        enrichGame(game, accounts)
            .then(result => { if (!cancelled) setEnrichment(result); })
            .catch(e => {
                logger.error("Failed to load game data", e);
                if (cancelled) return;
                setEnrichment({
                    platform: { label: "PC", source: "unknown" },
                    artwork: [],
                    completionNote: "Extra game data couldn't be loaded.",
                    linked: accounts
                });
            });

        return () => { cancelled = true; };
        // `game` is derived from gameKey; the object itself changes identity on every render
    }, [gameKey, accountSignature, cfg.steamApiKey, cfg.openXblApiKey, cfg.useSteamStoreLookup, cfg.showAchievements]);

    const isSelf = userId === UserStore.getCurrentUser()?.id;
    if (!tracked || !game || (isSelf && !cfg.showOnOwnProfile)) return null;

    const platform = enrichment?.platform;
    const artwork = [...(enrichment?.artwork ?? []), ...(game.largeImage ? [game.largeImage] : [])];
    const startedAt = game.startedAt && game.startedAt <= now + 60_000 ? game.startedAt : undefined;

    const stoppedAt = tracked.endedAt ?? tracked.lastSeen;
    const hidesIn = Math.max(0, stoppedAt + TIMEOUT_MS - now);

    return (
        <section className="vc-fgd" aria-label={PLUGIN_NAME}>
            <div className="vc-fgd-header">
                <span className="vc-fgd-title">FULL GAME DATA</span>
                <span className={`vc-fgd-status ${isPlaying ? "vc-fgd-status-live" : "vc-fgd-status-recent"}`}>
                    <span className="vc-fgd-dot" />
                    {isPlaying ? "Playing now" : "Recently played"}
                </span>
            </div>

            <div className="vc-fgd-card">
                <div className="vc-fgd-art-wrap">
                    <Artwork key={artwork.join("|")} sources={artwork} name={game.name} />
                    <div className="vc-fgd-art-fade" />
                    <div className="vc-fgd-art-title">{game.name}</div>
                </div>

                <div className="vc-fgd-body">
                    <div className="vc-fgd-chips">
                        {platform
                            ? <span className="vc-fgd-chip vc-fgd-chip-platform" title={PLATFORM_TITLES[platform.source]}>{platform.label}</span>
                            : <span className="vc-fgd-chip vc-fgd-chip-muted">Loading…</span>}
                        {enrichment?.genres?.map(g => <span className="vc-fgd-chip" key={g}>{g}</span>)}
                    </div>

                    <div className="vc-fgd-activity">
                        {game.details && <div className="vc-fgd-details">{game.details}</div>}
                        {game.state && <div className="vc-fgd-muted">{game.state}{game.partySize ? ` (${game.partySize[0]} of ${game.partySize[1]})` : ""}</div>}
                        {!game.state && game.partySize && <div className="vc-fgd-muted">Party: {game.partySize[0]} of {game.partySize[1]}</div>}

                        {isPlaying
                            ? startedAt && <div className="vc-fgd-muted">Playing for {formatDuration(now - startedAt)}</div>
                            : (
                                <div className="vc-fgd-muted">
                                    Stopped {formatDuration(now - stoppedAt)} ago · hides in {formatDuration(hidesIn)}
                                </div>
                            )}

                        {enrichment?.developers && <div className="vc-fgd-muted">By {enrichment.developers.join(", ")}</div>}
                    </div>

                    {enrichment === null
                        ? <div className="vc-fgd-skeleton" aria-busy="true" />
                        : enrichment.completion
                            ? <CompletionBlock completion={enrichment.completion} />
                            : enrichment.completionNote && <div className="vc-fgd-note">{enrichment.completionNote}</div>}

                    {!!enrichment?.linked.length && (
                        <div className="vc-fgd-linked">
                            Linked: {enrichment.linked.map(a => ACCOUNT_LABELS[a.type]).filter((v, i, arr) => arr.indexOf(v) === i).join(" · ")}
                        </div>
                    )}
                </div>
            </div>

            <div className="vc-fgd-footer">{PLUGIN_NAME} v{PLUGIN_VERSION} · by {PLUGIN_AUTHOR}</div>
        </section>
    );
}
