// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Loader2,
  Play,
  RotateCcw,
  ShieldAlert,
  Sparkles,
  XCircle,
} from "lucide-react";
import Header from "../components/Header";
import Footer from "../components/Footer";
import ApiDocsAgent from "../components/ApiDocsAgent";
import { useI18n } from "../lib/i18n-context";
import { LINKS } from "../lib/site";
import {
  ALL_PUBLIC_ENDPOINTS,
  ASSET_ENDPOINTS,
  buildEndpointRequest,
  ENDPOINT_BY_KEY,
  executePublicApiTest,
  getDefaultInputState,
  INCIDENT_ENDPOINTS,
  NGSI_LD_ENDPOINTS,
  PUBLIC_API_BASE_URL,
  SENSOR_ENDPOINTS,
  type AgentCallSuggestion,
  type ApiTestExecutionResult,
  type EndpointKey,
  type EndpointTestInput,
  type PublicEndpoint,
} from "../lib/publicApiCatalog";

/**
 * Public City API documentation.
 *
 * SynapseCity publishes a stable JSON/NGSI-LD/SOSA open-data projection plus
 * anonymous citizen incident reporting. Operator/auth/admin endpoints are
 * intentionally not documented here.
 */

const PDDL_HEADERS_SAMPLE = `HTTP/1.1 200 OK
Content-Type: application/ld+json; charset=utf-8
X-Data-License: PDDL-1.0
X-LDS-License: PDDL-1.0
Link: <https://opendatacommons.org/licenses/pddl/1.0/>; rel="license", <https://uri.etsi.org/ngsi-ld/v1/ngsi-ld-core-context-v1.9.jsonld>; rel="http://www.w3.org/ns/json-ld#context"; type="application/ld+json"
NGSILD-Results-Count: 1`;

const SOSA_PYTHON_SAMPLE = `import requests
from ngsildclient import Entity
from pyld import jsonld

r = requests.get(
    "${PUBLIC_API_BASE_URL}/ngsi-ld/v1/entities",
    params={"type": "sosa:Sensor"},
    headers={"Accept": "application/ld+json"},
    timeout=10,
)
print("License:", r.headers.get("X-Data-License"))  # PDDL-1.0
sensors = [Entity.from_dict(e) for e in r.json()]
expanded = jsonld.expand(r.json()[0])  # http://www.w3.org/ns/sosa/Sensor`;

const QUICK_REQUEST = `curl "${PUBLIC_API_BASE_URL}/assets?limit=2"`;
const QUICK_RESPONSE = `[
  {
    "id": "a1f3…",
    "asset_code": "TRA-A65B10",
    "name": "Trạm biến áp Mân Thái",
    "feature_type": "power_station",
    "category": "utility",
    "status": "active",
    "location": {
      "address": "289 Lý Thường Kiệt, Mân Thái, Sơn Trà",
      "coordinates": { "longitude": 108.2551, "latitude": 15.9733 }
    },
    "public_url": "https://synapsecity.sbs/asset/TRA-A65B10"
  }
]`;

function CopyButton({ text, light = false }: { text: string; light?: boolean }) {
  const { m } = useI18n();
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in non-secure contexts.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition ${
        light
          ? "border border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          : "bg-white/10 text-slate-200 hover:bg-white/20"
      }`}
    >
      {copied ? <Check size={13} /> : <Copy size={13} />}
      {copied ? m.docs.copied : m.docs.copy}
    </button>
  );
}

function CodeBlock({ code, label }: { code: string; label?: string }) {
  return (
    <div className="overflow-hidden rounded-xl bg-slate-950 ring-1 ring-slate-800">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
        <span className="text-xs font-medium text-slate-400">{label ?? "shell"}</span>
        <CopyButton text={code} />
      </div>
      <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-slate-100">
        <code>{code}</code>
      </pre>
    </div>
  );
}

function MethodBadge({ method }: { method: "GET" | "POST" }) {
  return (
    <span
      className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
        method === "POST"
          ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
          : "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      }`}
    >
      {method}
    </span>
  );
}

