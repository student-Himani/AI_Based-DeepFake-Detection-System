import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Layers,
  AlertTriangle,
  CheckCircle2,
  Zap,
  ArrowRight,
  UploadCloud,
  Video,
  Sparkles,
  FileText,
  Clock,
} from "lucide-react";
import { StatCard } from "../components/ui/StatCard";
import { ConfidenceChart } from "../components/charts/ConfidenceChart";
import { AppShell } from "../components/layout/AppShell";
import api from "../services/api";
import type { Prediction } from "../types";

export function DashboardPage() {
  const [history, setHistory] = useState<Prediction[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;

    const loadHistory = async () => {
      try {
        const response = await api.get("/history");
        if (active) {
          setHistory(response.data);
        }
      } catch (error) {
        console.error("Failed to load dashboard history", error);
        if (active) {
          setHistory([]);
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        loadHistory();
      }
    };

    loadHistory();
    const intervalId = window.setInterval(loadHistory, 10000);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  const fakeCount = history.filter((item) => item.result === "FAKE").length;
  const realCount = history.length - fakeCount;
  const latest = history[0];
  const chartData = latest?.frameTimeline ?? [
    { frameIndex: 0, score: 0.12 },
    { frameIndex: 1, score: 0.28 },
    { frameIndex: 2, score: 0.65 },
    { frameIndex: 3, score: 0.78 },
    { frameIndex: 4, score: 0.82 },
    { frameIndex: 5, score: 0.45 },
  ];

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Modern Header Banner */}
        <div className="relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
          <div className="absolute right-0 top-0 h-48 w-48 rounded-full bg-indigo-50/80 blur-2xl pointer-events-none" />
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6 relative z-10">
            <div className="space-y-1.5 max-w-3xl">
              <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-indigo-50/80 px-3 py-1 text-xs font-semibold text-indigo-700">
                <Sparkles size={13} className="text-indigo-600" />
                <span>DeepSight AI Platform</span>
              </div>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                AI-powered Deepfake Detection & Forensic Analysis
              </h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Continuous surveillance for manipulated media. Monitor detection throughput, inspect Grad-CAM activation heatmaps, and track temporal inconsistency drift.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link
                to="/upload"
                className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-md"
              >
                <UploadCloud size={17} />
                <span>Analyze Video</span>
              </Link>
              <Link
                to="/upload"
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:border-indigo-300 hover:bg-indigo-50/50 hover:text-indigo-700"
              >
                <Video size={17} className="text-indigo-600" />
                <span>Live Webcam</span>
              </Link>
            </div>
          </div>
        </div>

        {/* 4 Stat Cards in Responsive Grid */}
        <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
          <StatCard
            label="Total Analyses"
            value={String(history.length)}
            hint="Total video analyses recorded in database"
            icon={Layers}
            trend="+100%"
            trendUp={true}
            accent="glow"
          />
          <StatCard
            label="Likely Deepfake"
            value={String(fakeCount)}
            hint="Videos classified with synthetic cues"
            icon={AlertTriangle}
            trend={history.length > 0 ? `${((fakeCount / history.length) * 100).toFixed(0)}%` : "0%"}
            accent="alert"
          />
          <StatCard
            label="Likely Real"
            value={String(realCount)}
            hint="Videos verified as unmanipulated"
            icon={CheckCircle2}
            trend={history.length > 0 ? `${((realCount / history.length) * 100).toFixed(0)}%` : "0%"}
            trendUp={true}
            accent="cyber"
          />
          <StatCard
            label="Latest Confidence"
            value={`${latest?.confidence ?? 0}%`}
            hint="Inference confidence score on most recent scan"
            icon={Zap}
            accent="cyber"
          />
        </div>

        {/* Temporal Anomaly Timeline Chart */}
        <ConfidenceChart data={chartData} />

        {/* 2-Column Section: Latest Snapshot & Recent Activity */}
        <div className="grid gap-6 grid-cols-1 xl:grid-cols-[1.1fr_0.9fr]">
          {/* Latest Detection Snapshot Card */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 border border-teal-200/80 text-teal-600">
                    <FileText size={16} />
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Latest Detection Dossier</h2>
                </div>
                {latest && (
                  <span className={`rounded-md px-2.5 py-1 text-xs font-semibold uppercase tracking-wider border ${
                    latest.result === "FAKE"
                      ? "bg-red-50 text-red-700 border-red-200"
                      : "bg-teal-50 text-teal-700 border-teal-200"
                  }`}>
                    {latest.result} • {latest.confidence}%
                  </span>
                )}
              </div>

              {latest ? (
                <div className="mt-6 space-y-4">
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Media File</p>
                      <p className="mt-1 truncate text-sm font-medium text-slate-900" title={latest.filename}>{latest.filename}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Model Engine</p>
                      <p className="mt-1 truncate text-sm font-semibold text-indigo-700">{latest.modelMode || "Forensic Backbone"}</p>
                    </div>
                    <div className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-3.5 col-span-2 sm:col-span-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Processed At</p>
                      <p className="mt-1 truncate text-sm font-medium text-slate-700">
                        {new Date(latest.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-slate-200/80 bg-slate-50/40 p-4 space-y-2">
                    <div className="flex items-center justify-between text-xs font-medium">
                      <span className="text-slate-500">Authenticity Meter</span>
                      <span className="font-mono text-slate-800">
                        {latest.result === "REAL" ? `${(latest.realProbability * 100).toFixed(1)}% Real` : `${(latest.fakeProbability * 100).toFixed(1)}% Fake`}
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className={`h-full rounded-full transition-all duration-500 ${latest.result === "REAL" ? "bg-emerald-500" : "bg-rose-500"}`}
                        style={{ width: `${latest.confidence}%` }}
                      />
                    </div>
                  </div>
                </div>
              ) : (
                <div className="mt-8 py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                  <p className="text-sm text-slate-500">
                    {loading ? "Loading analysis dossier..." : "No detections recorded yet. Run a scan to generate a report."}
                  </p>
                </div>
              )}
            </div>

            {latest && (
              <div className="mt-6 pt-4 border-t border-slate-100 flex justify-end">
                <Link
                  to={`/results/${latest.id}`}
                  state={latest}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold text-indigo-700 transition hover:border-indigo-300 hover:bg-indigo-50"
                >
                  <span>Open Full Forensic Dossier</span>
                  <ArrowRight size={13} />
                </Link>
              </div>
            )}
          </div>

          {/* Recent Analyses Activity Feed */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                    <Clock size={16} />
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Recent Analyses</h2>
                </div>
                <Link to="/history" className="text-xs font-semibold text-indigo-600 hover:underline flex items-center gap-1">
                  <span>View All</span>
                  <ArrowRight size={13} />
                </Link>
              </div>

              <div className="mt-6 space-y-2.5">
                {history.slice(0, 4).map((item) => (
                  <Link
                    key={item.id}
                    to={`/results/${item.id}`}
                    state={item}
                    className="group flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-50/50 p-3.5 transition hover:border-indigo-300 hover:bg-indigo-50/30"
                  >
                    <div className="min-w-0 flex-1 pr-4">
                      <p className="truncate font-semibold text-sm text-slate-800 group-hover:text-indigo-700 transition">
                        {item.filename}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 font-mono">
                        {new Date(item.createdAt).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                      </p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`rounded-md px-2.5 py-0.5 text-xs font-semibold border ${
                          item.result === "FAKE"
                            ? "bg-rose-50 text-rose-700 border-rose-200"
                            : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}
                      >
                        {item.result} • {item.confidence}%
                      </span>
                      <ArrowRight size={14} className="text-slate-400 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition" />
                    </div>
                  </Link>
                ))}

                {!loading && history.length === 0 && (
                  <div className="py-10 text-center rounded-xl border border-dashed border-slate-200 bg-slate-50/50">
                    <p className="text-xs text-slate-500">
                      Your analysis history is currently empty. Run your first video analysis to populate live telemetry.
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-400">
              <span>Auto-refreshing every 10s</span>
              <span className="font-mono text-emerald-600 font-semibold flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                Live Sync
              </span>
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
