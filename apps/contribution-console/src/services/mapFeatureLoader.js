// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC

// This is an anonymous endpoint. Use its public contract without the admin
// client's session-refresh interceptor redirecting a visitor away on a 401.
export async function readPublicFeatureCollection(url, signal, request = fetch) {
    const response = await request(url, { signal });
    if (!response.ok) {
        throw Object.assign(new Error('Could not load features'), { status: response.status });
    }
    return response.json();
}

export function createMapFeatureLoader(load, onUpdate) {
    let activeRequest;
    const cancel = () => {
        activeRequest?.abort();
        activeRequest = undefined;
    };

    const refresh = async () => {
        cancel();
        const request = new AbortController();
        activeRequest = request;
        onUpdate({ phase: 'loading' });

        try {
            const collection = await load(request.signal);
            if (request.signal.aborted) return;
            if (collection?.type !== 'FeatureCollection' || !Array.isArray(collection.features)) {
                throw new Error('Invalid FeatureCollection');
            }
            onUpdate({ phase: 'ready', features: collection.features });
        } catch (error) {
            if (request.signal.aborted) return;
            const status = error?.status ?? error?.response?.status;
            onUpdate({ phase: 'error', denied: status === 401 || status === 403 });
        } finally {
            if (activeRequest === request) activeRequest = undefined;
        }
    };

    return { refresh, cancel };
}
