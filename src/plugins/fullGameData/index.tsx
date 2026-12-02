/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import "./styles.css";

import ErrorBoundary from "@components/ErrorBoundary";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import type { Activity, User } from "@vencord/discord-types";

import { clearApiCache } from "./api";
import { PLUGIN_AUTHOR, PLUGIN_VERSION } from "./constants";
import { GameSection } from "./GameSection";
import { settings } from "./settings";
import { pickPlayingActivity, recordGame, resetTracker, toPlayedGame } from "./tracker";

const logger = new Logger("FullGameData", "#66c0f4");

interface PresenceUpdate {
    user?: { id?: string; };
    activities?: Activity[];
}

export default definePlugin({
    name: "Full Game Data",
    description: `Shows the game a user is playing (artwork, platform, activity and achievement progress) on their profile. v${PLUGIN_VERSION} by ${PLUGIN_AUTHOR}`,
    authors: [{ name: PLUGIN_AUTHOR, id: 0n }],
    tags: ["Activity", "Appearance", "Friends"],
    settings,

    patches: [
        {
            // User profile popout. Same anchor the official ReviewDB and ShowConnections plugins use.
            find: '"UserProfilePopout");',
            replacement: {
                match: /user:(\i),widgets:.{0,100}?\}\),/,
                replace: "$&$self.renderProfileSection({user:$1}),"
            },
            predicate: () => settings.store.showInPopout
        },
        {
            // DM profile sidebar. Same anchor as ReviewDB.
            find: ".SIDEBAR,disableToolbar:",
            replacement: {
                match: /user:(\i),widgets:.{0,100}?\}\),(?=.{0,100}user:\i,currentUser:\i)/,
                replace: "$&$self.renderProfileSection({user:$1,isSideBar:true}),"
            },
            predicate: () => settings.store.showInDmSidebar
        }
    ],

    flux: {
        // Keeps the 10 minute memory accurate for users whose profile isn't open at the moment they stop playing.
        PRESENCE_UPDATES({ updates }: { updates?: PresenceUpdate[]; }) {
            try {
                for (const update of updates ?? []) {
                    const id = update.user?.id;
                    if (!id) continue;

                    const activity = pickPlayingActivity(update.activities);
                    recordGame(id, activity ? toPlayedGame(activity) : null);
                }
            } catch (e) {
                logger.error("Failed to process presence update", e);
            }
        }
    },

    stop() {
        resetTracker();
        clearApiCache();
    },

    settingsAboutComponent: () => (
        <div className="vc-fgd-about">
            <p>
                Shows the game a user is currently playing on their profile, using Discord Rich Presence.
                Steam and Xbox achievements need your own API key and a linked account on the viewed user's profile.
                Epic Games has no public achievements API, so Epic games show Rich Presence details only.
            </p>
            <p>See the README for details and limitations.</p>
        </div>
    ),

    renderProfileSection: ErrorBoundary.wrap(
        ({ user }: { user: User; isSideBar?: boolean; }) => <GameSection user={user} />,
        { noop: true }
    )
});
