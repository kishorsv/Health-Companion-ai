import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useCallback, useEffect, useRef, useState } from "react";
import { Send, Sparkles, Plus, Trash2, Mic, MicOff, Square } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { AppShell } from "@/components/AppShell";
import { MarkdownAnswer } from "@/components/MarkdownAnswer";
import { SafetyNotice } from "@/components/Disclaimer";
import { supabase } from "@/integrations/supabase/client";
import { useVoiceInput } from "@/hooks/useVoiceInput";
import { MODE_META, RESPONSE_MODES, isResponseMode, type ResponseMode } from "@/lib/response-modes";
import {
  listConversations,
  getMessages,
  deleteConversation,
  type ChatTurn,
} from "@/lib/health.functions";

const searchSchema = z.object({
  conversation: z.string().uuid().optional(),
  prompt: z.string().max(400).optional(),
});

export const Route = createFileRoute("/_authenticated/chat")({
  validateSearch: searchSchema,
  head: () => ({
    meta: [
      { title: "AI health chat — AQENIX Health" },
      {
        name: "description",
        content: "Ask health questions and get plain-language explanations with questions for your doctor.",
      },
      { property: "og:title", content: "AI health chat — AQENIX Health" },
      { property: "og:description", content: "A safety-guarded AI assistant for understanding health information." },
    ],
  }),
  component: ChatPage,
});

const STARTERS = [
  "What is HbA1c?",
  "What questions should I ask my doctor at a general check-up?",
  "How can I improve my sleep routine?",
  "What does LDL cholesterol mean?",
];

const MODE_STORAGE_KEY = "aqenix.chat.mode";

