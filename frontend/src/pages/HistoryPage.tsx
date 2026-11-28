import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  FileClock,
  Search,
  ArrowRight,
  FileVideo,
} from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import api from "../services/api";
import type { Prediction } from "../types";

export function HistoryPage() {
  const [history, setHistory] = useState<Prediction[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "FAKE" | "REAL">("all");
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
        console.error("Failed to load history", error);
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    };

    loadHistory();

    return () => {
      active = false;
    };
  }, []);

  const filteredHistory = history.filter((item) => {
    const matchesFilter = filterMode === "all" || item.result === filterMode;
    const matchesSearch =
      item.filename.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.id.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesFilter && matchesSearch;
  });

  const fakeCount = history.filter((item) => item.result === "FAKE").length;
  const realCount = history.length - fakeCount;

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Header Section */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 shadow-sm">
                <FileClock size={20} />
              </div>
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-indigo-600 font-semibold">Forensic Ledger</p>
                <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Detection History & Audit Logs
                </h1>
              </div>
            </div>

            <div className="flex items-center gap-2 text-xs font-mono text-slate-600">
              <span className="rounded-lg bg-slate-100 px-3 py-1.5 border border-slate-200 font-semibold">
                Total Logs: {history.length}
              </span>
            </div>
          </div>

          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-3xl">
            Search, filter, and inspect previously executed video inference sessions, Grad-CAM heatmaps, and frame anomaly timelines.
          </p>

          {/* Search & Filter Toolbar */}
          <div className="mt-6 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-4">
            <div className="relative flex-1 max-w-md">
              <Search size={16} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search by filename or ID..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50/70 pl-10 pr-4 py-2.5 text-xs text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none transition"
              />
            </div>

            <div className="flex items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1">
              <button
                type="button"
                onClick={() => setFilterMode("all")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  filterMode === "all" ? "bg-white text-indigo-700 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                All ({history.length})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("FAKE")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  filterMode === "FAKE" ? "bg-rose-50 text-rose-700 border border-rose-200 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Synthetic ({fakeCount})
              </button>
              <button
                type="button"
                onClick={() => setFilterMode("REAL")}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition ${
                  filterMode === "REAL" ? "bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Authentic ({realCount})
              </button>
            </div>
          </div>
        </div>

        {/* History List Rows */}
        <div className="space-y-3">
          {filteredHistory.map((item) => (
            <Link
              key={item.id}
              to={`/results/${item.id}`}
              state={item}
              className="group relative overflow-hidden rounded-xl border border-slate-200/90 bg-white p-5 transition-all duration-200 hover:border-indigo-300 hover:shadow-cardHover block"
            >
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 group-hover:scale-105 transition">
                    <FileVideo size={20} />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="font-display font-semibold text-sm text-slate-900 group-hover:text-indigo-600 transition truncate max-w-sm sm:max-w-md">
                        {item.filename}
                      </p>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[9px] font-mono font-medium text-slate-600 border border-slate-200 hidden sm:inline-block">
                        {item.modelMode || "forensic_backbone"}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500 font-mono">
                      Timestamp: {new Date(item.createdAt).toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between md:justify-end gap-6 pt-2 md:pt-0 border-t border-slate-100 md:border-0">
                  <div className="text-right hidden sm:block">
                    <span className="text-[10px] uppercase tracking-wider text-slate-500 font-mono font-semibold block">Confidence</span>
                    <span className="text-sm font-bold text-slate-900 font-mono">{item.confidence}%</span>
                  </div>

                  <span
                    className={`rounded-full px-3.5 py-1 text-xs font-semibold uppercase tracking-wider flex items-center gap-1.5 border ${
                      item.result === "FAKE"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : "bg-emerald-50 text-emerald-700 border-emerald-200"
                    }`}
                  >
                    <span className={`h-1.5 w-1.5 rounded-full ${item.result === "FAKE" ? "bg-rose-500" : "bg-emerald-500"}`} />
                    <span>{item.result}</span>
                  </span>

                  <div className="flex items-center gap-1 text-xs font-semibold text-slate-500 group-hover:text-indigo-600 transition">
                    <span className="hidden sm:inline">View Dossier</span>
                    <ArrowRight size={15} className="group-hover:translate-x-1 transition" />
                  </div>
                </div>
              </div>
            </Link>
          ))}

          {!loading && filteredHistory.length === 0 && (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-12 text-center space-y-3 shadow-sm">
              <FileClock size={36} className="mx-auto text-slate-400" />
              <h3 className="font-display text-lg font-bold text-slate-900">No Detection Records Found</h3>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                {searchQuery
                  ? "No video analyses match your search criteria. Try a different query or reset filters."
                  : "No historical records available in this workspace yet. Run a video analysis to populate the ledger."}
              </p>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
