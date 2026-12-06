// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  FlaskConical,
  Loader2,
  Play,
  Send,
  Sparkles,
  Terminal,
  Wand2,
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

interface AgentMessage {
  id: string;
  role: "user" | "assistant";
  mode: "call" | "test";
  content: string;
  suggestion?: AgentCallSuggestion | null;
  usedFallback?: boolean;
  model?: string;
}

export interface ApiDocsAgentProps {
  activeMode: "call" | "test";
  onModeChange: (mode: "call" | "test") => void;
  lastTestRun: ApiTestExecutionResult | null;
  onClearLastTestRun: () => void;
  onApplySuggestion: (suggestion: AgentCallSuggestion, autoRun: boolean) => void;
  pendingPrompt?: { id: number; mode: "call" | "test"; text: string } | null;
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
            className="my-2 overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs leading-relaxed text-slate-100 ring-1 ring-slate-800"
          >
            <code>{match[2].trim()}</code>
          </pre>
        );
      }
    }
    return (
      <div key={index} className="whitespace-pre-wrap text-sm leading-relaxed">
        {segment}
      </div>
    );
  });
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

export default function ApiDocsAgent({
  activeMode,
  onModeChange,
  lastTestRun,
  onClearLastTestRun,
  onApplySuggestion,
  pendingPrompt,
}: ApiDocsAgentProps) {
  const { m, lang } = useI18n();
  const a = m.docs.agent;

  const [aiStatus, setAiStatus] = useState<AiStatus>("checking");
  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);

  const [suiteResults, setSuiteResults] = useState<ApiTestExecutionResult[]>([]);
  const [isRunningSuite, setIsRunningSuite] = useState(false);

  const handledPromptIdRef = useRef<number | null>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let cancelled = false;
    const apiBase = getRuntimeApiV1Base();
    fetch(`${apiBase}/ai/status`, { method: "GET" })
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

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, isSending]);

  const sendPrompt = useCallback(
    async (promptText: string, modeOverride?: "call" | "test") => {
      const trimmed = promptText.trim();
      if (!trimmed || isSending) return;
      const mode = modeOverride ?? activeMode;

      const userMsg: AgentMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        mode,
        content: trimmed,
      };
      setMessages((prev) => [...prev, userMsg]);
      setInput("");
      setIsSending(true);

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
        suiteResults.length > 0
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
          'Answer strictly from the supplied public endpoints and test context. Include concise explanation and a curl snippet when useful. Whenever recommending a specific public endpoint call or test input, append EXACTLY ONE fenced ```api_call JSON block at the end: ```api_call\n{"endpointKey":"<key>","params":{"limit":"5"},"accept":"application/ld+json"}\n```',
      };

      const controller = new AbortController();
      const timer = window.setTimeout(() => controller.abort(), 25000);

      try {
        const res = await fetch(`${apiBase}/ai/chat`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            context: contextPayload,
          }),
        });
        window.clearTimeout(timer);

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as { message?: string; model?: string };
        const rawReply = String(data.message || "").trim();
        if (!rawReply) {
          throw new Error("Empty AI reply");
        }

        const parsedSuggestion =
          extractAgentCallSpec(rawReply) ??
          buildLocalFallbackSuggestion(trimmed, mode, lang, lastTestRun).suggestion ??
          null;
        const cleanReply = stripApiCallBlock(rawReply);

        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            mode,
            content: cleanReply || rawReply,
            suggestion: parsedSuggestion,
            model: data.model,
          },
        ]);
      } catch {
        window.clearTimeout(timer);
        const fallback = buildLocalFallbackSuggestion(trimmed, mode, lang, lastTestRun);
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-${Date.now()}`,
            role: "assistant",
            mode,
            content: fallback.text,
            suggestion: fallback.suggestion ?? null,
            usedFallback: true,
          },
        ]);
      } finally {
        setIsSending(false);
      }
    },
    [activeMode, isSending, lang, lastTestRun, suiteResults]
  );

  useEffect(() => {
    if (!pendingPrompt) return;
    if (handledPromptIdRef.current === pendingPrompt.id) return;
    handledPromptIdRef.current = pendingPrompt.id;
    onModeChange(pendingPrompt.mode);
    void sendPrompt(pendingPrompt.text, pendingPrompt.mode);
  }, [pendingPrompt, onModeChange, sendPrompt]);

  const runSmokeSuite = async () => {
    if (isRunningSuite) return;
    onModeChange("test");
    setIsRunningSuite(true);
    setSuiteResults([]);

    const collected: ApiTestExecutionResult[] = [];
    for (const tc of SMOKE_TEST_CASES) {
      const ep = ENDPOINT_BY_KEY[tc.endpointKey];
      if (!ep) continue;
      const baseInput = getDefaultInputState(ep);
      const mergedInput = {
        ...baseInput,
        params: { ...baseInput.params, ...(tc.params ?? {}) },
        accept: tc.accept ?? baseInput.accept,
      };
      const result = await executePublicApiTest(ep, mergedInput);
      collected.push(result);
      setSuiteResults([...collected]);
    }
    setIsRunningSuite(false);
  };

  const quickPrompts = activeMode === "call" ? a.callPrompts : a.testPrompts;
  const statusColor =
    aiStatus === "ready"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      : aiStatus === "degraded"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";

  const visibleMessages = messages.filter((msg) => msg.mode === activeMode);
  const suitePassedCount = suiteResults.filter((r) => r.checks.every((c) => c.passed)).length;

  return (
    <section
      id="api-agent"
      className="scroll-mt-28 rounded-2xl border border-sky-200 bg-white p-6 shadow-sm dark:border-sky-900/60 dark:bg-slate-900"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            <Sparkles size={13} />
            {a.badge}
          </span>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{a.title}</h2>
          <p className="mt-1 text-sm text-pretty text-slate-600 dark:text-slate-300">{a.subtitle}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusColor}`}>
          <span className="h-2 w-2 rounded-full bg-current" />
          {a.status[aiStatus]}
        </span>
      </div>

      {/* Mode Tabs */}
      <div className="mt-5 flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3 dark:border-slate-800">
        <button
          type="button"
          onClick={() => onModeChange("call")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeMode === "call"
              ? "bg-sky-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <Terminal size={15} />
          {a.tabs.call}
        </button>
        <button
          type="button"
          onClick={() => onModeChange("test")}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            activeMode === "test"
              ? "bg-emerald-600 text-white shadow-sm"
              : "bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
          }`}
        >
          <FlaskConical size={15} />
          {a.tabs.test}
        </button>

        {activeMode === "test" && (
          <button
            type="button"
            onClick={runSmokeSuite}
            disabled={isRunningSuite}
            className="ml-auto inline-flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 transition hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 dark:hover:bg-emerald-950"
          >
            {isRunningSuite ? <Loader2 size={14} className="animate-spin" /> : <Play size={14} />}
            {isRunningSuite ? a.runningSuite : a.runSuite}
          </button>
        )}
      </div>

      {/* Attached last test run */}
      {lastTestRun && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-slate-600 dark:text-slate-300">{a.lastRunBadge}</span>
            <code className="font-mono text-sky-700 dark:text-sky-300">
              {lastTestRun.method} {lastTestRun.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
            </code>
            <span
              className={`rounded px-1.5 py-0.5 font-mono font-semibold ${
                lastTestRun.ok
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  : "bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300"
              }`}
            >
              HTTP {lastTestRun.status || "ERR"} · {lastTestRun.durationMs}ms
            </span>
          </div>
          <button
            type="button"
            onClick={onClearLastTestRun}
            className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
          >
            <X size={13} />
            {a.clearLastRun}
          </button>
        </div>
      )}

      {/* Automated Smoke Suite results (Test tab) */}
      {activeMode === "test" && suiteResults.length > 0 && (
        <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">{a.suiteTitle}</span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                {suitePassedCount}/{suiteResults.length} {a.passed}
              </span>
            </div>
            {!isRunningSuite && (
              <button
                type="button"
                onClick={() =>
                  sendPrompt(
                    lang === "vi"
                      ? `Hãy phân tích kết quả bộ test tự động (${suitePassedCount}/${suiteResults.length} đạt) và gợi ý bước kiểm thử tiếp theo.`
                      : `Analyze the automated smoke suite results (${suitePassedCount}/${suiteResults.length} passed) and suggest follow-up tests.`,
                    "test"
                  )
                }
                disabled={isSending}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50 dark:bg-sky-600 dark:hover:bg-sky-500"
              >
                <Bot size={13} />
                {a.analyzeSuite}
              </button>
            )}
          </div>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {suiteResults.map((res) => {
              const allPassed = res.checks.every((c) => c.passed);
              return (
                <div
                  key={res.endpointKey + res.timestamp}
                  className="flex items-start justify-between gap-2 rounded-lg border border-slate-200 bg-white p-3 text-xs dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      {allPassed ? (
                        <CheckCircle2 size={14} className="shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle size={14} className="shrink-0 text-rose-500" />
                      )}
                      <span className="truncate font-mono font-semibold text-slate-900 dark:text-slate-100">
                        {res.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
                      </span>
                    </div>
                    <div className="mt-1.5 flex flex-wrap gap-1">
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[11px] text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        HTTP {res.status} · {res.durationMs}ms
                      </span>
                      {res.checks
                        .filter((c) => c.id !== "http")
                        .map((c) => (
                          <span
                            key={c.id}
                            title={c.detail}
                            className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
                              c.passed
                                ? "bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {m.docs.tester.checks[c.id]}
                          </span>
                        ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onApplySuggestion({ endpointKey: res.endpointKey }, true)}
                    className="shrink-0 rounded border border-slate-200 px-2 py-1 text-[11px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                  >
                    {m.docs.open}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Quick Prompts */}
      <div className="mt-4 flex flex-wrap gap-2">
        {quickPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => sendPrompt(q)}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300 dark:hover:border-sky-700 dark:hover:bg-sky-950"
          >
            {q}
          </button>
        ))}
      </div>

      {/* Chat Log */}
      {visibleMessages.length > 0 && (
        <div className="mt-4 max-h-96 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          {visibleMessages.map((msg) => {
            const ep = msg.suggestion ? ENDPOINT_BY_KEY[msg.suggestion.endpointKey] : undefined;
            const previewReq =
              ep && msg.suggestion
                ? buildEndpointRequest(ep, {
                    ...getDefaultInputState(ep),
                    params: {
                      ...getDefaultInputState(ep).params,
                      ...(msg.suggestion.params ?? {}),
                    },
                    accept: msg.suggestion.accept ?? getDefaultInputState(ep).accept,
                    body: msg.suggestion.body ?? getDefaultInputState(ep).body,
                  })
                : null;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${msg.role === "user" ? "items-end" : "items-start"}`}
              >
                <div
                  className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                    msg.role === "user"
                      ? "bg-sky-600 text-white"
                      : "border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Bot size={13} className="text-sky-500" />
                      <span className="font-semibold">
                        {msg.mode === "call" ? a.tabs.call : a.tabs.test}
                      </span>
                      {msg.model && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                          {msg.model}
                        </span>
                      )}
                    </div>
                  )}
                  {renderFormattedText(msg.content)}
                  {msg.usedFallback && (
                    <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">
                      {a.fallbackNotice}
                    </p>
                  )}

                  {/* Suggested Action Bar */}
                  {msg.suggestion && ep && previewReq && (
                    <div className="mt-3 rounded-xl border border-sky-200 bg-sky-50/70 p-3 dark:border-sky-900 dark:bg-sky-950/40">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded bg-sky-600 px-1.5 py-0.5 font-mono text-[11px] font-bold text-white">
                          {ep.method}
                        </span>
                        <code className="min-w-0 flex-1 truncate font-mono text-xs text-slate-800 dark:text-slate-200">
                          {previewReq.displayUrl}
                        </code>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, false)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300 dark:hover:bg-slate-800"
                        >
                          <Wand2 size={13} />
                          {a.fillForm}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, true)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500"
                        >
                          <Play size={13} />
                          {a.runNow}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {isSending && (
            <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <Loader2 size={14} className="animate-spin text-sky-500" />
              <span>{a.sending}</span>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>
      )}

      {/* Input form */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="mt-4 flex flex-col gap-2 sm:flex-row"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={activeMode === "call" ? a.callPlaceholder : a.testPlaceholder}
          disabled={isSending}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:ring-2 focus:ring-sky-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-sky-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSending ? <Loader2 size={15} className="animate-spin" /> : <Send size={15} />}
          {a.send}
        </button>
      </form>
    </section>
  );
}