interface EndpointCardProps {
  endpoint: PublicEndpoint;
  isOpen: boolean;
  input: EndpointTestInput;
  result?: ApiTestExecutionResult;
  isLoading: boolean;
  onToggle: () => void;
  onInputChange: (next: EndpointTestInput) => void;
  onResetSample: () => void;
  onRunTest: () => void;
  onAskTestAgent: (result: ApiTestExecutionResult) => void;
}

function EndpointCard({
  endpoint,
  isOpen,
  input,
  result,
  isLoading,
  onToggle,
  onInputChange,
  onResetSample,
  onRunTest,
  onAskTestAgent,
}: EndpointCardProps) {
  const { m } = useI18n();
  const d = m.docs;
  const t = d.tester;
  const info = d.endpoints[endpoint.key];

  const built = useMemo(() => buildEndpointRequest(endpoint, input), [endpoint, input]);
  const canOpen = endpoint.method === "GET" && built.missingPathParams.length === 0;

  const jsonError = useMemo(() => {
    if (endpoint.method !== "POST") return null;
    try {
      JSON.parse(input.body || "{}");
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : t.invalidJson;
    }
  }, [endpoint.method, input.body, t.invalidJson]);

  const updateParam = (name: string, value: string) => {
    onInputChange({
      ...input,
      params: { ...input.params, [name]: value },
    });
  };

  return (
    <article
      id={`ep-${endpoint.key}`}
      className="scroll-mt-28 rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-center gap-2">
        <MethodBadge method={endpoint.method} />
        <code className="font-mono text-sm font-semibold break-all text-slate-900 dark:text-slate-100">
          {endpoint.displayPath ?? endpoint.path}
        </code>
        <span className="ml-auto flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onToggle}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1 text-xs font-semibold transition ${
              isOpen
                ? "bg-slate-900 text-white dark:bg-sky-500 dark:text-slate-950"
                : "bg-sky-600 text-white hover:bg-sky-500"
            }`}
          >
            <Play size={12} />
            {isOpen ? t.toggleClose : t.toggleOpen}
          </button>
          <CopyButton text={built.displayUrl} light />
          {canOpen && (
            <a
              href={built.displayUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded-md border border-sky-200 px-2.5 py-1 text-xs font-medium text-sky-700 hover:bg-sky-50 dark:border-sky-900 dark:text-sky-300 dark:hover:bg-sky-950"
            >
              {d.open} <ExternalLink size={12} />
            </a>
          )}
        </span>
      </div>

      <h3 className="mt-3 text-lg font-semibold text-slate-900 dark:text-white">{info.title}</h3>
      <p className="mt-1 text-sm leading-relaxed text-pretty text-slate-600 dark:text-slate-400">{info.text}</p>

      {endpoint.params && (
        <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800">
          <p className="bg-slate-50 px-4 py-2 text-xs font-semibold tracking-wide text-slate-500 uppercase dark:bg-slate-950 dark:text-slate-400">
            {d.params}
          </p>
          <dl className="divide-y divide-slate-200 dark:divide-slate-800">
            {endpoint.params.map((p) => (
              <div key={p.name} className="grid gap-1 px-4 py-2.5 text-sm sm:grid-cols-[10rem_1fr]">
                <dt className="font-mono text-slate-900 dark:text-slate-100">
                  {p.name} <span className="ml-1 font-sans text-xs text-slate-400">{p.where}</span>
                </dt>
                <dd className="text-slate-600 dark:text-slate-400">{d.paramDocs[p.doc]}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}

      {/* Interactive Test Panel */}
      {isOpen && (
        <div className="mt-4 rounded-xl border border-sky-200 bg-sky-50/50 p-4 dark:border-sky-900/70 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold tracking-wide text-sky-900 uppercase dark:text-sky-300">
              {t.inputsTitle}
            </span>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onResetSample}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
              >
                <RotateCcw size={12} />
                {t.resetSample}
              </button>
              <button
                type="button"
                onClick={onRunTest}
                disabled={isLoading || built.missingPathParams.length > 0 || Boolean(jsonError)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {isLoading ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
                {isLoading ? t.running : t.run}
              </button>
            </div>
          </div>

          {endpoint.writeWarning && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-900 dark:border-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
              <AlertTriangle size={14} className="mt-0.5 shrink-0" />
              <span>{t.writeWarning}</span>
            </div>
          )}

          {/* Editable Params */}
          {endpoint.params && endpoint.params.length > 0 && (
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {endpoint.params.map((p) => (
                <div key={p.name} className="space-y-1">
                  <label className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300">
                    <span className="font-mono font-semibold">
                      {p.name}
                      {p.where === "path" && <span className="ml-1 text-rose-500">*</span>}
                    </span>
                    <span className="text-[11px] text-slate-400">
                      {p.where === "path" ? t.pathParams : t.queryParams}
                    </span>
                  </label>
                  <input
                    type="text"
                    value={input.params[p.name] ?? ""}
                    onChange={(e) => updateParam(p.name, e.target.value)}
                    placeholder={p.placeholder ?? p.defaultValue ?? ""}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 font-mono text-xs text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                  {p.presets && p.presets.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1 pt-0.5">
                      <span className="text-[10px] text-slate-400">{t.presets}</span>
                      {p.presets.map((preset) => (
                        <button
                          key={preset || "empty"}
                          type="button"
                          onClick={() => updateParam(p.name, preset)}
                          className={`rounded px-1.5 py-0.5 font-mono text-[10px] transition ${
                            (input.params[p.name] ?? "") === preset
                              ? "bg-sky-600 text-white"
                              : "bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-sky-50 dark:bg-slate-800 dark:text-slate-300 dark:ring-slate-700"
                          }`}
                        >
                          {preset === "" ? "(default)" : preset}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Editable Accept Header */}
          {endpoint.supportsAccept && (
            <div className="mt-3">
              <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.acceptHeader}
              </label>
              <div className="flex flex-wrap gap-2">
                {["application/ld+json", "application/json"].map((mime) => (
                  <button
                    key={mime}
                    type="button"
                    onClick={() => onInputChange({ ...input, accept: mime })}
                    className={`rounded-lg border px-3 py-1 font-mono text-xs transition ${
                      input.accept === mime
                        ? "border-sky-600 bg-sky-600 text-white"
                        : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {mime}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Editable POST JSON Body */}
          {endpoint.method === "POST" && (
            <div className="mt-3">
              <div className="mb-1 flex items-center justify-between">
                <label className="text-xs font-medium text-slate-700 dark:text-slate-300">{t.bodyLabel}</label>
                {jsonError && <span className="text-xs font-medium text-rose-600 dark:text-rose-400">{jsonError}</span>}
              </div>
              <textarea
                rows={9}
                value={input.body}
                onChange={(e) => onInputChange({ ...input, body: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white p-3 font-mono text-xs leading-relaxed text-slate-900 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              />
            </div>
          )}

          {built.missingPathParams.length > 0 && (
            <p className="mt-2 text-xs font-medium text-rose-600 dark:text-rose-400">
              {t.missingPath} {built.missingPathParams.join(", ")}
            </p>
          )}

          {/* Request URL preview */}
          <div className="mt-3 rounded-lg border border-slate-200 bg-white px-3 py-2 dark:border-slate-800 dark:bg-slate-900">
            <span className="mr-2 text-[11px] font-semibold text-slate-400 uppercase">{t.previewUrl}:</span>
            <code className="font-mono text-xs break-all text-slate-800 dark:text-slate-200">
              {built.method} {built.displayUrl}
            </code>
          </div>

          {/* Live Response Panel */}
          {result && (
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-4 py-2.5 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">{t.responseTitle}</span>
                  <span
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-bold ${
                      result.ok
                        ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                        : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
                    }`}
                  >
                    HTTP {result.status || "ERR"} {result.statusText}
                  </span>
                  <span className="font-mono text-xs text-slate-500">{result.durationMs} ms</span>
                </div>
                <button
                  type="button"
                  onClick={() => onAskTestAgent(result)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-xs font-semibold text-sky-800 hover:bg-sky-100 dark:border-sky-800 dark:bg-sky-950/60 dark:text-sky-300"
                >
                  <Bot size={13} />
                  {t.askAgentCheck}
                </button>
              </div>

              {/* Compliance checks */}
              {result.checks.length > 0 && (
                <div className="flex flex-wrap gap-2 border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                  {result.checks.map((chk) => (
                    <span
                      key={chk.id}
                      title={chk.detail}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                        chk.passed
                          ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {chk.passed ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                      {t.checks[chk.id]}: {chk.detail}
                    </span>
                  ))}
                </div>
              )}

              {/* Headers */}
              <div className="border-b border-slate-200 px-4 py-2.5 dark:border-slate-800">
                <p className="text-[11px] font-semibold tracking-wide text-slate-400 uppercase">{t.headersTitle}</p>
                {Object.keys(result.headers).length === 0 ? (
                  <p className="mt-1 text-xs text-slate-500">{t.noHeaders}</p>
                ) : (
                  <dl className="mt-1.5 space-y-1 font-mono text-xs">
                    {Object.entries(result.headers).map(([k, v]) => (
                      <div key={k} className="flex flex-wrap gap-1.5">
                        <dt className="font-semibold text-slate-700 dark:text-slate-300">{k}:</dt>
                        <dd className="break-all text-slate-600 dark:text-slate-400">{v}</dd>
                      </div>
                    ))}
                  </dl>
                )}
              </div>

              {/* Body */}
              {result.error && !result.rawBody ? (
                <div className="p-4 text-xs font-medium text-rose-600 dark:text-rose-400">{result.error}</div>
              ) : (
                <div className="relative bg-slate-950">
                  <div className="flex items-center justify-between border-b border-white/10 px-4 py-2">
                    <span className="text-xs font-medium text-slate-400">{t.bodyTitle}</span>
                    <CopyButton text={result.rawBody} />
                  </div>
                  <pre className="max-h-80 overflow-auto p-4 text-xs leading-relaxed text-slate-100">
                    <code>{result.rawBody || "(empty body)"}</code>
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Dynamic request curl + sample body */}
      <div className="mt-4 space-y-3">
        {!isOpen && endpoint.body && <CodeBlock code={input.body} label={d.body} />}
        <CodeBlock code={built.curl} />
      </div>
    </article>
  );
}

const ApiDocsPage = () => {
  const { m, lang } = useI18n();
  const d = m.docs;

  const [openTesters, setOpenTesters] = useState<Partial<Record<EndpointKey, boolean>>>({});
  const [inputByKey, setInputByKey] = useState<Record<EndpointKey, EndpointTestInput>>(() => {
    const initial = {} as Record<EndpointKey, EndpointTestInput>;
    for (const ep of ALL_PUBLIC_ENDPOINTS) {
      initial[ep.key] = getDefaultInputState(ep);
    }
    return initial;
  });
  const [resultByKey, setResultByKey] = useState<Partial<Record<EndpointKey, ApiTestExecutionResult>>>({});
  const [loadingByKey, setLoadingByKey] = useState<Partial<Record<EndpointKey, boolean>>>({});
  const [lastTestRun, setLastTestRun] = useState<ApiTestExecutionResult | null>(null);
  const [agentMode, setAgentMode] = useState<"call" | "test">("call");
  const [pendingPrompt, setPendingPrompt] = useState<{ id: number; mode: "call" | "test"; text: string } | null>(null);

  const toggleTester = (key: EndpointKey) => {
    setOpenTesters((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const resetSampleInput = (endpoint: PublicEndpoint) => {
    setInputByKey((prev) => ({
      ...prev,
      [endpoint.key]: getDefaultInputState(endpoint),
    }));
  };

  const runEndpointTest = async (key: EndpointKey, overrideInput?: EndpointTestInput) => {
    const endpoint = ENDPOINT_BY_KEY[key];
    const currentInput = overrideInput ?? inputByKey[key] ?? getDefaultInputState(endpoint);
    setLoadingByKey((prev) => ({ ...prev, [key]: true }));
    const res = await executePublicApiTest(endpoint, currentInput);
    setLoadingByKey((prev) => ({ ...prev, [key]: false }));
    setResultByKey((prev) => ({ ...prev, [key]: res }));
    setLastTestRun(res);
  };

  const handleApplySuggestion = (suggestion: AgentCallSuggestion, autoRun: boolean) => {
    const ep = ENDPOINT_BY_KEY[suggestion.endpointKey];
    if (!ep) return;

    const defaults = getDefaultInputState(ep);
    const merged: EndpointTestInput = {
      params: { ...defaults.params, ...(suggestion.params ?? {}) },
      accept: suggestion.accept ?? defaults.accept,
      body: suggestion.body ?? defaults.body,
    };

    setInputByKey((prev) => ({ ...prev, [ep.key]: merged }));
    setOpenTesters((prev) => ({ ...prev, [ep.key]: true }));

    document.getElementById(`ep-${ep.key}`)?.scrollIntoView({ behavior: "smooth", block: "center" });

    if (autoRun) {
      void runEndpointTest(ep.key, merged);
    }
  };

  const handleAskTestAgent = (result: ApiTestExecutionResult) => {
    setLastTestRun(result);
    setAgentMode("test");
    const prompt =
      lang === "vi"
        ? `Hãy kiểm tra và phân tích kết quả Test API gần nhất (${result.method} ${result.endpointKey}, HTTP ${result.status}).`
        : `Please inspect and analyze my latest Test API run (${result.method} ${result.endpointKey}, HTTP ${result.status}).`;
    setPendingPrompt({ id: Date.now(), mode: "test", text: prompt });
    document.getElementById("api-agent")?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const renderEndpointList = (endpoints: PublicEndpoint[]) => (
    <div className="mt-5 space-y-5">
      {endpoints.map((e) => (
        <EndpointCard
          key={e.key}
          endpoint={e}
          isOpen={Boolean(openTesters[e.key])}
          input={inputByKey[e.key] ?? getDefaultInputState(e)}
          result={resultByKey[e.key]}
          isLoading={Boolean(loadingByKey[e.key])}
          onToggle={() => toggleTester(e.key)}
          onInputChange={(next) => setInputByKey((prev) => ({ ...prev, [e.key]: next }))}
          onResetSample={() => resetSampleInput(e)}
          onRunTest={() => void runEndpointTest(e.key)}
          onAskTestAgent={handleAskTestAgent}
        />
      ))}
    </div>
  );

  const toc = [
    { id: "api-agent", label: d.agentToc },
    { id: "quick-start", label: d.quickTitle },
    { id: "group-ngsi-ld", label: d.groups.ngsiLd },
    { id: "group-sensors", label: d.groups.sensors },
    { id: "group-assets", label: d.groups.assets },
    { id: "group-incidents", label: d.groups.incidents },
    { id: "group-pddl", label: d.groups.license },
    { id: "scope", label: d.scopeTitle },
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <Header />

      {/* Intro */}
      <section className="border-b border-sky-100 bg-linear-to-br from-sky-50 via-white to-cyan-50 pt-28 pb-12 dark:border-slate-800 dark:from-sky-950/40 dark:via-slate-950 dark:to-cyan-950/20">
        <div className="mx-auto max-w-6xl px-4 text-center sm:px-6 lg:px-8">
          <span className="inline-flex items-center gap-2 rounded-full bg-sky-100 px-3 py-1 text-sm font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            <Database size={15} />
            {d.badge}
          </span>
          <h1 className="mt-4 text-3xl font-bold text-balance text-slate-900 md:text-5xl dark:text-white">
            SynapseCity <span className="bg-linear-to-r from-sky-500 to-cyan-400 bg-clip-text text-transparent">Open API</span>
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-lg text-balance text-slate-600 dark:text-slate-300">{d.lead}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-2">
            {d.highlights.map((h) => (
              <span
                key={h}
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 py-1 text-sm text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Sparkles className="h-3.5 w-3.5 text-sky-500" />
                {h}
              </span>
            ))}
          </div>
          <div className="mx-auto mt-8 flex max-w-xl items-center gap-3 rounded-2xl border border-slate-200 bg-white p-2 pl-4 text-left shadow-sm dark:border-slate-700 dark:bg-slate-900">
            <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">
              {d.baseUrl}
            </span>
            <code className="min-w-0 flex-1 truncate font-mono text-sm text-slate-900 dark:text-slate-100">
              {PUBLIC_API_BASE_URL}
            </code>
            <CopyButton text={PUBLIC_API_BASE_URL} light />
          </div>
        </div>
      </section>

      <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[13rem_1fr] lg:px-8">
        {/* Table of contents */}
        <nav className="hidden lg:block">
          <div className="sticky top-28">
            <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase dark:text-slate-400">{d.toc}</p>
            <ul className="mt-3 space-y-1 border-l border-slate-200 dark:border-slate-800">
              {toc.map((t) => (
                <li key={t.id}>
                  <a
                    href={`#${t.id}`}
                    className="-ml-px block border-l-2 border-transparent py-1.5 pl-4 text-sm text-slate-600 hover:border-sky-500 hover:text-sky-700 dark:text-slate-400 dark:hover:text-sky-300"
                  >
                    {t.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </nav>

        <main className="min-w-0 space-y-14">
          {/* Interactive AI Agent for calling & testing APIs */}
          <ApiDocsAgent
            activeMode={agentMode}
            onModeChange={setAgentMode}
            lastTestRun={lastTestRun}
            onClearLastTestRun={() => setLastTestRun(null)}
            onApplySuggestion={handleApplySuggestion}
            pendingPrompt={pendingPrompt}
          />

          {/* Quick start */}
          <section id="quick-start" className="scroll-mt-28">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.quickTitle}</h2>
            <p className="mt-2 text-pretty text-slate-600 dark:text-slate-300">{d.quickText}</p>
            <div className="mt-5 space-y-4">
              <CodeBlock code={QUICK_REQUEST} label={d.quickRequest} />
              <CodeBlock code={QUICK_RESPONSE} label={d.quickResponse} />
            </div>
            <p className="mt-3 text-sm text-pretty text-slate-500 dark:text-slate-400">{d.quickPaging}</p>
          </section>

          <section id="group-ngsi-ld" className="scroll-mt-28">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.groups.ngsiLd}</h2>
            {renderEndpointList(NGSI_LD_ENDPOINTS)}
          </section>

          <section id="group-sensors" className="scroll-mt-28">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.groups.sensors}</h2>
            {renderEndpointList(SENSOR_ENDPOINTS)}
          </section>

          <section id="group-assets" className="scroll-mt-28">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.groups.assets}</h2>
            {renderEndpointList(ASSET_ENDPOINTS)}
          </section>

          <section id="group-incidents" className="scroll-mt-28">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.groups.incidents}</h2>
            {renderEndpointList(INCIDENT_ENDPOINTS)}
          </section>

          <section id="group-pddl" className="scroll-mt-28 space-y-4">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">{d.groups.license}</h2>
            <p className="text-pretty text-slate-600 dark:text-slate-300">{d.pddlSection.lead}</p>
            <CodeBlock code={PDDL_HEADERS_SAMPLE} label={d.pddlSection.headersTitle} />
            <p className="text-sm text-pretty text-slate-500 dark:text-slate-400">{d.pddlSection.note}</p>
            <CodeBlock code={SOSA_PYTHON_SAMPLE} label={d.pddlSection.pythonLabel} />
          </section>

          <section id="scope" className="grid scroll-mt-28 gap-4 md:grid-cols-2">
            <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 dark:border-amber-900 dark:bg-amber-950/40">
              <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300">
                <ShieldAlert size={18} />
                <h2 className="font-semibold">{d.internalTitle}</h2>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-pretty text-amber-900 dark:text-amber-200/90">
                {d.internalText}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
              <h2 className="font-semibold text-slate-900 dark:text-white">{d.scopeTitle}</h2>
              <ul className="mt-3 space-y-2 text-sm text-slate-600 dark:text-slate-300">
                {d.scope.map((item) => (
                  <li key={item} className="flex gap-2">
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                    {item}
                  </li>
                ))}
                <li className="flex gap-2">
                  <Check className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" />
                  <span>
                    {d.licenseLabel}{" "}
                    <a
                      href={LINKS.dataLicense}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-medium text-sky-700 hover:underline dark:text-sky-400"
                    >
                      PDDL 1.0
                    </a>
                  </span>
                </li>
              </ul>
              <a
                href={LINKS.repo}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-sm font-medium text-sky-700 hover:underline dark:text-sky-400"
              >
                {d.repoLink}
                <ExternalLink size={14} />
              </a>
            </div>
          </section>
        </main>
      </div>

      <Footer />
    </div>
  );
};

export default ApiDocsPage;
