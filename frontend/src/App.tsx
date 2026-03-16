import { useEffect, useMemo, useState } from "react";
import cubejs from "@cubejs-client/core";
import { CubeProvider } from "@cubejs-client/react";
import { PanelLeftClose, PanelLeftOpen, Plus } from "lucide-react";

import { ChartPanel } from "./components/ChartPanel";
import { ChatHistorySidebar } from "./components/ChatHistorySidebar";
import { ChatPanel } from "./components/ChatPanel";
import { LoginPage } from "./components/LoginPage";
import { Button } from "./components/ui/button";
import { authFetch, clearTokens, getAccessToken } from "./lib/auth";
import { ChatSession, Insight } from "./lib/insights";

type HistorySessionResponse = {
  sessionId: string;
  title: string;
  updatedAt: string;
  source: string;
  cubeQuery?: Record<string, unknown>;
  visualization?: Insight["visualization"];
  messages: { role: "user" | "assistant"; content: string; createdAt: string }[];
};

function mapHistorySession(session: HistorySessionResponse): ChatSession {
  return {
    sessionId: session.sessionId,
    title: session.title,
    updatedAt: session.updatedAt,
    source: session.source,
    cubeQuery: session.cubeQuery,
    visualization: session.visualization,
    messages: session.messages,
  };
}

