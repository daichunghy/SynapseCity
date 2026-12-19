// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC

type Geometry = { type: string; coordinates: unknown };
type Coordinates = { lng: number; lat: number };
type LegacyCoordinates = { longitude?: number; latitude?: number };

function isPosition(value: unknown): value is [number, number, ...number[]] {
    if (!Array.isArray(value) || value.length < 2) return false;
    const [lng, lat] = value;
    return typeof lng === "number" && Number.isFinite(lng) && Math.abs(lng) <= 180
        && typeof lat === "number" && Number.isFinite(lat) && Math.abs(lat) <= 90;
}

export function publicAssetCoordinates(geometry?: Geometry, legacy?: LegacyCoordinates): Coordinates | null {
    const values = geometry?.type === "Point" && isPosition(geometry.coordinates)
        ? geometry.coordinates
        : [legacy?.longitude, legacy?.latitude];
    return isPosition(values) ? { lng: values[0], lat: values[1] } : null;
}

export function canPreviewPublicAsset(geometry: Geometry | undefined, coordinates: Coordinates | null): boolean {
    if (geometry?.type === "LineString") {
        const vertices = geometry.coordinates;
        return Array.isArray(vertices) && vertices.length >= 2 && vertices.every(isPosition);
    }
    if (geometry?.type === "Point") return isPosition(geometry.coordinates);
    // Preserve the previous preview condition for other supported geometries.
    return Boolean(geometry && coordinates);
}
