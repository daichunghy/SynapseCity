// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import type { Messages } from "../locales/vi";

export const PUBLIC_API_BASE_URL = "https://synapsecity.sbs/v1/public";

export function getRuntimeApiV1Base(): string {
  const envUrl = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_BASE_API_URL;
  const raw = (envUrl || "/v1").trim();
  const normalized = raw.replace(/\/+$/, "");
  return normalized || "/v1";
}

export function getRuntimePublicApiBase(): string {
  return `${getRuntimeApiV1Base()}/public`;
}

export type EndpointKey = keyof Messages["docs"]["endpoints"];
export type ParamKey = keyof Messages["docs"]["paramDocs"];
export type EndpointGroup = "ngsiLd" | "sensors" | "assets" | "incidents";

export interface EndpointParamDef {
  name: string;
  doc: ParamKey;
  where: "path" | "query";
  defaultValue?: string;
  presets?: string[];
  placeholder?: string;
}

export interface PublicEndpoint {
  key: EndpointKey;
  group: EndpointGroup;
  method: "GET" | "POST";
  path: string;
  displayPath?: string;
  fixedQuery?: Record<string, string>;
  params?: EndpointParamDef[];
  defaultAccept?: "application/ld+json" | "application/json";
  supportsAccept?: boolean;
  example: string;
  headers?: Record<string, string>;
  body?: string;
  writeWarning?: boolean;
}

export interface EndpointTestInput {
  params: Record<string, string>;
  accept: string;
  body: string;
}

export interface ApiValidationCheck {
  id: "http" | "pddl" | "jsonld" | "sosa";
  passed: boolean;
  detail: string;
}

export interface ApiTestExecutionResult {
  endpointKey: EndpointKey;
  method: "GET" | "POST";
  requestUrl: string;
  displayUrl: string;
  status: number;
  statusText: string;
  ok: boolean;
  durationMs: number;
  headers: Record<string, string>;
  rawBody: string;
  parsedBody: unknown;
  error?: string;
  checks: ApiValidationCheck[];
  timestamp: string;
}

export interface AgentCallSuggestion {
  endpointKey: EndpointKey;
  params?: Record<string, string>;
  accept?: string;
  body?: string;
  summary?: string;
}

const DEFAULT_REPORT_BODY = `{
  "title": "Đèn đường không sáng",
  "description": "Đèn trước số 12 Lê Duẩn tắt từ tối qua.",
  "category": "malfunction",
  "severity": "medium",
  "location": {
    "address": "12 Lê Duẩn, Hải Châu, Đà Nẵng",
    "geometry": { "type": "Point", "coordinates": [108.2208, 16.0717] }
  },
  "contact_info": { "name": "Nguyễn Văn A", "phone_number": "0905000000" }
}`;

export const NGSI_LD_ENDPOINTS: PublicEndpoint[] = [
  {
    key: "ngsiEntities",
    group: "ngsiLd",
    method: "GET",
    path: "/ngsi-ld/v1/entities",
    params: [
      {
        name: "type",
        doc: "type",
        where: "query",
        defaultValue: "CityAsset",
        presets: ["CityAsset", "CityIncident", "sosa:Sensor", "sosa:Observation"],
        placeholder: "CityAsset",
      },
      {
        name: "options",
        doc: "options",
        where: "query",
        defaultValue: "",
        presets: ["", "keyValues"],
        placeholder: "keyValues",
      },
      { name: "limit", doc: "limit", where: "query", defaultValue: "5", presets: ["2", "5", "10"] },
      { name: "offset", doc: "offset", where: "query", defaultValue: "0" },
    ],
    defaultAccept: "application/ld+json",
    supportsAccept: true,
    example: "/ngsi-ld/v1/entities?type=CityAsset&limit=5",
    headers: { Accept: "application/ld+json" },
  },
  {
    key: "ngsiEntity",
    group: "ngsiLd",
    method: "GET",
    path: "/ngsi-ld/v1/entities/{entityId}",
    params: [
      {
        name: "entityId",
        doc: "entityId",
        where: "path",
        defaultValue: "urn:ngsi-ld:Sensor:cong-nc-001-wl",
        presets: ["urn:ngsi-ld:Sensor:cong-nc-001-wl", "urn:ngsi-ld:CityAsset:TRA-A65B10"],
        placeholder: "urn:ngsi-ld:Sensor:cong-nc-001-wl",
      },
      {
        name: "options",
        doc: "options",
        where: "query",
        defaultValue: "",
        presets: ["", "keyValues"],
        placeholder: "keyValues",
      },
    ],
    defaultAccept: "application/ld+json",
    supportsAccept: true,
    example: "/ngsi-ld/v1/entities/urn:ngsi-ld:Sensor:cong-nc-001-wl",
    headers: { Accept: "application/ld+json" },
  },
  {
    key: "ngsiTypes",
    group: "ngsiLd",
    method: "GET",
    path: "/ngsi-ld/v1/types",
    defaultAccept: "application/ld+json",
    supportsAccept: true,
    example: "/ngsi-ld/v1/types",
    headers: { Accept: "application/ld+json" },
  },
];