function ChatPage() {
  const search = Route.useSearch();
  const navigate = useNavigate({ from: "/chat" });
  const queryClient = useQueryClient();
  const bottomRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  const fetchConversations = useServerFn(listConversations);
  const fetchMessages = useServerFn(getMessages);
  const removeConversation = useServerFn(deleteConversation);

  const [draft, setDraft] = useState(search.prompt ?? "");
  const [mode, setMode] = useState<ResponseMode>("simple");
  const [streaming, setStreaming] = useState(false);
  const [streamText, setStreamText] = useState("");
  const [streamSafety, setStreamSafety] = useState("general");
  const [pendingUser, setPendingUser] = useState<string | null>(null);
  const conversationId = search.conversation ?? null;

  useEffect(() => {
    const stored = window.localStorage.getItem(MODE_STORAGE_KEY);
    if (isResponseMode(stored)) setMode(stored);
  }, []);

  function changeMode(next: ResponseMode) {
    setMode(next);
    window.localStorage.setItem(MODE_STORAGE_KEY, next);
  }

  const conversations = useQuery({ queryKey: ["conversations"], queryFn: () => fetchConversations() });

  const messages = useQuery({
    queryKey: ["messages", conversationId],
    queryFn: () => fetchMessages({ data: { conversationId: conversationId! } }),
    enabled: !!conversationId,
  });

  const del = useMutation({
    mutationFn: (id: string) => removeConversation({ data: { conversationId: id } }),
    onSuccess: async () => {
      queryClient.invalidateQueries({ queryKey: ["conversations"] });
      await navigate({ search: {} as any, replace: true });
    },
  });

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.data, streamText, pendingUser]);

  const submit = useCallback(
    async (text: string) => {
      const content = text.trim();
      if (!content || streaming) return;

      setDraft("");
      setPendingUser(content);
      setStreamText("");
      setStreamSafety("general");
      setStreaming(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData.session?.access_token;
        if (!token) throw new Error("Your session expired. Please sign in again.");

        const response = await fetch("/api/chat", {
          method: "POST",
          signal: controller.signal,
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
          body: JSON.stringify({ conversationId, content, mode }),
        });

        if (!response.ok || !response.body) {
          throw new Error(await response.text().catch(() => "The AI service is unavailable."));
        }

        const reader = response.body.getReader();
        const decoder = new TextDecoder();
        let buffer = "";
        let newConversationId = conversationId;
        let answer = "";
        let failed: string | null = null;

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          buffer += decoder.decode(value, { stream: true });
          let index: number;
          while ((index = buffer.indexOf("\n")) !== -1) {
            const raw = buffer.slice(0, index).trim();
            buffer = buffer.slice(index + 1);
            if (!raw) continue;
            const event = JSON.parse(raw) as {
              type: string;
              text?: string;
              conversationId?: string;
              safety?: string;
              message?: string;
            };
            if (event.type === "meta") {
              newConversationId = event.conversationId ?? newConversationId;
              if (event.safety) setStreamSafety(event.safety);
            } else if (event.type === "delta" && event.text) {
              answer += event.text;
              setStreamText(answer);
            } else if (event.type === "replace" && event.text) {
              answer = event.text;
              setStreamText(answer);
            } else if (event.type === "done") {
              if (event.safety) setStreamSafety(event.safety);
            } else if (event.type === "error") {
              failed = event.message ?? "The AI service is temporarily unavailable.";
            }
          }
        }

        if (failed) toast.error(failed);

        queryClient.invalidateQueries({ queryKey: ["conversations"] });
        if (newConversationId && newConversationId !== conversationId) {
          await navigate({ search: { conversation: newConversationId } as any, replace: true });
        }
        await queryClient.invalidateQueries({ queryKey: ["messages", newConversationId] });
      } catch (error) {
        if ((error as Error)?.name === "AbortError") {
          toast.info("Response stopped.");
          queryClient.invalidateQueries({ queryKey: ["messages", conversationId] });
        } else {
          toast.error(
            error instanceof Error ? error.message : "The AI service is temporarily unavailable.",
          );
        }
      } finally {
        abortRef.current = null;
        setStreaming(false);
        setStreamText("");
        setPendingUser(null);
      }
    },
    [conversationId, mode, navigate, queryClient, streaming],
  );

  const voice = useVoiceInput({
    onFinal: (text) => setDraft((current) => (current ? `${current} ${text}` : text)),
  });

  function toggleVoice() {
    if (voice.listening) {
      voice.stop();
      return;
    }
    const result = voice.start();
    if (!result.ok) toast.error(result.error);
  }

  const turns: ChatTurn[] = messages.data ?? [];

  return (
    <AppShell>
      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <aside className="hidden lg:block">
          <button
            onClick={() => navigate({ search: {} as any })}
            className="mb-3 flex w-full items-center gap-2 rounded-lg bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:bg-primary/90"
          >
            <Plus className="size-4" />
            New conversation
          </button>
          <div className="space-y-1">
            {conversations.data?.map((c) => (
              <div
                key={c.id}
                className={`group flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm ${
                  c.id === conversationId ? "bg-secondary text-secondary-foreground" : "hover:bg-muted"
                }`}
              >
                <button
                  onClick={() => navigate({ search: { conversation: c.id } as any })}
                  className="line-clamp-1 flex-1 text-left"
                >
                  {c.title}
                </button>
                <button
                  onClick={() => del.mutate(c.id)}
                  aria-label="Delete conversation"
                  className="opacity-0 transition-opacity group-hover:opacity-100"
                >
                  <Trash2 className="size-3.5 text-muted-foreground hover:text-destructive" />
                </button>
              </div>
            ))}
          </div>
        </aside>

        <section className="surface flex min-h-[70vh] flex-col overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-3 py-2">
            <div
              role="radiogroup"
              aria-label="Explanation style"
              className="flex flex-wrap items-center gap-1"
            >
              {RESPONSE_MODES.map((m) => (
                <button
                  key={m}
                  role="radio"
                  aria-checked={mode === m}
                  onClick={() => changeMode(m)}
                  className={`rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                    mode === m
                      ? "bg-primary text-primary-foreground"
                      : "border border-border bg-card text-muted-foreground hover:bg-muted"
                  }`}
                >
                  {MODE_META[m].label}
                </button>
              ))}
            </div>
            <p className="text-xs text-muted-foreground">{MODE_META[mode].hint}</p>
          </div>

          <div className="flex-1 space-y-4 overflow-y-auto p-4">
            {!conversationId && (
              <div className="rounded-xl border border-border bg-muted/40 p-4">
                <p className="flex items-center gap-2 text-sm font-medium">
                  <Sparkles className="size-4 text-primary" />
                  What would you like help understanding?
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {STARTERS.map((s) => (
                    <button
                      key={s}
                      onClick={() => submit(s)}
                      className="rounded-full border border-border bg-card px-3 py-1.5 text-xs transition-colors hover:bg-muted"
                    >
                      {s}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {turns.map((turn) =>
              turn.role === "user" ? (
                <div key={turn.id} className="flex justify-end">
                  <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 text-sm text-primary-foreground">
                    {turn.content}
                  </p>
                </div>
              ) : (
                <div key={turn.id} className="max-w-[92%]">
                  <div className="rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3">
                    <MarkdownAnswer>{turn.content}</MarkdownAnswer>
                    <SafetyNotice level={turn.safety_level} />
                  </div>
                </div>
              ),
            )}

            {pendingUser && (
              <div className="flex justify-end">
                <p className="max-w-[80%] rounded-2xl rounded-br-sm bg-primary/80 px-4 py-2.5 text-sm text-primary-foreground">
                  {pendingUser}
                </p>
              </div>
            )}

            {streaming && (
              <div className="max-w-[92%]">
                <div className="rounded-2xl rounded-bl-sm border border-border bg-card px-4 py-3">
                  {streamText ? (
                    <>
                      <MarkdownAnswer>{streamText}</MarkdownAnswer>
                      <SafetyNotice level={streamSafety} />
                    </>
                  ) : (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <span className="size-2 animate-pulse rounded-full bg-primary" />
                      Thinking through this carefully…
                    </p>
                  )}
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit(draft);
            }}
            className="border-t border-border bg-card p-3"
          >
            {voice.listening && (
              <p className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
                <span className="size-2 animate-pulse rounded-full bg-destructive" />
                Listening… {voice.interim}
              </p>
            )}
            <div className="flex items-end gap-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    void submit(draft);
                  }
                }}
                rows={2}
                placeholder="Type your question, or use the microphone…"
                className="max-h-40 flex-1 resize-none rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/25"
              />
              <button
                type="button"
                onClick={toggleVoice}
                disabled={!voice.supported}
                title={voice.supported ? "Voice input" : "Voice input is not supported in this browser"}
                aria-label={voice.listening ? "Stop voice input" : "Start voice input"}
                aria-pressed={voice.listening}
                className={`grid size-10 place-items-center rounded-lg border transition-colors disabled:opacity-40 ${
                  voice.listening
                    ? "border-destructive bg-destructive/10 text-destructive"
                    : "border-border bg-card text-muted-foreground hover:bg-muted"
                }`}
              >
                {voice.supported ? <Mic className="size-4" /> : <MicOff className="size-4" />}
              </button>
              {streaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Stop response"
                  className="grid size-10 place-items-center rounded-lg border border-border bg-card text-muted-foreground transition-colors hover:bg-muted"
                >
                  <Square className="size-4" />
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!draft.trim()}
                  className="grid size-10 place-items-center rounded-lg bg-primary text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-50"
                  aria-label="Send"
                >
                  <Send className="size-4" />
                </button>
              )}
            </div>
          </form>
        </section>
      </div>
    </AppShell>
  );
}
