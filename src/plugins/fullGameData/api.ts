/*
 * Full Game Data, a Vencord userplugin
 * Copyright (c) 2026 Scoobs
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PluginNative } from "@utils/types";

import { PLUGIN_NAME } from "./constants";

type NativeApi = PluginNative<typeof import("./native")>;

export interface ApiResult<T> {
    /** True for HTTP 2xx. */
    ok: boolean;
    /** HTTP status, or -1 when the request never completed. */
    status: number;
    /** Parsed JSON body, when the body was JSON (error responses can be JSON too). */
    data?: T;
}

export interface RequestOptions {
    headers?: Record<string, string>;
    /** How long a successful response is reused. Default 5 minutes. */
    ttlMs?: number;
    /** How long a failed response is reused so we never hammer a failing API. Default 30 seconds. */
    failureTtlMs?: number;
}

const MAX_CACHE_ENTRIES = 300;
const cache = new Map<string, { expires: number; value: ApiResult<unknown>; }>();
const inflight = new Map<string, Promise<ApiResult<unknown>>>();

function getNative(): NativeApi | undefined {
    // Not available in the browser extension build or when the plugin's native.ts was not built.
    return (globalThis as any).VencordNative?.pluginHelpers?.[PLUGIN_NAME];
}

async function transport(url: string, headers: Record<string, string>): Promise<{ status: number; body: string; }> {
    const native = getNative();
    if (native) return native.request(url, headers);

    // Web fallback. This only works for hosts the page's CSP and the remote CORS policy allow.
    const res = await fetch(url, { headers });
    return { status: res.status, body: await res.text() };
}

/**
 * GET a JSON document with caching and request de-duplication.
 * Never throws and never logs the URL (it can contain an API key).
 */
export function getJson<T>(url: string, opts: RequestOptions = {}): Promise<ApiResult<T>> {
    const now = Date.now();
    const hit = cache.get(url);
    if (hit && hit.expires > now) return Promise.resolve(hit.value as ApiResult<T>);

    const pending = inflight.get(url);
    if (pending) return pending as Promise<ApiResult<T>>;

    const { headers = {}, ttlMs = 5 * 60_000, failureTtlMs = 30_000 } = opts;

    const promise = (async (): Promise<ApiResult<T>> => {
        let result: ApiResult<T>;
        try {
            const { status, body } = await transport(url, headers);
            let data: T | undefined;
            try {
                data = JSON.parse(body) as T;
            } catch {
                data = undefined;
            }
            result = { ok: status >= 200 && status < 300 && data !== undefined, status, data };
        } catch {
            result = { ok: false, status: -1 };
        }

        cache.delete(url);
        cache.set(url, { expires: Date.now() + (result.ok ? ttlMs : failureTtlMs), value: result });
        if (cache.size > MAX_CACHE_ENTRIES) {
            const oldest = cache.keys().next().value;
            if (oldest !== undefined) cache.delete(oldest);
        }

        return result;
    })().finally(() => inflight.delete(url));

    inflight.set(url, promise);
    return promise;
}

export function clearApiCache() {
    cache.clear();
    inflight.clear();
}
