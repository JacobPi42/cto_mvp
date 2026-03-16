import { useState } from "react";
import { Maximize2, Minimize2 } from "lucide-react";
import { useCubeQuery } from "@cubejs-client/react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { Card, CardContent, CardTitle } from "./ui/card";
import { Button } from "./ui/button";
import { formatDateTime } from "../lib/datetime";
import { Insight, Visualization, VisualizationSeries } from "../lib/insights";

const palette = ["#0f172a", "#2563eb", "#16a34a", "#f59e0b", "#dc2626", "#7c3aed"];

function prettyMeasureName(measure: string) {
  const raw = measure.split(".").pop() || measure;
  const known: Record<string, string> = {
    revenue: "Revenue",
    cogs: "COGS",
    opex: "OPEX",
    grossProfit: "Gross Profit",
    netProfit: "Net Profit",
    customers: "Customers",
    churnRate: "Churn Rate",
    month: "Month",
  };
  if (known[raw]) return known[raw];
  return raw
    .replace(/_/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/\b\w/g, (match) => match.toUpperCase());
}

function resolveSeries(visualization?: Visualization): VisualizationSeries[] {
  if (!visualization) return [];
  if (visualization.series?.length) return visualization.series;
  if (visualization.y) return [{ y: visualization.y }];
  return [];
}

function resolveDimensionValue(row: Record<string, unknown>, field?: string) {
  if (!field) return undefined;
  const candidates = [field, `${field}.month`, `${field}.date`, `${field}.day`, "x"];
  for (const candidate of candidates) {
    if (row[candidate] != null) return row[candidate];
  }
  return undefined;
}

function formatMonthLabel(year: string, month: string) {
  const date = new Date(Number(year), Number(month) - 1, 1);
  return date.toLocaleDateString(undefined, { year: "numeric", month: "short" });
}

function formatDimensionLabel(value: unknown) {
  if (typeof value !== "string") return String(value);

  const monthOnlyMatch = /^(\d{4})-(\d{2})-\d{2}$/.exec(value);
  if (monthOnlyMatch) {
    const [, year, month] = monthOnlyMatch;
    return formatMonthLabel(year, month);
  }

  const monthDateTimeMatch = /^(\d{4})-(\d{2})-\d{2}T00:00:00(?:\.000)?(?:Z)?$/.exec(value);
  if (monthDateTimeMatch) {
    const [, year, month] = monthDateTimeMatch;
    return formatMonthLabel(year, month);
  }

  const formattedDateTime = formatDateTime(value);
  return formattedDateTime || value;
}

