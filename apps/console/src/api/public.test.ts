// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, expect, it } from "vitest";
import {
  extractMaintenanceSummary,
  ngsiLdEntityToPublicAsset,
  ngsiLdEntityToPublicIncident,
} from "./public";

describe("NGSI-LD public mappers", () => {
  it("maps keyValues CityAsset entities to PublicAssetInfo", () => {
    const asset = ngsiLdEntityToPublicAsset({
      id: "urn:ngsi-ld:CityAsset:TRA-A65B10",
      type: "CityAsset",
      assetId: "69b2e07694259b8b40a65b10",
      assetCode: "TRA-A65B10",
      name: "Trạm biến áp Mân Thái",
      featureType: "power_station",
      featureCode: "tram_dien",
      category: "utility",
      status: "active",
      qrCode: "https://synapsecity.sbs/asset/TRA-A65B10",
      address: "289 Lý Thường Kiệt, Mân Thái, Sơn Trà",
      location: { type: "Point", coordinates: [108.2551, 15.9733] },
    });

    expect(asset.id).toBe("69b2e07694259b8b40a65b10");
    expect(asset.asset_code).toBe("TRA-A65B10");
    expect(asset.feature_type).toBe("power_station");
    expect(asset.feature_code).toBe("tram_dien");
    expect(asset.qr_code).toBe("https://synapsecity.sbs/asset/TRA-A65B10");
    expect(asset.location.address).toBe("289 Lý Thường Kiệt, Mân Thái, Sơn Trà");
    expect(asset.location.coordinates).toEqual({ longitude: 108.2551, latitude: 15.9733 });
  });

  it("maps normalized NGSI-LD Property/GeoProperty shapes and maintenanceSummary", () => {
    const entity = {
      id: "urn:ngsi-ld:CityAsset:DN-01",
      type: "CityAsset",
      assetCode: { type: "Property", value: "DN-01" },
      name: { type: "Property", value: "Cống thoát nước 01" },
      featureType: { type: "Property", value: "drain" },
      status: { type: "Property", value: "maintenance" },
      maintenanceSummary: {
        type: "Property",
        value: {
          workOrderCount: 4,
          completedCount: 3,
          lastCompletedAt: "2026-12-01T00:00:00Z",
          lastMaintenanceType: "preventive",
        },
      },
    };

    const asset = ngsiLdEntityToPublicAsset(entity);
    expect(asset.asset_code).toBe("DN-01");
    expect(asset.status).toBe("maintenance");
    expect(asset.location.coordinates).toBeUndefined();

    const summary = extractMaintenanceSummary(entity, "DN-01");
    expect(summary).toEqual({
      asset_code: "DN-01",
      work_order_count: 4,
      completed_count: 3,
      last_completed_at: "2026-12-01T00:00:00Z",
      last_maintenance_type: "preventive",
    });
  });

  it("maps CityIncident NGSI-LD entities to Incident", () => {
    const inc = ngsiLdEntityToPublicIncident({
      id: "urn:ngsi-ld:CityIncident:INC-2026-81C580",
      type: "CityIncident",
      incidentCode: "INC-2026-81C580",
      title: "Hỏng đèn đường",
      description: "Mất điện khu vực ngã tư",
      category: "malfunction",
      severity: "high",
      status: "reported",
      reportedAt: "2026-12-05T10:00:00Z",
      refAsset: "urn:ngsi-ld:CityAsset:TRA-A65B10",
    });

    expect(inc.id).toBe("INC-2026-81C580");
    expect(inc.incident_number).toBe("INC-2026-81C580");
    expect(inc.asset_id).toBe("TRA-A65B10");
  });
});