export const SENSOR_ENDPOINTS: PublicEndpoint[] = [
  {
    key: "iotSosaSensors",
    group: "sensors",
    method: "GET",
    path: "/ngsi-ld/v1/entities",
    displayPath: "/ngsi-ld/v1/entities?type=sosa:Sensor",
    fixedQuery: { type: "sosa:Sensor" },
    params: [
      {
        name: "options",
        doc: "options",
        where: "query",
        defaultValue: "",
        presets: ["", "keyValues"],
        placeholder: "keyValues",
      },
    ],
    defaultAccept: "application/ld+json",
    supportsAccept: true,
    example: "/ngsi-ld/v1/entities?type=sosa:Sensor",
    headers: { Accept: "application/ld+json" },
  },
  {
    key: "iotSosaObservations",
    group: "sensors",
    method: "GET",
    path: "/ngsi-ld/v1/entities",
    displayPath: "/ngsi-ld/v1/entities?type=sosa:Observation",
    fixedQuery: { type: "sosa:Observation" },
    params: [
      {
        name: "sensor_id",
        doc: "sensorId",
        where: "query",
        defaultValue: "cong-nc-001-wl",
        placeholder: "cong-nc-001-wl",
      },
      { name: "hours", doc: "hours", where: "query", defaultValue: "24", presets: ["24", "72", "720"] },
      { name: "limit", doc: "limit", where: "query", defaultValue: "5", presets: ["2", "5", "10"] },
      {
        name: "options",
        doc: "options",
        where: "query",
        defaultValue: "",
        presets: ["", "keyValues"],
        placeholder: "keyValues",
      },
    ],
    defaultAccept: "application/ld+json",
    supportsAccept: true,
    example: "/ngsi-ld/v1/entities?type=sosa:Observation&sensor_id=cong-nc-001-wl&hours=24&limit=5",
    headers: { Accept: "application/ld+json" },
  },
  {
    key: "iotSensors",
    group: "sensors",
    method: "GET",
    path: "/iot/sensors",
    params: [
      {
        name: "format",
        doc: "format",
        where: "query",
        defaultValue: "sosa",
        presets: ["", "json", "sosa", "ngsi-ld"],
        placeholder: "sosa",
      },
    ],
    defaultAccept: "application/json",
    supportsAccept: true,
    example: "/iot/sensors?format=sosa",
  },
  {
    key: "iotReadings",
    group: "sensors",
    method: "GET",
    path: "/iot/readings",
    params: [
      {
        name: "sensor_id",
        doc: "sensorId",
        where: "query",
        defaultValue: "cong-nc-001-wl",
        placeholder: "cong-nc-001-wl",
      },
      { name: "hours", doc: "hours", where: "query", defaultValue: "24", presets: ["24", "72", "720"] },
      { name: "limit", doc: "limit", where: "query", defaultValue: "5", presets: ["2", "5", "10"] },
      {
        name: "format",
        doc: "format",
        where: "query",
        defaultValue: "sosa",
        presets: ["", "json", "sosa", "ngsi-ld"],
        placeholder: "sosa",
      },
    ],
    defaultAccept: "application/json",
    supportsAccept: true,
    example: "/iot/readings?sensor_id=cong-nc-001-wl&hours=24&limit=5&format=sosa",
  },
  {
    key: "iotCatalog",
    group: "sensors",
    method: "GET",
    path: "/iot/catalog",
    example: "/iot/catalog",
  },
];

export const ASSET_ENDPOINTS: PublicEndpoint[] = [
  {
    key: "assets",
    group: "assets",
    method: "GET",
    path: "/assets",
    params: [
      { name: "limit", doc: "limit", where: "query", defaultValue: "5", presets: ["2", "5", "10"] },
      { name: "offset", doc: "offset", where: "query", defaultValue: "0" },
    ],
    example: "/assets?limit=5",
  },
  {
    key: "asset",
    group: "assets",
    method: "GET",
    path: "/assets/{code}",
    params: [
      { name: "code", doc: "code", where: "path", defaultValue: "TRA-A65B10", placeholder: "TRA-A65B10" },
    ],
    example: "/assets/TRA-A65B10",
  },
  {
    key: "qr",
    group: "assets",
    method: "GET",
    path: "/assets/{code}/qr-code",
    params: [
      { name: "code", doc: "code", where: "path", defaultValue: "TRA-A65B10", placeholder: "TRA-A65B10" },
    ],
    example: "/assets/TRA-A65B10/qr-code",
  },
  {
    key: "maintenance",
    group: "assets",
    method: "GET",
    path: "/assets/{code}/maintenance-summary",
    params: [
      { name: "code", doc: "code", where: "path", defaultValue: "TRA-A65B10", placeholder: "TRA-A65B10" },
    ],
    example: "/assets/TRA-A65B10/maintenance-summary",
  },
];

