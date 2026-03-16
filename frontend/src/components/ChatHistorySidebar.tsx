import { MessageSquareText, Trash2 } from "lucide-react";

import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { ScrollArea } from "./ui/scroll-area";
import { ChatSession } from "../lib/insights";
import { formatDateTime } from "../lib/datetime";

export function ChatHistorySidebar({
  sessions,
  activeSessionId,
  onSelect,
  onDelete,
  isDeletingSessionId,
}: {
  sessions: ChatSession[];
  activeSessionId?: string;
  onSelect: (session: ChatSession) => void;
  onDelete: (session: ChatSession) => void;
  isDeletingSessionId?: string | null;
}) {
  return (
    <Card className="flex h-full min-h-0 flex-col overflow-hidden border-slate-200 shadow-sm">
      <CardHeader className="shrink-0">
        <div className="flex items-center gap-2">
          <MessageSquareText className="h-4 w-4" />
          <CardTitle className="text-base">Past Chats</CardTitle>
        </div>
      </CardHeader>
      <CardContent className="min-h-0 flex-1 px-0">
        {!sessions.length ? (
          <div className="px-6 text-sm text-slate-500">Your previous conversations will appear here.</div>
        ) : (
          <ScrollArea className="h-full min-h-0">
            <div className="space-y-2 px-3 pb-3">
              {sessions.map((session) => {
                const lastAssistantMessage = [...session.messages].reverse().find((message) => message.role === "assistant");
                const active = session.sessionId === activeSessionId;
                return (
                  <div
                    key={session.sessionId}
                    className={`rounded-xl border transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                        : "border-slate-200 bg-white text-slate-900 hover:border-slate-300 hover:bg-slate-50"
                    }`}
                  >
                    <div className="flex items-start gap-2 px-4 py-3">
                      <button
                        type="button"
                        onClick={() => onSelect(session)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div
                          className="overflow-hidden break-words text-sm font-medium leading-5"
                          style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                          }}
                        >
                          {session.title}
                        </div>
                        <div
                          className={`mt-1 overflow-hidden break-words pr-1 text-xs leading-5 ${active ? "text-slate-200" : "text-slate-500"}`}
                          style={{
                            display: "-webkit-box",
                            WebkitLineClamp: 2,
                            WebkitBoxOrient: "vertical",
                          }}
                        >
                          {lastAssistantMessage?.content ?? "No assistant response saved."}
                        </div>
                        <div className={`mt-2 text-[11px] ${active ? "text-slate-300" : "text-slate-400"}`}>
                          {formatDateTime(session.updatedAt)}
                        </div>
                      </button>
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        className={`h-8 w-8 shrink-0 ${active ? "border-slate-700 bg-slate-800 text-white hover:bg-slate-700" : ""}`}
                        aria-label={`Delete ${session.title}`}
                        disabled={isDeletingSessionId === session.sessionId}
                        onClick={() => onDelete(session)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          </ScrollArea>
        )}
      </CardContent>
    </Card>
  );
}
