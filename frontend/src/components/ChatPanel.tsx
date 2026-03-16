import { useEffect, useMemo, useRef, useState } from "react";
import { Send } from "lucide-react";

import { Button } from "./ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Input } from "./ui/input";
import { ScrollArea } from "./ui/scroll-area";
import { authFetch } from "../lib/auth";
import { formatDateTime } from "../lib/datetime";
import { ChatHistoryMessage, ChatSession, Insight, Visualization } from "../lib/insights";

type ChatResponse = {
  sessionId: string;
  reply: string;
  source: string;
  cubeQuery?: Record<string, unknown>;
  visualization?: Visualization;
};

function isValidReply(value: unknown): value is string {
  if (typeof value !== "string") return false;
  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 && !["undefined", "null", "none", "[object object]"].includes(normalized);
}

const initialMessages: ChatHistoryMessage[] = [
  {
    role: "assistant",
    content: "Hi! Ask about revenue, profit, customers, or churn and I’ll generate a chart from the finance dataset.",
  },
];

export function ChatPanel({
  activeSession,
  onSessionUpdate,
  onNewInsight,
  onAuthError,
}: {
  activeSession?: ChatSession;
  onSessionUpdate: (session: ChatSession) => void;
  onNewInsight: (insight: Insight) => void;
  onAuthError?: () => void;
}) {
  const [messages, setMessages] = useState<ChatHistoryMessage[]>(initialMessages);
  const [input, setInput] = useState("");
  const [isSending, setIsSending] = useState(false);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (activeSession) {
      setMessages(activeSession.messages.length ? activeSession.messages : initialMessages);
      return;
    }
    setMessages(initialMessages);
  }, [activeSession]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const canSend = useMemo(() => input.trim().length > 0 && !isSending, [input, isSending]);

  async function send() {
    if (!canSend) return;
    const text = input.trim();
    const activeSessionSnapshot = activeSession;
    const baseMessages = activeSessionSnapshot?.messages.length ? activeSessionSnapshot.messages : initialMessages;
    const currentSessionId = activeSessionSnapshot?.sessionId ?? null;
    setInput("");
    setIsSending(true);
    setMessages((current) => [...current, { role: "user", content: text }]);

    try {
      const res = await authFetch("/api/chat/", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: text, sessionId: currentSessionId ?? undefined }),
      });
      if (res.status === 401) {
        onAuthError?.();
        throw new Error("Session expired. Please sign in again.");
      }
      if (!res.ok) throw new Error(`Chat request failed (${res.status})`);

      const data = (await res.json()) as ChatResponse;
      const reply = isValidReply(data.reply)
        ? data.reply
        : "I could not generate a valid response. Please try a more specific finance question.";
      const now = new Date().toISOString();
      const nextMessages = [
        ...baseMessages,
        { role: "user" as const, content: text, createdAt: now },
        { role: "assistant" as const, content: reply, createdAt: now },
      ];

      setMessages(nextMessages);

      const nextSession: ChatSession = {
        sessionId: data.sessionId,
        title: activeSessionSnapshot?.title ?? text,
        updatedAt: now,
        source: data.source,
        messages: nextMessages,
        cubeQuery: data.cubeQuery,
        visualization: data.visualization,
      };

      onSessionUpdate(nextSession);
      onNewInsight({
        sessionId: data.sessionId,
        prompt: text,
        reply,
        cubeQuery: data.cubeQuery,
        visualization: data.visualization,
        createdAt: nextSession.updatedAt,
      });
    } catch (err) {
      setMessages((current) => [...current, { role: "assistant", content: `Error: ${String(err)}` }]);
    } finally {
      setIsSending(false);
    }
  }

  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden border-slate-200 shadow-sm">
      <CardHeader className="shrink-0">
        <CardTitle>AI Chat</CardTitle>
      </CardHeader>
      <CardContent className="flex min-h-0 flex-1 flex-col gap-3">
        <ScrollArea className="min-h-0 flex-1 rounded-xl border border-slate-200 bg-white p-4">
          <div className="space-y-3">
            {messages.map((message, index) => (
              <div
                key={`${message.role}-${index}`}
                className={
                  message.role === "user"
                    ? "ml-auto max-w-[85%] rounded-2xl bg-slate-900 px-4 py-3 text-sm text-white shadow-sm"
                    : "mr-auto max-w-[85%] rounded-2xl bg-slate-100 px-4 py-3 text-sm text-slate-900"
                }
              >
                <div>{message.content}</div>
                {message.createdAt ? (
                  <div className={`mt-2 text-[11px] ${message.role === "user" ? "text-slate-300" : "text-slate-500"}`}>
                    {formatDateTime(message.createdAt)}
                  </div>
                ) : null}
              </div>
            ))}
            <div ref={bottomRef} />
          </div>
        </ScrollArea>

        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            void send();
          }}
        >
          <Input
            value={input}
            placeholder="e.g. Show revenue trend for the last 12 months"
            aria-label="Ask a finance question"
            onChange={(event) => setInput(event.target.value)}
          />
          <Button type="submit" disabled={!canSend} size="icon" aria-label="Send">
            <Send className="h-4 w-4" />
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