export function App() {
  const [authVersion, setAuthVersion] = useState(0);
  const [cubeToken, setCubeToken] = useState<string | null>(null);
  const [bootError, setBootError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null);
  const [selectedInsight, setSelectedInsight] = useState<Insight | undefined>();
  const [isSidebarVisible, setIsSidebarVisible] = useState(true);
  const [deletingSessionId, setDeletingSessionId] = useState<string | null>(null);
  const isAuthed = Boolean(getAccessToken());

  useEffect(() => {
    let cancelled = false;

    async function load() {
      try {
        setBootError(null);
        setActionError(null);
        setCubeToken(null);
        setSessions([]);
        setActiveSessionId(null);
        setSelectedInsight(undefined);

        if (!getAccessToken()) return;

        const [tokenResponse, historyResponse] = await Promise.all([
          authFetch("/api/cube-token/"),
          authFetch("/api/plot-history/"),
        ]);

        if (tokenResponse.status === 401 || historyResponse.status === 401) {
          clearTokens();
          if (!cancelled) setAuthVersion((value) => value + 1);
          return;
        }
        if (!tokenResponse.ok) throw new Error(`Token request failed (${tokenResponse.status})`);
        if (!historyResponse.ok) throw new Error(`History request failed (${historyResponse.status})`);

        const tokenData = (await tokenResponse.json()) as { token: string };
        const historyData = (await historyResponse.json()) as HistorySessionResponse[];
        const mappedSessions = historyData.map(mapHistorySession);
        const firstSession = mappedSessions[0];

        if (!cancelled) {
          setCubeToken(tokenData.token);
          setSessions(mappedSessions);
          setActiveSessionId(firstSession?.sessionId ?? null);
          if (firstSession?.cubeQuery && firstSession?.visualization) {
            setSelectedInsight({
              sessionId: firstSession.sessionId,
              cubeQuery: firstSession.cubeQuery,
              visualization: firstSession.visualization,
              createdAt: firstSession.updatedAt,
            });
          }
        }
      } catch (error) {
        if (!cancelled) setBootError(String(error));
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [authVersion]);

  const cubeApi = useMemo(() => {
    if (!cubeToken) return null;
    return cubejs(cubeToken, { apiUrl: "/cubejs-api/v1" });
  }, [cubeToken]);

  const activeSession = useMemo(
    () => sessions.find((session) => session.sessionId === activeSessionId),
    [sessions, activeSessionId],
  );

  const handleSessionUpdate = (nextSession: ChatSession) => {
    setSessions((current) => {
      const remaining = current.filter((session) => session.sessionId !== nextSession.sessionId);
      return [nextSession, ...remaining];
    });
    setActiveSessionId(nextSession.sessionId);
  };

  const handleNewInsight = (insight: Insight) => {
    if (!insight.cubeQuery || !insight.visualization) {
      setSelectedInsight(undefined);
      return;
    }

    setSelectedInsight(insight);
  };

  const handleSelectSession = (session: ChatSession) => {
    setActiveSessionId(session.sessionId);
    if (!session.cubeQuery || !session.visualization) {
      setSelectedInsight(undefined);
      return;
    }

    setSelectedInsight({
      sessionId: session.sessionId,
      cubeQuery: session.cubeQuery,
      visualization: session.visualization,
      createdAt: session.updatedAt,
    });
  };

  const handleLogout = () => {
    clearTokens();
    setSessions([]);
    setActiveSessionId(null);
    setSelectedInsight(undefined);
    setAuthVersion((value) => value + 1);
  };

  const handleNewChat = () => {
    setActiveSessionId(null);
    setSelectedInsight(undefined);
  };

  const handleDeleteSession = async (session: ChatSession) => {
    if (!window.confirm(`Delete "${session.title}"?`)) return;

    setDeletingSessionId(session.sessionId);
    setActionError(null);
    try {
      const response = await authFetch(`/api/plot-history/${session.sessionId}/`, {
        method: "DELETE",
      });
      if (response.status === 401) {
        handleLogout();
        return;
      }
      if (response.status !== 204) {
        throw new Error(`Delete failed (${response.status})`);
      }

      setSessions((current) => {
        const remainingSessions = current.filter((item) => item.sessionId !== session.sessionId);
        if (activeSessionId === session.sessionId) {
          const nextSession = remainingSessions[0];
          setActiveSessionId(nextSession?.sessionId ?? null);
          if (nextSession?.cubeQuery && nextSession.visualization) {
            setSelectedInsight({
              sessionId: nextSession.sessionId,
              cubeQuery: nextSession.cubeQuery,
              visualization: nextSession.visualization,
              createdAt: nextSession.updatedAt,
            });
          } else {
            setSelectedInsight(undefined);
          }
        }
        return remainingSessions;
      });
    } catch (error) {
      setActionError(String(error));
    } finally {
      setDeletingSessionId(null);
    }
  };

  if (!isAuthed) {
    return <LoginPage onLoggedIn={() => setAuthVersion((value) => value + 1)} />;
  }

  if (bootError) {
    return <div className="flex h-full items-center justify-center text-sm text-red-600">{bootError}</div>;
  }

  if (!cubeApi) {
    return <div className="flex h-full items-center justify-center text-sm text-slate-600">Loading…</div>;
  }

  return (
    <CubeProvider cubeApi={cubeApi}>
      <div className="box-border flex h-screen overflow-hidden bg-slate-100">
        <aside className={`${isSidebarVisible ? "md:block" : "md:hidden"} hidden h-full min-h-0 w-80 shrink-0 border-r border-slate-200 bg-white p-4`}>
          <ChatHistorySidebar
            sessions={sessions}
            activeSessionId={activeSessionId ?? undefined}
            onSelect={handleSelectSession}
            onDelete={handleDeleteSession}
            isDeletingSessionId={deletingSessionId}
          />
        </aside>

        <main className="flex min-w-0 flex-1 flex-col overflow-hidden p-6">
          <div className="mx-auto mb-4 flex w-full max-w-7xl items-center gap-4">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="hidden md:inline-flex"
              onClick={() => setIsSidebarVisible((value) => !value)}
            >
              {isSidebarVisible ? (
                <PanelLeftClose className="mr-2 h-4 w-4" />
              ) : (
                <PanelLeftOpen className="mr-2 h-4 w-4" />
              )}
              {isSidebarVisible ? "Hide chats" : "Show chats"}
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={handleNewChat}>
              <Plus className="mr-2 h-4 w-4" />
              New chat
            </Button>
            <div className="min-w-0 flex-1 text-sm font-medium text-slate-700">Finance Insights Chat</div>
            {actionError ? <div className="text-sm text-red-600">{actionError}</div> : null}
            <button
              type="button"
              className="ml-auto shrink-0 text-sm text-slate-600 underline hover:text-slate-900"
              onClick={handleLogout}
            >
              Log out
            </button>
          </div>

          <div className="mx-auto grid min-h-0 w-full max-w-7xl flex-1 grid-cols-1 gap-6 xl:grid-cols-[minmax(0,0.92fr)_minmax(0,1.08fr)]">
            <div className="min-h-0">
              <ChatPanel
                activeSession={activeSession}
                onSessionUpdate={handleSessionUpdate}
                onNewInsight={handleNewInsight}
                onAuthError={handleLogout}
              />
            </div>
            <div className="min-h-0">
              <ChartPanel insight={selectedInsight} />
            </div>
          </div>
        </main>
      </div>
    </CubeProvider>
  );
}
