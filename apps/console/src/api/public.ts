// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { httpClient } from '../lib/httpClient';
import { uploadPublicFile } from '../lib/files';
import type { Incident, IncidentCreateRequest } from '../types/incident';

export interface PublicAssetInfo {
  id?: string;
  asset_code: string;
  name: string;
  feature_type: string;
  feature_code: string;
  category: string;
  status: 'active' | 'inactive' | 'maintenance' | 'decommissioned';
  location: {
    address: string;
    /** Omitted when the asset has no usable location; never `null`. */
    coordinates?: {
      longitude: number;
      latitude: number;
    };
    geometry?: {
      type: string;
      coordinates: unknown;
    };
  };
  qr_code: string;
}

export interface AssetQRCodeResponse {
  asset_code: string;
  qr_code: string;
  url: string;
}

export interface MaintenanceSummaryResponse {
  asset_code: string;
  work_order_count: number;
  completed_count: number;
  last_completed_at: string | null;
  last_maintenance_type: string | null;
}

export interface PublicIncidentDraft {
  draft_id: string;
  upload_token: string;
  upload_token_expires_at: number;
  max_photos: number;
}

export type PublicAnonymousIncidentRequest = IncidentCreateRequest & {
  photos?: string[];
  file_ids?: string[];
  draft_id?: string;
  draft_token?: string;
};

const NGSI_LD_ENTITIES_PATH = '/public/ngsi-ld/v1/entities';
const NGSI_LD_HEADERS = { Accept: 'application/ld+json' };

function unwrapNgsiValue(raw: unknown): unknown {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const obj = raw as Record<string, unknown>;
    if ((obj.type === 'Property' || obj.type === 'GeoProperty') && 'value' in obj) {
      return obj.value;
    }
    if (obj.type === 'Relationship' && 'object' in obj) {
      return obj.object;
    }
  }
  return raw;
}

function asString(raw: unknown, fallback = ''): string {
  const val = unwrapNgsiValue(raw);
  return typeof val === 'string' ? val : fallback;
}

function stripUrnPrefix(urn: string, prefix: string): string {
  return urn.startsWith(prefix) ? urn.slice(prefix.length) : urn;
}

/** Map an ETSI NGSI-LD `CityAsset` entity (normalized or keyValues) into `PublicAssetInfo`. */
export function ngsiLdEntityToPublicAsset(entity: Record<string, unknown>): PublicAssetInfo {
  const urnId = typeof entity.id === 'string' ? entity.id : '';
  const codeFromUrn = stripUrnPrefix(urnId, 'urn:ngsi-ld:CityAsset:');
  const assetCode = asString(entity.assetCode, asString(entity.asset_code, codeFromUrn));
  const assetId = asString(entity.assetId, asString(entity.id, assetCode));
  const rawGeom = unwrapNgsiValue(entity.location) ?? unwrapNgsiValue(entity.geometry);
  const geomObj =
    rawGeom && typeof rawGeom === 'object' && !Array.isArray(rawGeom)
      ? (rawGeom as { type?: unknown; coordinates?: unknown })
      : null;

  let coordinates: { longitude: number; latitude: number } | undefined;
  if (
    geomObj &&
    geomObj.type === 'Point' &&
    Array.isArray(geomObj.coordinates) &&
    geomObj.coordinates.length >= 2 &&
    typeof geomObj.coordinates[0] === 'number' &&
    typeof geomObj.coordinates[1] === 'number'
  ) {
    coordinates = {
      longitude: geomObj.coordinates[0],
      latitude: geomObj.coordinates[1],
    };
  }

  const location: PublicAssetInfo['location'] = {
    address: asString(entity.address, ''),
    ...(coordinates ? { coordinates } : {}),
    ...(geomObj && typeof geomObj.type === 'string'
      ? { geometry: { type: geomObj.type, coordinates: geomObj.coordinates } }
      : {}),
  };

  const qrCode = asString(entity.qrCode, asString(entity.publicUrl, ''));
  const rawStatus = asString(entity.status, 'active');
  const status: PublicAssetInfo['status'] =
    rawStatus === 'inactive' || rawStatus === 'maintenance' || rawStatus === 'decommissioned'
      ? rawStatus
      : 'active';

  return {
    id: assetId,
    asset_code: assetCode,
    name: asString(entity.name, assetCode),
    feature_type: asString(entity.featureType, asString(entity.feature_type, 'infrastructure')),
    feature_code: asString(entity.featureCode, asString(entity.feature_code, '')),
    category: asString(entity.category, 'infrastructure'),
    status,
    location,
    qr_code: qrCode,
  };
}

