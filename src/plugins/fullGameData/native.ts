/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

// Runs in Electron's main process. Discord's renderer cannot call the Steam / Xbox APIs directly
// (CORS + Content-Security-Policy), so requests are made here instead. Only the hosts listed below
// can be contacted, only over https, and only a few request headers are forwarded.

import { CspPolicies } from "@main/csp";
import { IpcMainInvokeEvent } from "electron";

const ALLOWED_HOSTS = new Set([
    "api.steampowered.com",
    "store.steampowered.com",
    "xbl.io"
]);

const FORWARDED_HEADERS = new Set(["accept", "accept-language", "x-authorization"]);
const MAX_BODY_CHARS = 2_000_000;
const TIMEOUT_MS = 10_000;

// Hosts that serve game artwork / achievement icons. Images only, nothing else is opened up.
for (const host of [
    "*.steamstatic.com",
    "steamcdn-a.akamaihd.net",
    "*.steampowered.com",
    "images-eds-ssl.xboxlive.com",
    "store-images.s-microsoft.com"
]) {
    CspPolicies[host] = ["img-src"];
}

export async function request(_: IpcMainInvokeEvent, url: string, headers: Record<string, string> = {}) {
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return { status: -1, body: "Invalid URL" };
    }

    if (parsed.protocol !== "https:" || !ALLOWED_HOSTS.has(parsed.hostname)) {
        return { status: -1, body: `Host not allowed: ${parsed.hostname}` };
    }

    const safeHeaders: Record<string, string> = {};
    for (const [name, value] of Object.entries(headers)) {
        if (FORWARDED_HEADERS.has(name.toLowerCase()) && typeof value === "string") {
            safeHeaders[name] = value;
        }
    }

    try {
        const res = await fetch(parsed, {
            headers: safeHeaders,
            redirect: "error",
            signal: AbortSignal.timeout(TIMEOUT_MS)
        });

        const body = await res.text();
        if (body.length > MAX_BODY_CHARS) return { status: -1, body: "Response too large" };

        return { status: res.status, body };
    } catch (e) {
        return { status: -1, body: e instanceof Error ? e.name : "Request failed" };
    }
}