export const INCIDENT_ENDPOINTS: PublicEndpoint[] = [
  {
    key: "incidents",
    group: "incidents",
    method: "GET",
    path: "/incidents",
    params: [
      { name: "limit", doc: "limit", where: "query", defaultValue: "5", presets: ["2", "5", "10"] },
      { name: "offset", doc: "offset", where: "query", defaultValue: "0" },
    ],
    example: "/incidents?limit=5",
  },
  {
    key: "incident",
    group: "incidents",
    method: "GET",
    path: "/incidents/{incidentId}",
    params: [
      {
        name: "incidentId",
        doc: "incidentId",
        where: "path",
        defaultValue: "INC-2026-81C580",
        placeholder: "INC-2026-81C580",
      },
    ],
    example: "/incidents/INC-2026-81C580",
  },
  {
    key: "report",
    group: "incidents",
    method: "POST",
    path: "/incidents",
    example: "/incidents",
    body: DEFAULT_REPORT_BODY,
    writeWarning: true,
  },
];

export const ALL_PUBLIC_ENDPOINTS: PublicEndpoint[] = [
  ...NGSI_LD_ENDPOINTS,
  ...SENSOR_ENDPOINTS,
  ...ASSET_ENDPOINTS,
  ...INCIDENT_ENDPOINTS,
];

export const ENDPOINT_BY_KEY: Record<EndpointKey, PublicEndpoint> = Object.fromEntries(
  ALL_PUBLIC_ENDPOINTS.map((ep) => [ep.key, ep])
) as Record<EndpointKey, PublicEndpoint>;

export function getDefaultInputState(endpoint: PublicEndpoint): EndpointTestInput {
  const params: Record<string, string> = {};
  for (const param of endpoint.params ?? []) {
    params[param.name] = param.defaultValue ?? "";
  }
  return {
    params,
    accept: endpoint.defaultAccept ?? endpoint.headers?.Accept ?? "",
    body: endpoint.body ?? "",
  };
}

export function encodePathSegment(value: string): string {
  return encodeURIComponent(value.trim()).replace(/%3A/gi, ":");
}

/**
 * Only allows public API routes under `/v1/public/` (plus anonymous `/v1/ai/status` and `/v1/ai/chat`).
 * Rejects traversal, protocol-relative URLs, external origins, and internal operator endpoints.
 */
export function isAllowedPublicTestPath(path: string): boolean {
  const trimmed = path.trim();
  if (!trimmed) return false;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) || trimmed.startsWith("//")) {
    return false;
  }
  if (trimmed.includes("..")) return false;
  const pathOnly = trimmed.split("?")[0].split("#")[0];
  return (
    pathOnly === "/v1/public" ||
    pathOnly.startsWith("/v1/public/") ||
    pathOnly === "/v1/ai/status" ||
    pathOnly === "/v1/ai/chat"
  );
}

export interface BuiltEndpointRequest {
  runtimeUrl: string;
  displayUrl: string;
  method: "GET" | "POST";
  headers: Record<string, string>;
  body?: string;
  curl: string;
  missingPathParams: string[];
}

