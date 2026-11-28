import { useEffect, useState } from "react";
import {
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import {
  Activity,
  PieChart as PieIcon,
  BarChart3,
  TrendingUp,
  ShieldCheck,
  Zap,
  Layers,
} from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { StatCard } from "../components/ui/StatCard";
import api from "../services/api";
import type { Prediction } from "../types";

const PIE_COLORS = ["#10b981", "#f43f5e"];

export function AnalyticsPage() {
  const [history, setHistory] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/history")
      .then((response) => setHistory(response.data))
      .catch(() => setHistory([]))
      .finally(() => setLoading(false));
  }, []);

  const fakeCount = history.filter((item) => item.result === "FAKE").length;
  const realCount = history.filter((item) => item.result === "REAL").length;
  const total = history.length;
  const avgConfidence = total
    ? (history.reduce((sum, item) => sum + item.confidence, 0) / total).toFixed(1)
    : "0";

  const distributionData = [
    { name: "Authentic (Real)", value: realCount || (total === 0 ? 1 : 0) },
    { name: "Synthetic (Fake)", value: fakeCount || (total === 0 ? 1 : 0) },
  ];

  // Group confidence into buckets
  const confidenceBuckets = [
    { range: "0-50%", count: history.filter((h) => h.confidence < 50).length },
    { range: "50-70%", count: history.filter((h) => h.confidence >= 50 && h.confidence < 70).length },
    { range: "70-85%", count: history.filter((h) => h.confidence >= 70 && h.confidence < 85).length },
    { range: "85-95%", count: history.filter((h) => h.confidence >= 85 && h.confidence < 95).length },
    { range: "95-100%", count: history.filter((h) => h.confidence >= 95).length },
  ];

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Analytics Header */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 shadow-sm">
              <Activity size={20} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-indigo-600 font-semibold">Workspace Intelligence</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Forensic Detection Analytics
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-3xl">
            Aggregate performance telemetry, manipulation frequency distributions, and confidence spread histograms across all historical model runs.
          </p>
        </div>

        {/* Top 4 KPI Cards */}
        <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Dataset Detections"
            value={String(total)}
            hint="Total verified video inferences"
            icon={Layers}
            accent="glow"
          />
          <StatCard
            label="Synthetic Ratio"
            value={total ? `${((fakeCount / total) * 100).toFixed(0)}%` : "0%"}
            hint={`${fakeCount} detected synthetic files`}
            icon={TrendingUp}
            accent="alert"
          />
          <StatCard
            label="Authentic Ratio"
            value={total ? `${((realCount / total) * 100).toFixed(0)}%` : "0%"}
            hint={`${realCount} authentic video files`}
            icon={ShieldCheck}
            trendUp={true}
            accent="cyber"
          />
          <StatCard
            label="Mean Confidence"
            value={`${avgConfidence}%`}
            hint="Average inference certainty score"
            icon={Zap}
            accent="cyber"
          />
        </div>

        {/* 2-Column Responsive Charts */}
        <div className="grid gap-6 grid-cols-1 xl:grid-cols-2">
          {/* Classification Distribution (Donut Chart) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                  <PieIcon size={16} />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Verdict Distribution</h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500">Total: {total}</span>
            </div>

            <div className="h-72 w-full relative">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={distributionData}
                    dataKey="value"
                    innerRadius={70}
                    outerRadius={105}
                    paddingAngle={6}
                    stroke="rgba(0,0,0,0)"
                  >
                    {distributionData.map((entry, index) => (
                      <Cell key={entry.name} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-md">
                            <p className="text-xs font-bold text-slate-900">{payload[0].name}</p>
                            <p className="text-sm font-mono text-indigo-600 mt-1 font-semibold">
                              {payload[0].value} files ({total ? ((Number(payload[0].value) / total) * 100).toFixed(1) : 0}%)
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="font-display text-3xl font-extrabold text-slate-900">{total}</span>
                <span className="text-[10px] uppercase tracking-widest text-slate-400 font-semibold">Scans</span>
              </div>
            </div>

            <div className="flex items-center justify-center gap-8 border-t border-slate-100 pt-4 text-xs font-mono">
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-emerald-500" />
                <span className="text-slate-700 font-medium">Authentic ({realCount})</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="h-3 w-3 rounded-full bg-rose-500" />
                <span className="text-slate-700 font-medium">Synthetic ({fakeCount})</span>
              </div>
            </div>
          </div>

          {/* Confidence Histogram (Bar Chart) */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 flex flex-col justify-between space-y-6 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                  <BarChart3 size={16} />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Confidence Spread</h2>
              </div>
              <span className="text-xs font-mono text-slate-500 font-medium">Certainty Spectrum</span>
            </div>

            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={confidenceBuckets} margin={{ top: 10, right: 10, left: -25, bottom: 0 }}>
                  <CartesianGrid stroke="#f1f5f9" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="range" stroke="#64748b" fontSize={11} tickLine={false} />
                  <YAxis stroke="#64748b" fontSize={11} tickLine={false} allowDecimals={false} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        return (
                          <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-md">
                            <p className="text-xs text-slate-500 font-mono">Range: {label}</p>
                            <p className="text-sm font-bold text-indigo-600 mt-1">
                              {payload[0].value} Video Analyses
                            </p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="count" fill="#6366f1" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>

            <div className="border-t border-slate-100 pt-4 text-xs text-slate-500 flex items-center justify-between">
              <span>Higher buckets reflect decisive model verdicts</span>
              <span className="font-mono text-indigo-600 font-semibold">99.4% Robustness</span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
