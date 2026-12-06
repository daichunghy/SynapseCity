// SPDX-License-Identifier: Apache-2.0
// SPDX-FileCopyrightText: 2026 VKU.VIC
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  FlaskConical,
  Loader2,
  MessageSquare,
  Minimize2,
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
  mode: "call" | "test";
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
            className="my-2 overflow-x-auto rounded-lg bg-slate-950 p-2.5 font-mono text-xs leading-relaxed text-slate-100 ring-1 ring-slate-800"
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

export interface ApiCallAgentProps {
  onApplySuggestion: (suggestion: AgentCallSuggestion, autoRun: boolean) => void;
  onOpenTestPopup: () => void;
}

export function ApiCallAgent({ onApplySuggestion, onOpenTestPopup }: ApiCallAgentProps) {
  const { m, lang } = useI18n();
  const a = m.docs.agent;
  const aiStatus = useAiStatus();

  const [messages, setMessages] = useState<AgentMessage[]>([]);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length, isSending]);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || isSending) return;
    setMessages((prev) => [...prev, { id: `u-${Date.now()}`, role: "user", content: trimmed }]);
    setInput("");
    setIsSending(true);

    const reply = await askCityAiAgent({ prompt: trimmed, mode: "call", lang });
    setMessages((prev) => [
      ...prev,
      {
        id: `a-${Date.now()}`,
        role: "assistant",
        content: reply.text,
        suggestion: reply.suggestion,
        usedFallback: reply.usedFallback,
        model: reply.model,
      },
    ]);
    setIsSending(false);
  };

  const statusColor =
    aiStatus === "ready"
      ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
      : aiStatus === "degraded"
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
        : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300";

  return (
    <section
      id="api-agent"
      className="scroll-mt-28 rounded-2xl border border-sky-200 bg-white p-6 shadow-sm dark:border-sky-900/60 dark:bg-slate-900"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-700 dark:bg-sky-950 dark:text-sky-300">
            <Terminal size={13} />
            {a.tabs.call}
          </span>
          <h2 className="mt-2 text-2xl font-bold text-slate-900 dark:text-white">{a.callTitle}</h2>
          <p className="mt-1 text-sm text-pretty text-slate-600 dark:text-slate-300">{a.callSubtitle}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium ${statusColor}`}>
            <span className="h-2 w-2 rounded-full bg-current" />
            {a.status[aiStatus]}
          </span>
          <button
            type="button"
            onClick={onOpenTestPopup}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500"
          >
            <FlaskConical size={13} />
            {a.openTestPopup}
          </button>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        {a.callPrompts.map((q) => (
          <button
            key={q}
            type="button"
            disabled={isSending}
            onClick={() => void sendPrompt(q)}
            className="rounded-full border border-slate-200 bg-slate-50 px-3 py-1.5 text-left text-xs font-medium text-slate-700 transition hover:border-sky-300 hover:bg-sky-50 hover:text-sky-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300"
          >
            {q}
          </button>
        ))}
      </div>

      {messages.length > 0 && (
        <div className="mt-4 max-h-80 space-y-3 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
          {messages.map((msg) => {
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
                  className={`max-w-[92%] rounded-2xl px-4 py-3 ${
                    msg.role === "user"
                      ? "bg-sky-600 text-white"
                      : "border border-slate-200 bg-white text-slate-800 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100"
                  }`}
                >
                  {msg.role === "assistant" && (
                    <div className="mb-1.5 flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <Bot size={13} className="text-sky-500" />
                      <span className="font-semibold">{a.tabs.call}</span>
                      {msg.model && (
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] dark:bg-slate-800">
                          {msg.model}
                        </span>
                      )}
                    </div>
                  )}
                  {renderFormattedText(msg.content)}
                  {msg.usedFallback && (
                    <p className="mt-2 text-xs text-amber-600 dark:text-amber-400">{a.fallbackNotice}</p>
                  )}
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
                          className="inline-flex items-center gap-1.5 rounded-lg border border-sky-300 bg-white px-3 py-1.5 text-xs font-semibold text-sky-800 hover:bg-sky-50 dark:border-sky-800 dark:bg-slate-900 dark:text-sky-300"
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
          <div ref={endRef} />
        </div>
      )}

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
          placeholder={a.callPlaceholder}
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
  const { m, lang } = useI18n();
  const a = m.docs.agent;
  const aiStatus = useAiStatus();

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
    async (promptText: string) => {
      const trimmed = promptText.trim();
      if (!trimmed || isSending) return;
      setMessages((prev) => [...prev, { id: `tu-${Date.now()}`, role: "user", content: trimmed }]);
      setInput("");
      setIsSending(true);

      const reply = await askCityAiAgent({
        prompt: trimmed,
        mode: "test",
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
    [isSending, lang, lastTestRun, suiteResults]
  );

  useEffect(() => {
    if (!pendingPrompt) return;
    if (handledPromptIdRef.current === pendingPrompt.id) return;
    handledPromptIdRef.current = pendingPrompt.id;
    onOpenChange(true);
    void sendPrompt(pendingPrompt.text);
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
          aria-label={a.openTestPopup}
          className="group flex items-center gap-2.5 rounded-full bg-gradient-to-r from-emerald-600 to-sky-600 px-4 py-3 text-sm font-semibold text-white shadow-xl ring-4 ring-white/80 transition hover:scale-105 hover:shadow-2xl dark:ring-slate-900"
        >
          <span className="relative flex h-7 w-7 items-center justify-center rounded-full bg-white/20">
            <FlaskConical size={16} />
            <span
              className={`absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-emerald-600 ${
                aiStatus === "ready" ? "bg-lime-300" : "bg-amber-300"
              }`}
            />
          </span>
          <span>{a.testLauncher}</span>
          {lastTestRun && (
            <span className="rounded-full bg-white/20 px-2 py-0.5 font-mono text-[11px]">
              {lastTestRun.status || "ERR"}
            </span>
          )}
        </button>
      </div>
    );
  }

  const suitePassed = suiteResults.filter((r) => r.checks.every((c) => c.passed)).length;

  return (
    <aside
      aria-label={a.testPopupTitle}
      className="fixed right-5 bottom-5 z-50 flex h-[min(42rem,calc(100vh-5.5rem))] w-[min(27rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900"
    >
      {/* Popup Header */}
      <div className="flex items-center justify-between gap-2 bg-gradient-to-r from-emerald-600 to-sky-600 px-4 py-3 text-white">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/20">
            <FlaskConical size={17} />
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold">{a.testPopupTitle}</p>
            <p className="truncate text-[11px] text-emerald-50/90">
              {a.testPopupSubtitle} · {a.status[aiStatus]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onOpenChange(false)}
          title={a.closePopup}
          aria-label={a.closePopup}
          className="rounded-lg p-1.5 text-white/90 transition hover:bg-white/20 hover:text-white"
        >
          <Minimize2 size={16} />
        </button>
      </div>

      {/* Action Toolbar */}
      <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 bg-slate-50 px-3 py-2 dark:border-slate-800 dark:bg-slate-950">
        <button
          type="button"
          onClick={() => void runSmokeSuite()}
          disabled={isRunningSuite}
          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"
        >
          {isRunningSuite ? <Loader2 size={13} className="animate-spin" /> : <Play size={13} />}
          {isRunningSuite ? a.runningSuite : a.runSuite}
        </button>
      </div>

      {/* Attached last test run */}
      {lastTestRun && (
        <div className="flex items-center justify-between gap-2 border-b border-slate-200 bg-sky-50/70 px-3 py-1.5 text-xs dark:border-slate-800 dark:bg-sky-950/30">
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="shrink-0 font-semibold text-slate-600 dark:text-slate-300">Run:</span>
            <code className="truncate font-mono text-sky-700 dark:text-sky-300">
              {lastTestRun.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
            </code>
            <span
              className={`shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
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

      {/* Scrollable Body */}
      <div className="flex-1 space-y-3 overflow-y-auto p-3">
        {/* Smoke Suite compact results */}
        {suiteResults.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs dark:border-slate-800 dark:bg-slate-950">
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
                        : `Analyze the automated NGSI-LD suite results (${suitePassed}/${suiteResults.length} passed).`
                    )
                  }
                  disabled={isSending}
                  className="inline-flex items-center gap-1 rounded-md bg-slate-900 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-800 dark:bg-sky-600"
                >
                  <Sparkles size={11} />
                  {a.analyzeSuite}
                </button>
              )}
            </div>
            <div className="mt-2 space-y-1.5">
              {suiteResults.map((res) => {
                const ok = res.checks.every((c) => c.passed);
                return (
                  <div
                    key={res.endpointKey + res.timestamp}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 dark:border-slate-800 dark:bg-slate-900"
                  >
                    <div className="flex min-w-0 items-center gap-1.5">
                      {ok ? (
                        <CheckCircle2 size={13} className="shrink-0 text-emerald-500" />
                      ) : (
                        <XCircle size={13} className="shrink-0 text-rose-500" />
                      )}
                      <span className="truncate font-mono text-[11px] text-slate-800 dark:text-slate-200">
                        {res.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
                      </span>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <span className="font-mono text-[10px] text-slate-500">{res.status}</span>
                      <button
                        type="button"
                        onClick={() => onApplySuggestion({ endpointKey: res.endpointKey }, true)}
                        className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] font-medium text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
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

        {/* Quick Prompt Chips */}
        <div className="flex flex-wrap gap-1.5">
          {a.testPrompts.map((q) => (
            <button
              key={q}
              type="button"
              disabled={isSending}
              onClick={() => void sendPrompt(q)}
              className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-left text-[11px] font-medium text-slate-700 transition hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300"
            >
              {q}
            </button>
          ))}
        </div>

        {/* Messages */}
        {messages.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
            <MessageSquare size={20} className="mx-auto mb-1.5 text-emerald-500" />
            {a.testPlaceholder}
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
                  className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs ${
                    msg.role === "user"
                      ? "bg-emerald-600 text-white"
                      : "border border-slate-200 bg-slate-50 text-slate-800 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-100"
                  }`}
                >
                  {renderFormattedText(msg.content)}
                  {msg.usedFallback && (
                    <p className="mt-1.5 text-[11px] text-amber-600 dark:text-amber-400">
                      {a.fallbackNotice}
                    </p>
                  )}
                  {msg.suggestion && ep && previewReq && (
                    <div className="mt-2.5 rounded-xl border border-emerald-200 bg-white p-2.5 dark:border-emerald-900 dark:bg-slate-900">
                      <code className="block truncate font-mono text-[11px] text-slate-700 dark:text-slate-200">
                        {previewReq.displayUrl.replace(PUBLIC_API_BASE_URL, "")}
                      </code>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, false)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Wand2 size={11} />
                          {a.fillForm}
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySuggestion(msg.suggestion!, true)}
                          className="inline-flex items-center gap-1 rounded-md bg-emerald-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-emerald-500"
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
            <Loader2 size={14} className="animate-spin text-emerald-500" />
            <span>{a.sending}</span>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Footer Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void sendPrompt(input);
        }}
        className="flex items-center gap-2 border-t border-slate-200 bg-white p-3 dark:border-slate-800 dark:bg-slate-900"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={a.testPlaceholder}
          disabled={isSending}
          className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-900 placeholder-slate-400 focus:border-emerald-500 focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending}
          aria-label={a.send}
          className="inline-flex shrink-0 items-center justify-center rounded-xl bg-emerald-600 p-2.5 text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
        </button>
      </form>
    </aside>
  );
}
