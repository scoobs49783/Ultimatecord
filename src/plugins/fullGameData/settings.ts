/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

export const settings = definePluginSettings({
    steamApiKey: {
        type: OptionType.STRING,
        description: "Steam Web API key (steamcommunity.com/dev/apikey). Enables Steam achievements and Steam presence confirmation. Stored unencrypted in your Vencord settings.",
        default: "",
        placeholder: "32 character key"
    },
    openXblApiKey: {
        type: OptionType.STRING,
        description: "OpenXBL API key (xbl.io). Enables Xbox achievements and gamerscore. Stored unencrypted in your Vencord settings.",
        default: "",
        placeholder: "OpenXBL key"
    },
    useSteamStoreLookup: {
        type: OptionType.BOOLEAN,
        description: "Look up official artwork and game info on the public Steam Store API (sends the game's name to store.steampowered.com)",
        default: true
    },
    showAchievements: {
        type: OptionType.BOOLEAN,
        description: "Show achievement progress when a linked account and API key make it available",
        default: true
    },
    showOnOwnProfile: {
        type: OptionType.BOOLEAN,
        description: "Show the section on your own profile too",
        default: true
    },
    showInPopout: {
        type: OptionType.BOOLEAN,
        description: "Show in user profile popouts",
        default: true,
        restartNeeded: true
    },
    showInDmSidebar: {
        type: OptionType.BOOLEAN,
        description: "Show in the DM profile sidebar",
        default: true,
        restartNeeded: true
    }
});