export function buildEndpointRequest(
  endpoint: PublicEndpoint,
  input: EndpointTestInput,
  runtimeBase = getRuntimePublicApiBase()
): BuiltEndpointRequest {
  const missingPathParams: string[] = [];
  let resolvedPath = endpoint.path;

  for (const param of endpoint.params ?? []) {
    if (param.where === "path") {
      const val = (input.params[param.name] ?? "").trim();
      if (!val) {
        missingPathParams.push(param.name);
      } else {
        resolvedPath = resolvedPath.replace(`{${param.name}}`, encodePathSegment(val));
      }
    }
  }

  const search = new URLSearchParams();
  const fixedKeys = new Set<string>();
  if (endpoint.fixedQuery) {
    for (const [k, v] of Object.entries(endpoint.fixedQuery)) {
      search.set(k, v);
      fixedKeys.add(k);
    }
  }

  for (const param of endpoint.params ?? []) {
    if (param.where === "query") {
      if (fixedKeys.has(param.name)) continue;
      const val = (input.params[param.name] ?? "").trim();
      if (val !== "") {
        search.set(param.name, val);
      }
    }
  }

  const queryString = search.toString().replace(/%3A/gi, ":");
  const suffix = `${resolvedPath}${queryString ? `?${queryString}` : ""}`;
  const cleanRuntimeBase = runtimeBase.replace(/\/+$/, "");
  const runtimeUrl = `${cleanRuntimeBase}${suffix}`;
  const displayUrl = `${PUBLIC_API_BASE_URL}${suffix}`;

  const headers: Record<string, string> = {};
  if (input.accept.trim()) {
    headers.Accept = input.accept.trim();
  }
  if (endpoint.method === "POST") {
    headers["Content-Type"] = "application/json";
  }

  const headerFlags = Object.entries(headers)
    .map(([k, v]) => ` -H "${k}: ${v}"`)
    .join("");

  let curl: string;
  if (endpoint.method === "GET") {
    curl = `curl${headerFlags} "${displayUrl}"`;
  } else {
    const trimmedBody = input.body.trim();
    if (trimmedBody) {
      const compactSingleLine = trimmedBody.replace(/\s+/g, " ").replace(/'/g, `'\\''`);
      curl = `curl -X POST${headerFlags} "${displayUrl}" \\\n  -d '${compactSingleLine}'`;
    } else {
      curl = `curl -X POST${headerFlags} "${displayUrl}" \\\n  -d @report.json`;
    }
  }

  return {
    runtimeUrl,
    displayUrl,
    method: endpoint.method,
    headers,
    body: endpoint.method === "POST" ? input.body : undefined,
    curl,
    missingPathParams,
  };
}

function getHeaderCI(headers: Record<string, string>, name: string): string {
  const lower = name.toLowerCase();
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === lower) return v;
  }
  return "";
}

function findContextUrls(value: unknown): string[] {
  const items = Array.isArray(value) ? value : value && typeof value === "object" ? [value] : [];
  const urls: string[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const ctx = (item as Record<string, unknown>)["@context"];
    if (typeof ctx === "string") {
      urls.push(ctx);
    } else if (Array.isArray(ctx)) {
      for (const entry of ctx) {
        if (typeof entry === "string") urls.push(entry);
      }
    }
  }
  return urls;
}

export function validateApiResponse(
  endpoint: PublicEndpoint,
  status: number,
  headers: Record<string, string>,
  parsedBody: unknown,
  input?: EndpointTestInput
): ApiValidationCheck[] {
  const checks: ApiValidationCheck[] = [];

  if (status >= 200 && status < 300) {
    checks.push({ id: "http", passed: true, detail: `HTTP ${status} OK` });
  } else if (endpoint.key === "report" && status === 403) {
    checks.push({
      id: "http",
      passed: false,
      detail: "HTTP 403 (Turnstile protection active on POST /incidents)",
    });
  } else {
    checks.push({ id: "http", passed: false, detail: `HTTP ${status || "ERROR"}` });
  }

  // PDDL-1.0 compliance check applies on 2xx GET open-data responses
  if (endpoint.method === "GET" && status >= 200 && status < 300) {
    const xData = getHeaderCI(headers, "x-data-license");
    const xLds = getHeaderCI(headers, "x-lds-license");
    const link = getHeaderCI(headers, "link");
    const hasLicenseHeader = xData.includes("PDDL-1.0") || xLds.includes("PDDL-1.0");
    const hasLinkLicense =
      link.toLowerCase().includes('rel="license"') &&
      link.toLowerCase().includes("opendatacommons.org/licenses/pddl/1.0");

    checks.push({
      id: "pddl",
      passed: hasLicenseHeader && hasLinkLicense,
      detail:
        hasLicenseHeader && hasLinkLicense
          ? "PDDL-1.0 headers + Link rel=\"license\" OK"
          : `Missing PDDL-1.0 header or Link rel="license" (X-Data-License=${xData || "none"})`,
    });
  }

  const formatParam = input?.params?.format?.trim().toLowerCase() ?? "";
  const contentType = getHeaderCI(headers, "content-type").toLowerCase();
  const expectsNgsiLd =
    endpoint.group === "ngsiLd" ||
    endpoint.key === "iotSosaSensors" ||
    endpoint.key === "iotSosaObservations" ||
    formatParam === "sosa" ||
    formatParam === "ngsi-ld" ||
    contentType.includes("ld+json");

  if (expectsNgsiLd && status >= 200 && status < 300) {
    const contextUrls = findContextUrls(parsedBody);
    const hasHtmlLicenseInContext = contextUrls.some(
      (u) => u.includes("creativecommons.org") || u.includes("opendatacommons.org")
    );

    let shapeOk = false;
    if (endpoint.key === "ngsiTypes") {
      shapeOk =
        Boolean(parsedBody) &&
        typeof parsedBody === "object" &&
        !Array.isArray(parsedBody) &&
        (parsedBody as Record<string, unknown>).type === "EntityTypeList";
    } else if (Array.isArray(parsedBody)) {
      shapeOk =
        parsedBody.length === 0 ||
        parsedBody.every(
          (item) =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof (item as Record<string, unknown>).id === "string" &&
            "type" in (item as Record<string, unknown>)
        );
    } else if (parsedBody && typeof parsedBody === "object") {
      const obj = parsedBody as Record<string, unknown>;
      shapeOk = typeof obj.id === "string" && "type" in obj;
    }

    checks.push({
      id: "jsonld",
      passed: shapeOk && !hasHtmlLicenseInContext,
      detail: hasHtmlLicenseInContext
        ? "Invalid HTML license URL inside @context"
        : shapeOk
          ? "NGSI-LD structure & @context valid"
          : "Unexpected NGSI-LD payload shape",
    });
  }

  const expectsSosa =
    endpoint.key === "iotSosaSensors" ||
    endpoint.key === "iotSosaObservations" ||
    formatParam === "sosa" ||
    input?.params?.type === "sosa:Sensor" ||
    input?.params?.type === "sosa:Observation";

  if (expectsSosa && status >= 200 && status < 300) {
    const items = Array.isArray(parsedBody)
      ? parsedBody
      : parsedBody && typeof parsedBody === "object" && Array.isArray((parsedBody as { items?: unknown[] }).items)
        ? ((parsedBody as { items: unknown[] }).items)
        : parsedBody && typeof parsedBody === "object"
          ? [parsedBody]
          : [];

    if (items.length === 0) {
      checks.push({ id: "sosa", passed: true, detail: "SOSA query OK (0 items in window)" });
    } else {
      const first = items[0] as Record<string, unknown>;
      const rawType = first?.type;
      const typeMatches =
        rawType === "sosa:Sensor" ||
        rawType === "sosa:Observation" ||
        (Array.isArray(rawType) &&
          (rawType.includes("sosa:Sensor") || rawType.includes("sosa:Observation")));
      checks.push({
        id: "sosa",
        passed: typeMatches,
        detail: typeMatches
          ? `W3C SOSA entity type verified (${Array.isArray(rawType) ? rawType.join(", ") : String(rawType)})`
          : `Expected sosa:Sensor or sosa:Observation, got ${String(rawType ?? "none")}`,
      });
    }
  }

  return checks;
}

const INSPECTED_HEADER_NAMES = [
  "content-type",
  "x-data-license",
  "x-lds-license",
  "link",
  "ngsild-results-count",
  "x-total-count",
] as const;

export async function executePublicApiTest(
  endpoint: PublicEndpoint,
  input: EndpointTestInput,
  fetchImpl: typeof fetch = fetch,
  runtimeBase = getRuntimePublicApiBase()
): Promise<ApiTestExecutionResult> {
  const built = buildEndpointRequest(endpoint, input, runtimeBase);
  const timestamp = new Date().toISOString();

  if (built.missingPathParams.length > 0) {
    return {
      endpointKey: endpoint.key,
      method: built.method,
      requestUrl: built.runtimeUrl,
      displayUrl: built.displayUrl,
      status: 0,
      statusText: "Validation Error",
      ok: false,
      durationMs: 0,
      headers: {},
      rawBody: "",
      parsedBody: null,
      error: `Missing required path parameter(s): ${built.missingPathParams.join(", ")}`,
      checks: [{ id: "http", passed: false, detail: `Missing param: ${built.missingPathParams.join(", ")}` }],
      timestamp,
    };
  }

  if (built.method === "POST") {
    try {
      JSON.parse(input.body || "{}");
    } catch (err) {
      return {
        endpointKey: endpoint.key,
        method: built.method,
        requestUrl: built.runtimeUrl,
        displayUrl: built.displayUrl,
        status: 0,
        statusText: "Invalid JSON",
        ok: false,
        durationMs: 0,
        headers: {},
        rawBody: "",
        parsedBody: null,
        error: err instanceof Error ? err.message : "Invalid JSON body",
        checks: [{ id: "http", passed: false, detail: "Invalid JSON request body" }],
        timestamp,
      };
    }
  }

  const requestPathForAllowCheck = built.runtimeUrl.startsWith("http")
    ? new URL(built.runtimeUrl).pathname
    : built.runtimeUrl;
  if (!isAllowedPublicTestPath(requestPathForAllowCheck)) {
    return {
      endpointKey: endpoint.key,
      method: built.method,
      requestUrl: built.runtimeUrl,
      displayUrl: built.displayUrl,
      status: 0,
      statusText: "Blocked",
      ok: false,
      durationMs: 0,
      headers: {},
      rawBody: "",
      parsedBody: null,
      error: "Only /v1/public/* endpoints are allowed in the API Docs tester.",
      checks: [{ id: "http", passed: false, detail: "Disallowed endpoint scope" }],
      timestamp,
    };
  }

  const start = typeof performance !== "undefined" ? performance.now() : Date.now();
  try {
    const response = await fetchImpl(built.runtimeUrl, {
      method: built.method,
      headers: built.headers,
      body: built.body,
    });
    const end = typeof performance !== "undefined" ? performance.now() : Date.now();
    const durationMs = Math.max(1, Math.round(end - start));

    const capturedHeaders: Record<string, string> = {};
    for (const headerName of INSPECTED_HEADER_NAMES) {
      const value = response.headers.get(headerName);
      if (value) capturedHeaders[headerName] = value;
    }

    const rawBody = await response.text();
    let parsedBody: unknown = null;
    if (rawBody.trim()) {
      try {
        parsedBody = JSON.parse(rawBody);
      } catch {
        parsedBody = null;
      }
    }

    const checks = validateApiResponse(endpoint, response.status, capturedHeaders, parsedBody, input);

    return {
      endpointKey: endpoint.key,
      method: built.method,
      requestUrl: built.runtimeUrl,
      displayUrl: built.displayUrl,
      status: response.status,
      statusText: response.statusText,
      ok: response.ok,
      durationMs,
      headers: capturedHeaders,
      rawBody: parsedBody !== null ? JSON.stringify(parsedBody, null, 2) : rawBody,
      parsedBody,
      checks,
      timestamp,
    };
  } catch (err) {
    const end = typeof performance !== "undefined" ? performance.now() : Date.now();
    const durationMs = Math.max(1, Math.round(end - start));
    const message = err instanceof Error ? err.message : "Network error";
    return {
      endpointKey: endpoint.key,
      method: built.method,
      requestUrl: built.runtimeUrl,
      displayUrl: built.displayUrl,
      status: 0,
      statusText: "Network Error",
      ok: false,
      durationMs,
      headers: {},
      rawBody: "",
      parsedBody: null,
      error: message,
      checks: [{ id: "http", passed: false, detail: message }],
      timestamp,
    };
  }
}

export interface SmokeTestCase {
  endpointKey: EndpointKey;
  params?: Record<string, string>;
  accept?: string;
}

export const SMOKE_TEST_CASES: SmokeTestCase[] = [
  { endpointKey: "ngsiTypes", accept: "application/ld+json" },
  { endpointKey: "ngsiEntities", params: { type: "CityAsset", limit: "2" }, accept: "application/ld+json" },
  { endpointKey: "iotSosaSensors", accept: "application/ld+json" },
  {
    endpointKey: "iotSosaObservations",
    params: { sensor_id: "cong-nc-001-wl", hours: "24", limit: "2" },
    accept: "application/ld+json",
  },
  { endpointKey: "iotSensors", params: { format: "sosa" }, accept: "application/json" },
  { endpointKey: "assets", params: { limit: "2", offset: "0" } },
];

export function sanitizeSuggestion(raw: unknown): AgentCallSuggestion | null {
  if (!raw || typeof raw !== "object") return null;
  const obj = raw as Record<string, unknown>;
  const key = typeof obj.endpointKey === "string" ? obj.endpointKey.trim() : "";
  if (!key || !(key in ENDPOINT_BY_KEY)) return null;

  const suggestion: AgentCallSuggestion = {
    endpointKey: key as EndpointKey,
  };

  if (obj.params && typeof obj.params === "object" && !Array.isArray(obj.params)) {
    const sanitizedParams: Record<string, string> = {};
    for (const [k, v] of Object.entries(obj.params as Record<string, unknown>)) {
      if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") {
        sanitizedParams[k] = String(v);
      }
    }
    suggestion.params = sanitizedParams;
  }

  if (typeof obj.accept === "string" && (obj.accept === "application/ld+json" || obj.accept === "application/json")) {
    suggestion.accept = obj.accept;
  }

  if (typeof obj.body === "string") {
    suggestion.body = obj.body;
  } else if (obj.body && typeof obj.body === "object") {
    suggestion.body = JSON.stringify(obj.body, null, 2);
  }

  if (typeof obj.summary === "string") {
    suggestion.summary = obj.summary;
  }

  return suggestion;
}

export function extractAgentCallSpec(text: string): AgentCallSuggestion | null {
  const blockMatch = text.match(/```api_call\s*\n([\s\S]*?)```/i);
  if (blockMatch) {
    try {
      const parsed = JSON.parse(blockMatch[1].trim());
      const sanitized = sanitizeSuggestion(parsed);
      if (sanitized) return sanitized;
    } catch {
      // Ignore malformed JSON blocks and fall through to path matching.
    }
  }

  const lower = text.toLowerCase();
  if (lower.includes("type=sosa:observation") || lower.includes("/ngsi-ld/v1/entities?type=sosa:observation")) {
    return { endpointKey: "iotSosaObservations" };
  }
  if (lower.includes("type=sosa:sensor") || lower.includes("/ngsi-ld/v1/entities?type=sosa:sensor")) {
    return { endpointKey: "iotSosaSensors" };
  }
  if (lower.includes("/ngsi-ld/v1/types")) {
    return { endpointKey: "ngsiTypes" };
  }
  if (lower.includes("/ngsi-ld/v1/entities/")) {
    return { endpointKey: "ngsiEntity" };
  }
  if (lower.includes("/ngsi-ld/v1/entities")) {
    return { endpointKey: "ngsiEntities" };
  }
  if (lower.includes("/iot/readings")) {
    return { endpointKey: "iotReadings" };
  }
  if (lower.includes("/iot/sensors")) {
    return { endpointKey: "iotSensors" };
  }
  if (lower.includes("/iot/catalog")) {
    return { endpointKey: "iotCatalog" };
  }
  if (lower.includes("maintenance-summary")) {
    return { endpointKey: "maintenance" };
  }
  if (lower.includes("qr-code")) {
    return { endpointKey: "qr" };
  }
  if (lower.includes("/assets/")) {
    return { endpointKey: "asset" };
  }
  if (lower.includes("/assets")) {
    return { endpointKey: "assets" };
  }
  if (lower.includes("/incidents/") && !lower.includes("post /v1/public/incidents")) {
    return { endpointKey: "incident" };
  }
  if (lower.includes("/incidents")) {
    return { endpointKey: "incidents" };
  }

  return null;
}

export function stripApiCallBlock(text: string): string {
  return text.replace(/```api_call\s*\n[\s\S]*?```/gi, "").trim();
}

export function buildLocalFallbackSuggestion(
  prompt: string,
  mode: "call" | "test",
  locale: "vi" | "en",
  lastRun?: ApiTestExecutionResult | null
): { text: string; suggestion?: AgentCallSuggestion } {
  const lower = prompt.toLowerCase();
  const isVi = locale === "vi";

  if (mode === "test" && lastRun && (lower.includes("phân tích") || lower.includes("analyze") || lower.includes("kiểm tra") || lower.includes("check") || lower.includes("vừa chạy") || lower.includes("latest"))) {
    const failed = lastRun.checks.filter((c) => !c.passed);
    const checkSummary = lastRun.checks.map((c) => `${c.passed ? "✅" : "❌"} ${c.id.toUpperCase()}: ${c.detail}`).join("\n");
    const followUp: AgentCallSuggestion =
      lastRun.status === 404
        ? { endpointKey: "ngsiEntities", params: { type: "CityAsset", limit: "5" }, accept: "application/ld+json" }
        : { endpointKey: lastRun.endpointKey, params: { options: "keyValues" }, accept: "application/ld+json" };

    return {
      text: isVi
        ? `Kết quả lần chạy gần nhất (${lastRun.method} ${lastRun.displayUrl}): HTTP ${lastRun.status} trong ${lastRun.durationMs} ms.\n\n${checkSummary}\n\n${
            failed.length === 0
              ? "Tất cả kiểm tra chính đều đạt. Bạn có thể thử thêm biến thể options=keyValues hoặc kiểm tra trường hợp 404."
              : "Có mục chưa đạt ở trên; hãy kiểm tra lại tham số đầu vào hoặc thử endpoint gợi ý bên dưới."
          }`
        : `Latest test result (${lastRun.method} ${lastRun.displayUrl}): HTTP ${lastRun.status} in ${lastRun.durationMs} ms.\n\n${checkSummary}\n\n${
            failed.length === 0
              ? "All compliance checks passed. You can try options=keyValues or an invalid-ID 404 edge case next."
              : "One or more checks failed above; review the input parameters or run the suggested check below."
          }`,
      suggestion: followUp,
    };
  }

  if (lower.includes("404") || lower.includes("invalid") || lower.includes("không tồn tại") || lower.includes("lỗi")) {
    const suggestion: AgentCallSuggestion = {
      endpointKey: "ngsiEntity",
      params: { entityId: "urn:ngsi-ld:Sensor:khong-ton-tai-404" },
      accept: "application/ld+json",
    };
    return {
      text: isVi
        ? "Để kiểm thử xử lý lỗi 404 RFC 7807 (application/problem+json), hãy gọi GET /ngsi-ld/v1/entities/{entityId} với một URN không tồn tại."
        : "To test RFC 7807 404 error handling (application/problem+json), call GET /ngsi-ld/v1/entities/{entityId} with a non-existent URN.",
      suggestion,
    };
  }

  if (lower.includes("observation") || lower.includes("reading") || lower.includes("số đo") || lower.includes("quan trắc") || lower.includes("mực nước") || lower.includes("water")) {
    const suggestion: AgentCallSuggestion = {
      endpointKey: "iotSosaObservations",
      params: { sensor_id: "cong-nc-001-wl", hours: "24", limit: "5", options: "" },
      accept: "application/ld+json",
    };
    return {
      text: isVi
        ? "Dùng endpoint W3C SOSA Observation qua NGSI-LD để lấy chuỗi số đo mới nhất của cảm biến cong-nc-001-wl (trả sosa:hasSimpleResult và sosa:resultTime kèm PDDL-1.0)."
        : "Use the NGSI-LD W3C SOSA Observation endpoint to retrieve the latest readings for sensor cong-nc-001-wl (includes sosa:hasSimpleResult, sosa:resultTime, and PDDL-1.0 headers).",
      suggestion,
    };
  }

  if (lower.includes("sosa") || lower.includes("sensor") || lower.includes("cảm biến")) {
    const suggestion: AgentCallSuggestion = {
      endpointKey: "iotSosaSensors",
      params: { options: "" },
      accept: "application/ld+json",
    };
    return {
      text: isVi
        ? "Bạn có thể lấy danh sách thực thể sosa:Sensor chuẩn ETSI NGSI-LD v1 tại /v1/public/ngsi-ld/v1/entities?type=sosa:Sensor kèm header Accept: application/ld+json."
        : "Fetch W3C sosa:Sensor entities via ETSI NGSI-LD v1 at /v1/public/ngsi-ld/v1/entities?type=sosa:Sensor with Accept: application/ld+json.",
      suggestion,
    };
  }

  if (lower.includes("keyvalues") || lower.includes("ngsi") || lower.includes("ld+json") || lower.includes("pddl")) {
    const suggestion: AgentCallSuggestion = {
      endpointKey: "ngsiEntities",
      params: { type: "CityAsset", options: "keyValues", limit: "5", offset: "0" },
      accept: "application/ld+json",
    };
    return {
      text: isVi
        ? "Dùng GET /ngsi-ld/v1/entities với type=CityAsset, options=keyValues và limit=5 để nhận biểu diễn NGSI-LD rút gọn kèm header X-Data-License: PDDL-1.0."
        : "Use GET /ngsi-ld/v1/entities with type=CityAsset, options=keyValues, and limit=5 for compact NGSI-LD entities with X-Data-License: PDDL-1.0.",
      suggestion,
    };
  }

  if (lower.includes("type") && !lower.includes("feature_type")) {
    return {
      text: isVi
        ? "Endpoint GET /ngsi-ld/v1/types trả về EntityTypeList liệt kê CityAsset, CityIncident, sosa:Sensor và sosa:Observation."
        : "GET /ngsi-ld/v1/types returns the EntityTypeList covering CityAsset, CityIncident, sosa:Sensor, and sosa:Observation.",
      suggestion: { endpointKey: "ngsiTypes", accept: "application/ld+json" },
    };
  }

  if (lower.includes("post") || lower.includes("báo cáo") || lower.includes("report") || lower.includes("gửi")) {
    return {
      text: isVi
        ? "Dùng POST /incidents để gửi báo cáo sự cố ẩn danh với title, description, category, severity và location. Lưu ý production có thể yêu cầu Turnstile token."
        : "Use POST /incidents to submit an anonymous incident report with title, description, category, severity, and location. Production may require a Turnstile token.",
      suggestion: { endpointKey: "report" },
    };
  }

  if (lower.includes("incident") || lower.includes("sự cố")) {
    return {
      text: isVi
        ? "Dùng GET /incidents?limit=5 để xem danh sách sự cố đã công khai (không có thông tin liên hệ cá nhân)."
        : "Use GET /incidents?limit=5 to list published incidents (with all contact details stripped).",
      suggestion: { endpointKey: "incidents", params: { limit: "5", offset: "0" } },
    };
  }

  if (lower.includes("catalog") || lower.includes("phần cứng")) {
    return {
      text: isVi
        ? "Dùng GET /iot/catalog để xem danh mục bo mạch MCU và cấu hình cảm biến hỗ trợ."
        : "Use GET /iot/catalog to inspect supported MCU boards and sensor presets.",
      suggestion: { endpointKey: "iotCatalog" },
    };
  }

  if (lower.includes("maintenance") || lower.includes("bảo trì")) {
    return {
      text: isVi
        ? "Dùng GET /assets/{code}/maintenance-summary (ví dụ mã TRA-A65B10) để xem tóm tắt bảo trì công khai."
        : "Use GET /assets/{code}/maintenance-summary (e.g. TRA-A65B10) to inspect the public maintenance summary.",
      suggestion: { endpointKey: "maintenance", params: { code: "TRA-A65B10" } },
    };
  }

  return {
    text: isVi
      ? "Bạn có thể bắt đầu với GET /assets?limit=5 hoặc GET /ngsi-ld/v1/entities?type=CityAsset&limit=5. Nhấn 'Điền input vào form' hoặc 'Chạy test ngay' bên dưới để thử."
      : "Try starting with GET /assets?limit=5 or GET /ngsi-ld/v1/entities?type=CityAsset&limit=5. Click 'Fill into form' or 'Run test now' below.",
    suggestion: { endpointKey: "assets", params: { limit: "5", offset: "0" } },
  };
}
