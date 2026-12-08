// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useProductCopy } from "../lib/product-copy";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowUp,
  CheckCircle2,
  CornerDownRight,
  Loader2,
  Play,
  Terminal,
  X,
  XCircle,
} from "lucide-react";
import { useI18n } from "../lib/i18n-context";
import {
  ALL_PUBLIC_ENDPOINTS,
  buildEndpointRequest,
  buildLocalFallbackSuggestion,
  ENDPOINT_BY_KEY,
  executePublicApiTest,
  extractAgentCallSpec,
  getDefaultInputState,
  getRuntimeApiV1Base,
  PUBLIC_API_BASE_URL,
  SMOKE_TEST_CASES,
  stripApiCallBlock,
  type AgentCallSuggestion,
  type ApiTestExecutionResult,
} from "../lib/publicApiCatalog";

type AiStatus = "checking" | "ready" | "degraded" | "unavailable";
type AssistantMode = "test" | "call";

interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  suggestion?: AgentCallSuggestion | null;
  usedFallback?: boolean;
  model?: string;
}

function useAiStatus(): AiStatus {
  const [aiStatus, setAiStatus] = useState<AiStatus>("checking");

  useEffect(() => {
    let cancelled = false;
    fetch(`${getRuntimeApiV1Base()}/ai/status`, { method: "GET" })
      .then(async (res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data = (await res.json()) as { status?: string };
        if (cancelled) return;
        const normalized = String(data.status || "").toLowerCase();
        setAiStatus(
          normalized === "ready"
            ? "ready"
            : normalized === "degraded"
              ? "degraded"
              : "unavailable"
        );
      })
      .catch(() => {
        if (!cancelled) setAiStatus("unavailable");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return aiStatus;
}

function buildCompactCatalogContext() {
  return ALL_PUBLIC_ENDPOINTS.map((ep) => ({
    key: ep.key,
    method: ep.method,
    path: ep.displayPath ?? ep.path,
    fixedQuery: ep.fixedQuery,
    params: ep.params?.map((p) => `${p.name} (${p.where}, sample=${p.defaultValue ?? ""})`) ?? [],
    defaultAccept: ep.defaultAccept ?? "application/json",
  }));
}

async function askCityAiAgent(args: {
  prompt: string;
  mode: AssistantMode;
  lang: "vi" | "en";
  lastTestRun?: ApiTestExecutionResult | null;
  suiteResults?: ApiTestExecutionResult[];
}): Promise<{
  text: string;
  suggestion: AgentCallSuggestion | null;
  usedFallback: boolean;
  model?: string;
}> {
  const { prompt, mode, lang, lastTestRun, suiteResults } = args;
  const apiBase = getRuntimeApiV1Base();
  const latestSummary = lastTestRun
    ? {
        endpointKey: lastTestRun.endpointKey,
        method: lastTestRun.method,
        url: lastTestRun.displayUrl,
        status: lastTestRun.status,
        durationMs: lastTestRun.durationMs,
        headers: lastTestRun.headers,
        checks: lastTestRun.checks,
        bodyPreview: lastTestRun.rawBody.slice(0, 1200),
      }
    : null;

  const suiteSummary =
    suiteResults && suiteResults.length > 0
      ? suiteResults.map((r) => ({
          endpointKey: r.endpointKey,
          status: r.status,
          durationMs: r.durationMs,
          checks: r.checks,
        }))
      : null;

  const contextPayload = {
    surface: "synapsecity_public_api_docs",
    agent_mode: mode === "call" ? "call_api_assistant" : "test_api_assistant",
    language: lang,
    public_api_base: PUBLIC_API_BASE_URL,
    endpoints: buildCompactCatalogContext(),
    latest_test_run: latestSummary,
    smoke_suite_summary: suiteSummary,
    response_format_instruction:
      'Answer strictly from the supplied public NGSI-LD endpoints and test context. Include concise explanation and a curl snippet when useful. Whenever recommending a specific public endpoint call or test input, append EXACTLY ONE fenced ```api_call JSON block at the end: ```api_call\n{"endpointKey":"<key>","params":{"limit":"5"},"accept":"application/ld+json"}\n```',
  };

  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), 25000);

  try {
    const res = await fetch(`${apiBase}/ai/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        message: prompt,
        context: contextPayload,
      }),
    });
    window.clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { message?: string; model?: string };
    const rawReply = String(data.message || "").trim();
    if (!rawReply) throw new Error("Empty AI reply");

    const parsedSuggestion =
      extractAgentCallSpec(rawReply) ??
      buildLocalFallbackSuggestion(prompt, mode, lang, lastTestRun).suggestion ??
      null;
    const cleanReply = stripApiCallBlock(rawReply);

    return {
      text: cleanReply || rawReply,
      suggestion: parsedSuggestion,
      usedFallback: false,
      model: data.model,
    };
  } catch {
    window.clearTimeout(timer);
    const fallback = buildLocalFallbackSuggestion(prompt, mode, lang, lastTestRun);
    return {
      text: fallback.text,
      suggestion: fallback.suggestion ?? null,
      usedFallback: true,
    };
  }
}

function renderFormattedText(content: string) {
  const segments = content.split(/(```[\s\S]*?```)/g);
  return segments.map((segment, index) => {
    if (segment.startsWith("```")) {
      const match = segment.match(/```([\w-]*)\n?([\s\S]*?)```/);
      if (match) {
        return (
          <pre
            key={index}
            className="my-2 overflow-x-auto rounded-md bg-slate-950 p-2 font-mono text-[11px] leading-relaxed text-slate-100 ring-1 ring-slate-800"
          >
            <code>{match[2].trim()}</code>
          </pre>
        );
      }
    }
    return (
      <div key={index} className="whitespace-pre-wrap text-xs leading-relaxed">
        {segment}
      </div>
    );
  });
}

export interface ApiTestChatbotPopupProps {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  lastTestRun: ApiTestExecutionResult | null;
  onClearLastTestRun: () => void;
  onApplySuggestion: (suggestion: AgentCallSuggestion, autoRun: boolean) => void;
  pendingPrompt?: { id: number; text: string } | null;
}

export function ApiTestChatbotPopup({
  isOpen,
  onOpenChange,
  lastTestRun,
  onClearLastTestRun,
  onApplySuggestion,
  pendingPrompt,
}: ApiTestChatbotPopupProps) {
  const uiCopy = useProductCopy();
  const { m, lang } = useI18n();
  const a = m.docs.agent;
  const aiStatus = useAiStatus();

  const [mode, setMode] = useState<AssistantMode>("test");
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [suiteResults, setSuiteResults] = useState<ApiTestExecutionResult[]>([]);
  const [isRunningSuite, setIsRunningSuite] = useState(false);

  const handledPromptIdRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [isOpen, messages.length, isSending]);

  const sendPrompt = useCallback(
    async (promptText: string, overrideMode?: AssistantMode) => {
      const trimmed = promptText.trim();
      if (!trimmed || isSending) return;
      const activeMode = overrideMode ?? mode;
      setMessages((prev) => [...prev, { id: `tu-${Date.now()}`, role: "user", content: trimmed }]);
      setInput("");
      setIsSending(true);

      const reply = await askCityAiAgent({
        prompt: trimmed,
        mode: activeMode,
        lang,
        lastTestRun,
        suiteResults,
      });

      setMessages((prev) => [
        ...prev,
        {
          id: `ta-${Date.now()}`,
          role: "assistant",
          content: reply.text,
          suggestion: reply.suggestion,
          usedFallback: reply.usedFallback,
          model: reply.model,
        },
      ]);
      setIsSending(false);
    },
    [isSending, lang, lastTestRun, mode, suiteResults]
  );

  useEffect(() => {
    if (!pendingPrompt) return;
    if (handledPromptIdRef.current === pendingPrompt.id) return;
    handledPromptIdRef.current = pendingPrompt.id;
    setMode("test");
    onOpenChange(true);
    void sendPrompt(pendingPrompt.text, "test");
  }, [pendingPrompt, onOpenChange, sendPrompt]);

  const runSmokeSuite = async () => {
    if (isRunningSuite) return;
    setIsRunningSuite(true);
    setSuiteResults([]);
    const collected: ApiTestExecutionResult[] = [];
    for (const tc of SMOKE_TEST_CASES) {
      const ep = ENDPOINT_BY_KEY[tc.endpointKey];
      if (!ep) continue;
      const baseInput = getDefaultInputState(ep);
      const res = await executePublicApiTest(ep, {
        ...baseInput,
        params: { ...baseInput.params, ...(tc.params ?? {}) },
        accept: tc.accept ?? baseInput.accept,
      });
      collected.push(res);
      setSuiteResults([...collected]);
    }
    setIsRunningSuite(false);
  };

  if (!isOpen) {
    return (
      <div className="fixed right-5 bottom-5 z-50">
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          title={a.openTestPopup}
          aria-label={a.openTestPopup}
          className="relative flex h-12 w-12 items-center justify-center rounded-full border border-slate-700 bg-slate-900 text-white shadow-lg transition hover:bg-slate-800 focus:ring-2 focus:ring-slate-400 focus:ring-offset-2 focus:outline-none dark:border-slate-600 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          <Terminal size={19} />
          {lastTestRun && (
            <span
              className={`absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white dark:border-slate-950 ${
                lastTestRun.ok ? "bg-emerald-500" : "bg-rose-500"
              }`}
            />
          )}
        </button>
      </div>
    );
  }

  const suitePassed = suiteResults.filter((r) => r.checks.every((c) => c.passed)).length;
  const quickPrompts = mode === "call" ? a.callPrompts : a.testPrompts;
  const activePlaceholder = mode === "call" ? a.callPlaceholder : a.testPlaceholder;

  return (
    <aside
      aria-label={a.testPopupTitle}
      className="fixed right-5 bottom-5 z-50 flex h-[min(38rem,calc(100vh-5rem))] w-[min(25rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl dark:border-slate-800 dark:bg-slate-950"
    >
      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-white px-3.5 py-2.5 dark:border-slate-800 dark:bg-slate-950">
        <div className="flex min-w-0 items-center gap-2">
          <Terminal size={15} className="shrink-0 text-slate-600 dark:text-slate-300" />
          <span className="truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
            {a.testPopupTitle}
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                aiStatus === "ready"
                  ? "bg-emerald-500"
                  : aiStatus === "degraded"
                    ? "bg-amber-500"
                    : "bg-slate-400"
              }`}
            />
            {a.status[aiStatus]}
          </span>
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          title={a.closePopup}
          aria-label={a.closePopup}
          className="rounded-md p-1 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
        >
          <X size={16} />
        </button>
      </div>

      <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/80 px-3 py-2 dark:border-slate-800 dark:bg-slate-900/60">
        <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 dark:bg-slate-800">
          <button
            type="button"
            onClick={() => setMode("test")}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              mode === "test"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {a.tabs.test}
          </button>
          <button
            type="button"
            onClick={() => setMode("call")}
            className={`rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
              mode === "call"
                ? "bg-white text-slate-900 shadow-xs dark:bg-slate-950 dark:text-white"
                : "text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200"
            }`}
          >
            {a.tabs.call}
          </button>
        </div>

        {mode === "test" && (
          <button
            type="button"
            onClick={() => void runSmokeSuite()}
            disabled={isRunningSuite}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 transition hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-200 dark:hover:bg-slate-800"
          >
            {isRunningSuite ? <Loader2 size={12} className="animate-spin" /> : <Play size={11} />}
            {isRunningSuite ? a.runningSuite : a.runSuite}
          </button>
        )}
      </div>

      {lastTestRun && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-slate-50 px-3 py-1.5 text-[11px] dark:border-slate-800 dark:bg-slate-900">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 font-medium text-slate-500 dark:text-slate-400">{uiCopy("Run:")}</span>
            <code className="truncate font-mono text-slate-800 dark:text-slate-200">
              {lastTestRun.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
            </code>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                lastTestRun.ok
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
              }`}
            >
              {lastTestRun.status || "ERR"}
            </span>
          </div>
          <button
            type="button"
            onClick={onClearLastTestRun}
            aria-label={a.clearLastRun}
            className="shrink-0 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
          >
            <X size={13} />
          </button>
        </div>
      )}

      <div className="flex-1 space-y-2.5 overflow-y-auto p-3">
        {mode === "test" && suiteResults.length > 0 && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-900">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                {suitePassed}/{suiteResults.length} {a.passed}
              </span>
              {!isRunningSuite && (
                <button
                  type="button"
                  onClick={() =>
                    void sendPrompt(
                      lang === "vi"
                        ? `Phân tích kết quả bộ test NGSI-LD tự động (${suitePassed}/${suiteResults.length} đạt).`
                        : `Analyze the automated NGSI-LD suite results (${suitePassed}/${suiteResults.length} passed).`,
                      "test"
                    )
                  }
                  disabled={isSending}
                  className="rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  {a.analyzeSuite}
                </button>
              )}
            </div>
            <div className="mt-2 space-y-1">
              {suiteResults.map((res) => {
                const ok = res.checks.every((c) => c.passed);
                return (
                  <div
                    key={res.endpointKey + res.timestamp}
                    className="flex items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-2 py-1 dark:border-slate-800 dark:bg-slate-950"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {ok ? (
                        <CheckCircle2 size={12} className="shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle size={12} className="shrink-0 text-rose-600" />
                      )}
                      <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                        {res.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="font-mono text-[10px] text-slate-500">{res.status}</span>
                      <button
                        type="button"
                        onClick={() => onApplySuggestion({ endpointKey: res.endpointKey }, true)}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        {m.docs.open}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {messages.length === 0 ? (
          <div className="space-y-1.5">
            {quickPrompts.map((q) => (
              <button
                key={q}
                type="button"
                disabled={isSending}
                onClick={() => void sendPrompt(q)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs text-slate-700 transition hover:border-slate-400 hover:text-slate-950 disabled:opacity-50 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600 dark:hover:text-white"
              >
                {q}
              </button>
            ))}
          </div>
        ) : (
          messages.map((msg) => {
            const ep = msg.suggestion ? ENDPOINT_BY_KEY[msg.suggestion.endpointKey] : undefined;
            const previewReq =
              ep && msg.suggestion
                ? buildEndpointRequest(ep, {
                    ...getDefaultInputState(ep),
                    params: { ...getDefaultInputState(ep).params, ...(msg.suggestion.params ?? {}) },
                    accept: msg.suggestion.accept ?? getDefaultInputState(ep).accept,
                    body: getDefaultInputState(ep).body,
                  })
                : null;
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-lg px-3 py-2 text-xs ${
                    msg.role === "user"
                      ? "bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900"
                      : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  {renderFormattedText(msg.content)}
                  {msg.usedFallback && (
                    <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                      {a.fallbackNotice}
                    </p>
                  )}
                  {msg.suggestion && ep && previewReq && (
                    <div className="mt-2 rounded-md border border-slate-200 bg-white p-2 dark:border-slate-700 dark:bg-slate-950">
                      <code className="block truncate font-mono text-[11px] text-slate-700 dark:text-slate-200">
                        {previewReq.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
                      </code>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, false)}
                          className="inline-flex items-center gap-1 rounded border border-slate-300 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <CornerDownRight size={11} />
                          {a.fillForm}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, true)}
                          className="inline-flex items-center gap-1 rounded bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                        >
                          <Play size={11} />
                          {a.runNow}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isSending && (
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Loader2 size={13} className="animate-spin" />
            <span>{a.sending}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-2.5 dark:border-slate-800 dark:bg-slate-950"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={activePlaceholder}
          disabled={isSending}
          className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder-slate-400 focus:border-slate-500 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          aria-label={a.send}
          className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-900 text-white transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
        >
          {isSending ? <Loader2 size={14} className="animate-spin" /> : <ArrowUp size={14} />}
        </button>
      </form>
    </aside>
  );
}
