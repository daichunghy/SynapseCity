// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { describe, expect, it } from "vitest";
import {
  ALL_PUBLIC_ENDPOINTS,
  buildEndpointRequest,
  buildLocalFallbackSuggestion,
  ENDPOINT_BY_KEY,
  executePublicApiTest,
  extractAgentCallSpec,
  getDefaultInputState,
  isAllowedPublicTestPath,
  validateApiResponse,
} from "./publicApiCatalog";

describe("publicApiCatalog", () => {
  it("builds valid default requests for every documented public endpoint", () => {
    for (const ep of ALL_PUBLIC_ENDPOINTS) {
      const defaults = getDefaultInputState(ep);
      const req = buildEndpointRequest(ep, defaults, "/v1/public");

      expect(req.missingPathParams).toEqual([]);
      expect(req.runtimeUrl.startsWith("/v1/public/")).toBe(true);
      expect(req.runtimeUrl).not.toContain("??");
      expect(req.runtimeUrl).not.toMatch(/\{[a-zA-Z0-9_]+\}/);
      expect(req.curl).toContain("curl");
      expect(isAllowedPublicTestPath(req.runtimeUrl)).toBe(true);
    }
  });

  it("updates URL, headers, and curl when inputs are customized", () => {
    const ep = ENDPOINT_BY_KEY.iotSosaObservations;
    const req = buildEndpointRequest(
      ep,
      {
        params: { sensor_id: "cong-nc-002-wl", hours: "48", limit: "20", options: "keyValues" },
        accept: "application/json",
        body: "",
      },
      "/v1/public"
    );

    expect(req.runtimeUrl).toBe(
      "/v1/public/ngsi-ld/v1/entities?type=sosa:Observation&sensor_id=cong-nc-002-wl&hours=48&limit=20&options=keyValues"
    );
    expect(req.headers.Accept).toBe("application/json");
    expect(req.curl).toContain('-H "Accept: application/json"');
    expect(req.curl).toContain("sensor_id=cong-nc-002-wl");
  });

  it("rejects missing required path parameters without calling fetch", async () => {
    let called = false;
    const fakeFetch = (async () => {
      called = true;
      return new Response("[]");
    }) as typeof fetch;

    const ep = ENDPOINT_BY_KEY.asset;
    const res = await executePublicApiTest(
      ep,
      { params: { code: "   " }, accept: "", body: "" },
      fakeFetch,
      "/v1/public"
    );

    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(0);
    expect(res.error).toContain("code");
  });

  it("rejects invalid JSON bodies on POST /incidents before network call", async () => {
    let called = false;
    const fakeFetch = (async () => {
      called = true;
      return new Response("{}");
    }) as typeof fetch;

    const ep = ENDPOINT_BY_KEY.report;
    const res = await executePublicApiTest(
      ep,
      { params: {}, accept: "", body: "{ invalid json" },
      fakeFetch,
      "/v1/public"
    );

    expect(called).toBe(false);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(0);
    expect(res.checks[0]?.passed).toBe(false);
  });

  it("restricts tester paths strictly to public routes", () => {
    expect(isAllowedPublicTestPath("/v1/public/assets")).toBe(true);
    expect(isAllowedPublicTestPath("/v1/public/ngsi-ld/v1/entities?type=sosa:Sensor")).toBe(true);
    expect(isAllowedPublicTestPath("/v1/ai/chat")).toBe(true);

    expect(isAllowedPublicTestPath("/v1/assets")).toBe(false);
    expect(isAllowedPublicTestPath("/v1/iot/sensors")).toBe(false);
    expect(isAllowedPublicTestPath("/v1/public/../assets")).toBe(false);
    expect(isAllowedPublicTestPath("https://evil.example/v1/public/assets")).toBe(false);
    expect(isAllowedPublicTestPath("//evil.example/v1/public/assets")).toBe(false);
  });

  it("validates PDDL-1.0, JSON-LD @context hygiene, and W3C SOSA payload structure", () => {
    const ep = ENDPOINT_BY_KEY.iotSosaSensors;
    const goodChecks = validateApiResponse(
      ep,
      200,
      {
        "content-type": "application/ld+json; charset=utf-8",
        "x-data-license": "PDDL-1.0",
        link: '<https://opendatacommons.org/licenses/pddl/1.0/>; rel="license"',
      },
      [
        {
          id: "urn:ngsi-ld:Sensor:cong-nc-001-wl",
          type: "sosa:Sensor",
          "@context": ["https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld"],
        },
      ]
    );
    expect(goodChecks.every((c) => c.passed)).toBe(true);

    const badChecks = validateApiResponse(
      ep,
      200,
      { "content-type": "application/ld+json" },
      [
        {
          id: "urn:ngsi-ld:Sensor:cong-nc-001-wl",
          type: "CityAsset",
          "@context": [
            "https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld",
            "https://opendatacommons.org/licenses/pddl/1.0/",
          ],
        },
      ]
    );
    expect(badChecks.find((c) => c.id === "pddl")?.passed).toBe(false);
    expect(badChecks.find((c) => c.id === "jsonld")?.passed).toBe(false);
    expect(badChecks.find((c) => c.id === "sosa")?.passed).toBe(false);
  });

  it("extracts valid api_call suggestions and provides deterministic fallback", () => {
    const valid = extractAgentCallSpec(
      'Here is how to query:\n```api_call\n{"endpointKey":"iotSosaSensors","params":{"options":"keyValues"},"accept":"application/ld+json"}\n```'
    );
    expect(valid).toEqual({
      endpointKey: "iotSosaSensors",
      params: { options: "keyValues" },
      accept: "application/ld+json",
    });

    const invalidPrivate = extractAgentCallSpec(
      '```api_call\n{"endpointKey":"adminUsers","params":{}}\n```'
    );
    expect(invalidPrivate).toBeNull();

    const fallbackVi = buildLocalFallbackSuggestion("Lấy mực nước cảm biến công khai", "call", "vi");
    expect(fallbackVi.suggestion?.endpointKey).toBe("iotSosaObservations");

    const fallback404 = buildLocalFallbackSuggestion("Test 404 entity", "test", "en");
    expect(fallback404.suggestion?.endpointKey).toBe("ngsiEntity");
  });
});