/** Extract `maintenanceSummary` embedded on a `CityAsset` NGSI-LD entity. */
export function extractMaintenanceSummary(
  entity: Record<string, unknown>,
  fallbackCode: string
): MaintenanceSummaryResponse {
  const urnId = typeof entity.id === 'string' ? entity.id : '';
  const code = asString(
    entity.assetCode,
    stripUrnPrefix(urnId, 'urn:ngsi-ld:CityAsset:') || fallbackCode
  );
  const rawSummary = unwrapNgsiValue(entity.maintenanceSummary);
  const summary =
    rawSummary && typeof rawSummary === 'object' && !Array.isArray(rawSummary)
      ? (rawSummary as Record<string, unknown>)
      : {};

  return {
    asset_code: code,
    work_order_count: Number(summary.workOrderCount ?? summary.work_order_count ?? 0) || 0,
    completed_count: Number(summary.completedCount ?? summary.completed_count ?? 0) || 0,
    last_completed_at:
      typeof summary.lastCompletedAt === 'string'
        ? summary.lastCompletedAt
        : typeof summary.last_completed_at === 'string'
          ? summary.last_completed_at
          : null,
    last_maintenance_type:
      typeof summary.lastMaintenanceType === 'string'
        ? summary.lastMaintenanceType
        : typeof summary.last_maintenance_type === 'string'
          ? summary.last_maintenance_type
          : null,
  };
}

/** Map an ETSI NGSI-LD `CityIncident` entity (normalized or keyValues) into `Incident`. */
export function ngsiLdEntityToPublicIncident(entity: Record<string, unknown>): Incident {
  const urnId = typeof entity.id === 'string' ? entity.id : '';
  const code = asString(
    entity.incidentCode,
    stripUrnPrefix(urnId, 'urn:ngsi-ld:CityIncident:')
  );
  const refAsset = asString(entity.refAsset, '');
  const assetId = refAsset ? stripUrnPrefix(refAsset, 'urn:ngsi-ld:CityAsset:') : undefined;
  const rawGeom = unwrapNgsiValue(entity.location);
  const geomObj =
    rawGeom && typeof rawGeom === 'object' && !Array.isArray(rawGeom)
      ? (rawGeom as { type: string; coordinates: [number, number] })
      : undefined;

  return {
    id: code,
    incident_number: code,
    title: asString(entity.title, code),
    description: asString(entity.description, ''),
    category: asString(entity.category, 'other'),
    severity: asString(entity.severity, 'medium'),
    status: asString(entity.status, 'reported'),
    reported_at: asString(entity.reportedAt, ''),
    created_at: asString(entity.reportedAt, ''),
    updated_at: asString(entity.reportedAt, ''),
    ...(assetId ? { asset_id: assetId } : {}),
    location: {
      address: asString(entity.address, ''),
      ...(geomObj ? { geometry: geomObj } : {}),
    },
  } as Incident;
}