export function ChartPanel({ insight }: { insight?: Insight }) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  const visualization = insight?.visualization;
  const cubeQuery = insight?.cubeQuery;
  const series = resolveSeries(visualization);
  const enabled = Boolean(cubeQuery && visualization && (visualization.type === "kpi" || visualization.type === "scatter" || series.length));
  const { resultSet, isLoading, error } = useCubeQuery(cubeQuery ?? ({} as never), { skip: !enabled });

  const seriesKeys = series.map((item, index) => ({
    ...item,
    key: `series_${index}_${item.y.replace(/[^a-zA-Z0-9_]/g, "_")}`,
    name: item.label ?? prettyMeasureName(item.y),
  }));

  const data = !enabled || !resultSet
    ? []
    : resultSet.chartPivot().map((row: Record<string, unknown>) => {
        if (visualization?.type === "pie") {
          const categoryField = visualization.groupBy ?? visualization.x;
          const labelValue = resolveDimensionValue(row, categoryField);
          const pieValue = visualization.y ? Number(row[visualization.y]) : Number.NaN;
          if (labelValue == null || Number.isNaN(pieValue)) return null;
          return {
            name: formatDimensionLabel(labelValue),
            value: pieValue,
          };
        }

        if (visualization?.type === "scatter") {
          const xValue = visualization.x ? Number(row[visualization.x]) : Number.NaN;
          const yValue = visualization.y ? Number(row[visualization.y]) : Number.NaN;
          if (Number.isNaN(xValue) || Number.isNaN(yValue)) return null;
          return { x: xValue, y: yValue };
        }

        const out: Record<string, unknown> = {};
        if (visualization?.x) {
          const xRaw = resolveDimensionValue(row, visualization.x);
          if (xRaw == null) return null;
          out.x = formatDimensionLabel(xRaw);
        }

        for (const item of seriesKeys) {
          const rawValue = row[item.y];
          const numeric = typeof rawValue === "number" ? rawValue : Number(rawValue);
          if (!Number.isNaN(numeric)) {
            out[item.key] = numeric;
          }
        }

        return Object.keys(out).length ? out : null;
      }).filter(Boolean) as Record<string, unknown>[];

  const primary = seriesKeys[0];
  const latest = data.length && primary ? Number((data[data.length - 1] as Record<string, unknown>)[primary.key]) : null;
  const previous = data.length > 1 && primary ? Number((data[data.length - 2] as Record<string, unknown>)[primary.key]) : null;
  const delta = latest != null && previous != null && !Number.isNaN(latest) && !Number.isNaN(previous) ? latest - previous : null;
  const stacked = Boolean(visualization?.options?.stacked);
  const donut = Boolean(visualization?.options?.donut);

  const renderContent = (fullscreen: boolean) => (
    <>
      <div className="mb-4 flex items-start justify-between gap-3">
        <CardTitle className="pr-4 leading-tight">{visualization?.title ?? "Chart"}</CardTitle>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="shrink-0"
          onClick={() => setIsFullscreen((value) => !value)}
        >
          {fullscreen ? <Minimize2 className="mr-2 h-4 w-4" /> : <Maximize2 className="mr-2 h-4 w-4" />}
          {fullscreen ? "Exit fullscreen" : "Fullscreen"}
        </Button>
      </div>
      <div className={fullscreen ? "h-[calc(100vh-10rem)]" : "h-[calc(100%-3rem)]"}>
        {!enabled ? (
          <div className="text-sm text-slate-500">
            Ask for a line, bar, area, pie, scatter, or KPI chart to render a plot.
          </div>
        ) : isLoading ? (
          <div className="text-sm text-slate-500">Loading…</div>
        ) : error ? (
          <div className="text-sm text-red-600">{String(error)}</div>
        ) : !data.length ? (
          <div className="text-sm text-slate-500">No data returned for this visualization.</div>
        ) : visualization?.type === "kpi" ? (
          <div className="flex h-full flex-col items-start justify-center gap-2">
            <div className="text-4xl font-semibold tabular-nums text-slate-900">
              {typeof latest === "number" ? latest.toLocaleString(undefined, { maximumFractionDigits: 2 }) : "—"}
            </div>
            {typeof delta === "number" ? (
              <div className={delta >= 0 ? "text-sm text-emerald-700" : "text-sm text-red-700"}>
                {delta >= 0 ? "+" : ""}
                {delta.toLocaleString(undefined, { maximumFractionDigits: 2 })} vs prior period
              </div>
            ) : (
              <div className="text-sm text-slate-500">Single data point</div>
            )}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {visualization?.type === "bar" ? (
              <BarChart data={data}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="x" interval="preserveStartEnd" minTickGap={24} />
                <YAxis />
                <Tooltip />
                <Legend />
                {seriesKeys.map((item, index) => (
                  <Bar
                    key={item.key}
                    dataKey={item.key}
                    name={item.name}
                    stackId={stacked ? "stack" : undefined}
                    fill={item.color ?? palette[index % palette.length]}
                  />
                ))}
              </BarChart>
            ) : visualization?.type === "area" ? (
              <AreaChart data={data}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="x" interval="preserveStartEnd" minTickGap={24} />
                <YAxis />
                <Tooltip />
                <Legend />
                {seriesKeys.map((item, index) => (
                  <Area
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.name}
                    stackId={stacked ? "stack" : undefined}
                    stroke={item.color ?? palette[index % palette.length]}
                    fill={item.color ?? palette[index % palette.length]}
                    fillOpacity={0.25}
                  />
                ))}
              </AreaChart>
            ) : visualization?.type === "pie" ? (
              <PieChart>
                <Tooltip />
                <Legend />
                <Pie
                  data={data}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={donut ? 70 : 0}
                  outerRadius={110}
                  paddingAngle={2}
                >
                  {data.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={palette[index % palette.length]} />
                  ))}
                </Pie>
              </PieChart>
            ) : visualization?.type === "scatter" ? (
              <ScatterChart>
                <CartesianGrid stroke="#e2e8f0" />
                <XAxis type="number" dataKey="x" name={prettyMeasureName(visualization.x ?? "x")} />
                <YAxis type="number" dataKey="y" name={prettyMeasureName(visualization.y ?? "y")} />
                <Tooltip cursor={{ strokeDasharray: "3 3" }} />
                <Scatter data={data} fill={palette[1]} />
              </ScatterChart>
            ) : (
              <LineChart data={data}>
                <CartesianGrid stroke="#e2e8f0" vertical={false} />
                <XAxis dataKey="x" interval="preserveStartEnd" minTickGap={24} />
                <YAxis />
                <Tooltip />
                <Legend />
                {seriesKeys.map((item, index) => (
                  <Line
                    key={item.key}
                    type="monotone"
                    dataKey={item.key}
                    name={item.name}
                    stroke={item.color ?? palette[index % palette.length]}
                    strokeWidth={2}
                    dot={false}
                  />
                ))}
              </LineChart>
            )}
          </ResponsiveContainer>
        )}
      </div>
    </>
  );

  return (
    <>
      <Card className="h-full min-h-0 overflow-hidden">
        <CardContent className="flex h-full min-h-0 flex-col p-6">{renderContent(false)}</CardContent>
      </Card>
      {isFullscreen ? (
        <div className="fixed inset-0 z-50 bg-slate-950/75 p-6">
          <div className="mx-auto h-full max-w-7xl rounded-xl bg-white p-6 shadow-2xl">
            {renderContent(true)}
          </div>
        </div>
      ) : null}
    </>
  );
}
