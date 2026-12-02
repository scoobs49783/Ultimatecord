/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Turns a Rich Presence `assets.large_image` value into a URL Discord's CSP already allows.
 * Only Discord's own CDNs are used here, so no extra network permission is needed.
 */
export function resolveActivityImage(key: string | undefined, applicationId: string | undefined): string | undefined {
    if (!key) return undefined;

    // "mp:external/<hash>/https/example.com/img.png" is Discord's media proxy form
    if (key.startsWith("mp:")) return `https://media.discordapp.net/${key.slice(3)}`;

    // other proxied schemes (spotify:, twitch:, youtube:) are not game artwork
    if (key.includes(":")) return undefined;

    if (applicationId && /^[\w-]+$/.test(key)) {
        return `https://cdn.discordapp.com/app-assets/${applicationId}/${key}.png`;
    }

    return undefined;
}

function hashString(s: string) {
    let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
    return Math.abs(h);
}

const escapeXml = (s: string) => s.replace(/[<>&"']/g, c => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", "\"": "&quot;", "'": "&apos;" }[c]!));

/** Generated image used when no real artwork can be loaded. It is a data URI, so it never touches the network. */
export function fallbackArtwork(name: string): string {
    const hue = hashString(name) % 360;
    const initials = escapeXml(
        name.split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join("").toUpperCase() || "?"
    );

    const svg =
        `<svg xmlns="http://www.w3.org/2000/svg" width="460" height="215" viewBox="0 0 460 215">` +
        `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
        `<stop offset="0" stop-color="hsl(${hue},45%,28%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360},50%,14%)"/>` +
        `</linearGradient></defs>` +
        `<rect width="460" height="215" fill="url(#g)"/>` +
        `<text x="230" y="125" font-family="Arial,sans-serif" font-size="84" font-weight="700" fill="rgba(255,255,255,0.22)" text-anchor="middle">${initials}</text>` +
        `</svg>`;

    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
