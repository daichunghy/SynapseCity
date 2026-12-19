// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, expect, it } from "vitest";
import { canPreviewPublicAsset, publicAssetCoordinates } from "./public-asset-preview";

const legacy = { longitude: 108.2, latitude: 16.1 };

describe("public asset map previews", () => {
    it("shows a normal point and keeps longitude/latitude ordering", () => {
        const point = { type: "Point", coordinates: [108.1, 16.0] };
        const coordinates = publicAssetCoordinates(point, legacy);
        expect(coordinates).toEqual({ lng: 108.1, lat: 16.0 });
        expect(canPreviewPublicAsset(point, coordinates)).toBe(true);
    });

    it("shows a line without inventing a point for the location heading", () => {
        const path = [[108.1, 16.0], [108.2, 16.1], [108.3, 16.15]];
        const line = { type: "LineString", coordinates: path };
        expect(publicAssetCoordinates(line)).toBeNull();
        expect(canPreviewPublicAsset(line, null)).toBe(true);
        expect(line.coordinates).toBe(path);
    });

    it("keeps a supplied representative point without replacing line geometry", () => {
        const line = { type: "LineString", coordinates: [[108.1, 16.0], [108.2, 16.1]] };
        const coordinates = publicAssetCoordinates(line, legacy);
        expect(coordinates).toEqual({ lng: 108.2, lat: 16.1 });
        expect(canPreviewPublicAsset(line, coordinates)).toBe(true);
    });

    it.each([
        [],
        [[108.1, 16.0]],
        [[108.1, 16.0], [108.2]],
        [[108.1, 16.0], [108.2, Number.NaN]],
        [[108.1, 16.0], [108.2, 91]],
        [[108.1, 16.0], [181, 16.1]],
        [[108.1, 16.0], ["108.2", 16.1]],
        [108.1, 16.0],
    ].map((vertices) => [vertices]))("does not pass malformed %j line paths to Leaflet", (vertices) => {
        const line = { type: "LineString", coordinates: vertices };
        expect(canPreviewPublicAsset(line, publicAssetCoordinates(line, legacy))).toBe(false);
    });

    it("does not pass invalid Point geometry to Leaflet even with valid legacy display coordinates", () => {
        const point = { type: "Point", coordinates: [108.1, Number.POSITIVE_INFINITY] };
        const coordinates = publicAssetCoordinates(point, legacy);
        expect(coordinates).toEqual({ lng: 108.2, lat: 16.1 });
        expect(canPreviewPublicAsset(point, coordinates)).toBe(false);
    });

    it("does not expose a preview without geometry", () => {
        expect(canPreviewPublicAsset(undefined, publicAssetCoordinates(undefined, legacy))).toBe(false);
        expect(publicAssetCoordinates(undefined, { latitude: -91, longitude: 0 })).toBeNull();
    });
});
