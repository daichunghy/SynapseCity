// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import assert from 'node:assert/strict';
import test from 'node:test';
import { createMapFeatureLoader, readPublicFeatureCollection } from '../src/services/mapFeatureLoader.js';

const feature = { type: 'Feature', id: 'sample-lamp', geometry: { type: 'Point', coordinates: [106.7, 10.7] }, properties: {} };
const collection = (...features) => ({ type: 'FeatureCollection', features });
const url = '/api/features';

test('public map GET uses the supplied abort signal and does not attach authorization headers', async () => {
    const signal = new AbortController().signal;
    const data = collection(feature);
    assert.deepEqual(await readPublicFeatureCollection(url, signal, async (path, options) => {
        assert.equal(path, url);
        assert.deepEqual(options, { signal });
        return Response.json(data);
    }), data);
});

for (const [name, response, denied] of [
    ['unauthorized', () => new Response(null, { status: 401 }), true],
    ['forbidden', () => new Response(null, { status: 403 }), true],
    ['failed server', () => new Response(null, { status: 500 }), false],
    ['offline', () => { throw new TypeError('Network failure'); }, false],
    ['malformed payload', () => Response.json({ features: [] }), false],
    ['malformed JSON', () => new Response('{'), false],
]) {
    test(`initial ${name} becomes an error, never an empty FeatureCollection`, async () => {
        const events = [];
        const feed = createMapFeatureLoader(
            (signal) => readPublicFeatureCollection(url, signal, response),
            (event) => events.push(event),
        );
        await feed.refresh();
        assert.deepEqual(events, [{ phase: 'loading' }, { phase: 'error', denied }]);
    });
}

test('real empty results are ready; retry after a failure can load features without remounting', async () => {
    const responses = [collection(), new Error('offline'), collection(feature)];
    const events = [];
    const feed = createMapFeatureLoader(async () => {
        const response = responses.shift();
        if (response instanceof Error) throw response;
        return response;
    }, (event) => events.push(event));
    await feed.refresh();
    await feed.refresh();
    await feed.refresh();
    assert.deepEqual(events, [
        { phase: 'loading' }, { phase: 'ready', features: [] },
        { phase: 'loading' }, { phase: 'error', denied: false },
        { phase: 'loading' }, { phase: 'ready', features: [feature] },
    ]);
});

test('a refresh failure never emits replacement feature data', async () => {
    const events = [];
    let online = true;
    const feed = createMapFeatureLoader(async () => {
        if (online) return collection(feature);
        throw new Error('offline');
    }, (event) => events.push(event));
    await feed.refresh();
    online = false;
    await feed.refresh();
    assert.deepEqual(events.filter((event) => 'features' in event), [
        { phase: 'ready', features: [feature] },
    ]);
    assert.deepEqual(events.at(-1), { phase: 'error', denied: false });
});

test('a superseded response cannot overwrite features from a newer load', async () => {
    const events = [];
    const pending = [];
    const feed = createMapFeatureLoader((signal) => new Promise((resolve) => {
        pending.push({ resolve, signal });
    }), (event) => events.push(event));
    const older = feed.refresh();
    const newer = feed.refresh();
    assert.equal(pending[0].signal.aborted, true);
    pending[1].resolve(collection(feature));
    await newer;
    pending[0].resolve(collection());
    await older;
    assert.deepEqual(events, [
        { phase: 'loading' }, { phase: 'loading' }, { phase: 'ready', features: [feature] },
    ]);
});

test('unmount cancellation does not show an error from an aborted request', async () => {
    const events = [];
    const feed = createMapFeatureLoader((signal) => new Promise((_resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
    }), (event) => events.push(event));
    const done = feed.refresh();
    feed.cancel();
    await done;
    assert.deepEqual(events, [{ phase: 'loading' }]);
});