export const publicApi = {
  /**
   * List published public assets via ETSI NGSI-LD v1 (`CityAsset`).
   * GET /public/ngsi-ld/v1/entities?type=CityAsset&options=keyValues
   */
  listPublicAssets: async (params?: {
    limit?: number;
    offset?: number;
    include_inactive?: boolean;
  }): Promise<PublicAssetInfo[]> => {
    const response = await httpClient.get<Record<string, unknown>[]>(NGSI_LD_ENTITIES_PATH, {
      headers: NGSI_LD_HEADERS,
      params: {
        type: 'CityAsset',
        options: 'keyValues',
        ...(params?.limit !== undefined ? { limit: params.limit } : {}),
        ...(params?.offset !== undefined ? { offset: params.offset } : {}),
        ...(params?.include_inactive ? { include_inactive: true } : {}),
      },
    });
    return Array.isArray(response.data) ? response.data.map(ngsiLdEntityToPublicAsset) : [];
  },

  /**
   * Read every page of the NGSI-LD `CityAsset` open-data projection.
   */
  listAllPublicAssets: async (params?: { include_inactive?: boolean }): Promise<PublicAssetInfo[]> => {
    const pageSize = 500;
    const all: PublicAssetInfo[] = [];
    let offset = 0;
    for (;;) {
      const response = await httpClient.get<Record<string, unknown>[]>(NGSI_LD_ENTITIES_PATH, {
        headers: NGSI_LD_HEADERS,
        params: {
          type: 'CityAsset',
          options: 'keyValues',
          limit: pageSize,
          offset,
          ...(params?.include_inactive ? { include_inactive: true } : {}),
        },
      });
      const rawItems = Array.isArray(response.data) ? response.data : [];
      if (rawItems.length === 0) break;
      all.push(...rawItems.map(ngsiLdEntityToPublicAsset));
      const total = Number(
        response.headers['ngsild-results-count'] ?? response.headers['x-total-count']
      );
      offset += pageSize;
      if (Number.isFinite(total) && offset >= total) break;
      if (rawItems.length < pageSize) break;
    }
    return all;
  },

  /**
   * Number of published public assets read from `NGSILD-Results-Count`.
   * GET /public/ngsi-ld/v1/entities?type=CityAsset&options=keyValues&limit=1
   */
  countPublicAssets: async (params?: { include_inactive?: boolean }): Promise<number> => {
    const response = await httpClient.get<Record<string, unknown>[]>(NGSI_LD_ENTITIES_PATH, {
      headers: NGSI_LD_HEADERS,
      params: {
        type: 'CityAsset',
        options: 'keyValues',
        limit: 1,
        ...(params?.include_inactive ? { include_inactive: true } : {}),
      },
    });
    const total = Number(
      response.headers['ngsild-results-count'] ?? response.headers['x-total-count']
    );
    if (Number.isFinite(total)) return total;
    return Array.isArray(response.data) ? response.data.length : 0;
  },

  /**
   * Get public asset information by asset code via NGSI-LD `CityAsset` URN.
   * GET /public/ngsi-ld/v1/entities/urn:ngsi-ld:CityAsset:{code}?options=keyValues
   */
  getPublicAsset: async (code: string): Promise<PublicAssetInfo> => {
    const entityUrn = `urn:ngsi-ld:CityAsset:${encodeURIComponent(code.trim())}`;
    const response = await httpClient.get<Record<string, unknown>>(
      `${NGSI_LD_ENTITIES_PATH}/${entityUrn}`,
      {
        headers: NGSI_LD_HEADERS,
        params: { options: 'keyValues' },
      }
    );
    return ngsiLdEntityToPublicAsset(response.data ?? {});
  },

  /**
   * Validate a citizen report and issue a short-lived capability for private
   * pre-report photo uploads.
   */
  createAnonymousIncidentDraft: async (
    data: IncidentCreateRequest,
    turnstileToken?: string
  ): Promise<PublicIncidentDraft> => {
    const headers: Record<string, string> = {};
    if (turnstileToken) headers['CF-Turnstile-Response'] = turnstileToken;
    const response = await httpClient.post<PublicIncidentDraft>(
      '/public/incidents/drafts',
      data,
      { headers }
    );
    return response.data;
  },

  /**
   * Create an anonymous citizen incident report (write capability).
   */
  createAnonymousIncident: async (
    data: PublicAnonymousIncidentRequest,
    turnstileToken?: string,
    draft?: PublicIncidentDraft
  ): Promise<Incident> => {
    const headers: Record<string, string> = {};
    if (turnstileToken && !draft) headers['CF-Turnstile-Response'] = turnstileToken;
    const response = await httpClient.post<Incident>(
      '/public/incidents',
      {
        ...data,
        ...(draft ? { draft_id: draft.draft_id, draft_token: draft.upload_token } : {}),
      },
      { headers }
    );
    return response.data;
  },

  /**
   * Get a public incident by ID or incident number via NGSI-LD `CityIncident` URN.
   */
  getPublicIncident: async (incidentRef: string): Promise<Incident> => {
    const entityUrn = `urn:ngsi-ld:CityIncident:${encodeURIComponent(incidentRef.trim())}`;
    const response = await httpClient.get<Record<string, unknown>>(
      `${NGSI_LD_ENTITIES_PATH}/${entityUrn}`,
      {
        headers: NGSI_LD_HEADERS,
        params: { options: 'keyValues' },
      }
    );
    return ngsiLdEntityToPublicIncident(response.data ?? {});
  },

  /**
   * Lookup a public incident via NGSI-LD `CityIncident` URN.
   */
  lookupPublicIncident: async (reference: string): Promise<Incident> => {
    const entityUrn = `urn:ngsi-ld:CityIncident:${encodeURIComponent(reference.trim())}`;
    const response = await httpClient.get<Record<string, unknown>>(
      `${NGSI_LD_ENTITIES_PATH}/${entityUrn}`,
      {
        headers: NGSI_LD_HEADERS,
        params: { options: 'keyValues' },
      }
    );
    return ngsiLdEntityToPublicIncident(response.data ?? {});
  },

  /**
   * Read asset QR code from its NGSI-LD `CityAsset` entity (`qrCode` / `publicUrl`).
   */
  getAssetQRCode: async (code: string): Promise<AssetQRCodeResponse> => {
    const asset = await publicApi.getPublicAsset(code);
    return {
      asset_code: asset.asset_code,
      qr_code: asset.qr_code,
      url: asset.qr_code,
    };
  },

  /**
   * Read the public maintenance summary embedded on the NGSI-LD `CityAsset` entity.
   */
  getMaintenanceSummary: async (code: string): Promise<MaintenanceSummaryResponse> => {
    const entityUrn = `urn:ngsi-ld:CityAsset:${encodeURIComponent(code.trim())}`;
    const response = await httpClient.get<Record<string, unknown>>(
      `${NGSI_LD_ENTITIES_PATH}/${entityUrn}`,
      {
        headers: NGSI_LD_HEADERS,
        params: { options: 'keyValues' },
      }
    );
    return extractMaintenanceSummary(response.data ?? {}, code);
  },

  /**
   * Upload photos for a public incident report (write capability).
   */
  uploadPhotos: async (
    incidentId: string,
    files: File[],
    editToken?: string,
    turnstileToken?: string
  ): Promise<Incident> => {
    if (!files.length) throw new Error('At least one photo is required');
    if (!editToken) {
      throw new Error('The report edit token is required to append photos.');
    }
    const turnstile = turnstileToken ? { 'CF-Turnstile-Response': turnstileToken } : {};
    const uploaded = await Promise.all(
      files.map((file) =>
        uploadPublicFile(file, { reportId: incidentId, editToken, turnstileToken })
      )
    );
    const response = await httpClient.post<Incident>(
      `/public/incidents/${encodeURIComponent(incidentId)}/photos`,
      { file_ids: uploaded.map((file) => file.file_id) },
      { headers: { 'X-Report-Edit-Token': editToken, ...turnstile } }
    );
    return response.data;
  },
};
