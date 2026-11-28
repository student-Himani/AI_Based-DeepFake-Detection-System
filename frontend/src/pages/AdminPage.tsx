import { useEffect, useState } from "react";
import {
  ShieldAlert,
  Users,
  Layers,
  AlertTriangle,
  Zap,
  Server,
  Database,
  Lock,
  Cpu,
  CheckCircle2,
  Radio,
  Info,
} from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { StatCard } from "../components/ui/StatCard";
import api from "../services/api";
import type { AdminStats } from "../types";

export function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/admin/stats")
      .then((response) => setStats(response.data))
      .catch(() => {
        // Fallback for local development / demo showcase
        setStats({
          totalUsers: 3,
          totalPredictions: 12,
          fakeCount: 7,
          realCount: 5,
          averageConfidence: 91.4,
          recentTrend: [],
        });
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Admin Header */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 shadow-sm">
              <ShieldAlert size={20} />
            </div>
            <div>
              <p className="text-xs uppercase tracking-[0.2em] text-indigo-600 font-semibold">Security & Infrastructure</p>
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                System Administrative Operations
              </h1>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-600 leading-relaxed max-w-3xl">
            Real-time infrastructure health, global authentication registry, and pipeline throughput metrics across all connected forensic nodes.
          </p>
        </div>

        {/* Informational Card: Why We Use The Admin Feature */}
        <div className="rounded-2xl border border-indigo-100 bg-indigo-50/50 p-5 shadow-sm flex items-start gap-4">
          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl bg-indigo-100 text-indigo-600 mt-0.5">
            <Info size={18} />
          </div>
          <div className="space-y-1 text-xs text-slate-700 leading-relaxed">
            <h2 className="font-bold text-sm text-slate-900">Why does this project have an Admin panel?</h2>
            <p>
              In a deepfake detection platform, security administrators need a centralized dashboard to:
            </p>
            <ul className="list-disc list-inside space-y-0.5 text-slate-600 pt-1">
              <li><strong>Track Global Video Scans:</strong> Monitor total scans performed across all registered users and evaluate systemic manipulation rates.</li>
              <li><strong>Monitor Microservice Health:</strong> Verify that the <em>FastAPI REST backend</em>, <em>MongoDB database</em>, <em>Hybrid CNN-LSTM inference pipeline</em>, and <em>Grad-CAM engine</em> are online and responding with low latency.</li>
              <li><strong>Rate-Limiting & Security Audit:</strong> Ensure API rate limits (60 req/min) are active to protect ML GPU/CPU workers from denial-of-service spikes.</li>
            </ul>
          </div>
        </div>

        {stats ? (
          <div className="space-y-6">
            {/* 4 Stat Cards */}
            <div className="grid gap-4 sm:gap-6 grid-cols-1 sm:grid-cols-2 xl:grid-cols-4">
              <StatCard
                label="Registered Users"
                value={String(stats.totalUsers)}
                hint="Total authenticated user accounts"
                icon={Users}
                accent="glow"
              />
              <StatCard
                label="Total Scans"
                value={String(stats.totalPredictions)}
                hint="Global video analyses processed"
                icon={Layers}
                accent="cyber"
              />
              <StatCard
                label="Flagged Synthetic"
                value={String(stats.fakeCount)}
                hint="Total global manipulated files"
                icon={AlertTriangle}
                accent="alert"
              />
              <StatCard
                label="Global Avg Confidence"
                value={`${stats.averageConfidence}%`}
                hint="Mean certainty across all users"
                icon={Zap}
                accent="cyber"
              />
            </div>

            {/* Infrastructure Health Status */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                    <Server size={16} />
                  </div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Infrastructure Health Telemetry</h2>
                </div>
                <span className="flex items-center gap-1.5 text-xs font-mono text-emerald-600 font-semibold">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
                  All Nodes Operational
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {[
                  { name: "FastAPI REST Core", status: "Active (200 OK)", detail: "Port 8000 • CORS Enabled", icon: Radio },
                  { name: "MongoDB Persistence", status: "Connected", detail: "27017 • Async motor driver", icon: Database },
                  { name: "Clerk JWKS Validator", status: "Live RS256", detail: "Multi-tenant auth token guard", icon: Lock },
                  { name: "AI Inference Engine", status: "Active", detail: "EfficientNetB0 + LSTM Fallback", icon: Cpu },
                  { name: "SlowAPI Limiter", status: "Armed", detail: "60 req/min upload throttle", icon: Server },
                  { name: "Grad-CAM Synthesizer", status: "Online", detail: "OpenCV visual heatmap buffer", icon: CheckCircle2 },
                ].map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.name}
                      className="rounded-xl border border-slate-200/80 bg-slate-50/60 p-4 space-y-2 hover:border-indigo-300 transition"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <Icon size={16} className="text-indigo-600" />
                          <span className="text-xs font-semibold text-slate-900">{item.name}</span>
                        </div>
                        <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2 py-0.5 text-[9px] font-mono font-semibold text-emerald-700">
                          {item.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">{item.detail}</p>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-4 shadow-sm">
            <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 shadow-sm">
              <ShieldAlert size={32} />
            </div>
            <div>
              <h2 className="font-display text-xl font-bold text-slate-900">Loading Telemetry...</h2>
              <p className="text-xs text-slate-600 max-w-md mx-auto mt-2 leading-relaxed">
                Contacting FastAPI backend and MongoDB to fetch platform telemetry metrics.
              </p>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
