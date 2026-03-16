export type VisualizationSeries = {
  y: string;
  label?: string;
  color?: string;
};

export type Visualization = {
  type: "line" | "bar" | "area" | "pie" | "scatter" | "kpi";
  title?: string;
  x?: string;
  y?: string;
  groupBy?: string;
  series?: VisualizationSeries[];
  options?: Record<string, unknown>;
};

export type Insight = {
  id?: number;
  sessionId?: string;
  prompt?: string;
  reply?: string;
  source?: string;
  cubeQuery?: Record<string, unknown>;
  visualization?: Visualization;
  createdAt?: string;
};

export type ChatHistoryMessage = {
  role: "user" | "assistant";
  content: string;
  createdAt?: string;
};

export type ChatSession = {
  sessionId: string;
  title: string;
  updatedAt: string;
  source?: string;
  messages: ChatHistoryMessage[];
  cubeQuery?: Record<string, unknown>;
  visualization?: Visualization;
};
