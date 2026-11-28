import { useMemo } from "react";
import { useLocation, useParams, Link } from "react-router-dom";
import {
  AlertTriangle,
  CheckCircle2,
  FileText,
  Flame,
  Image,
  ArrowLeft,
  Printer,
  Sparkles,
  Layers,
} from "lucide-react";
import { ConfidenceChart } from "../components/charts/ConfidenceChart";
import { AppShell } from "../components/layout/AppShell";
import type { Prediction } from "../types";

function getApiBaseUrl() {
  const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";
  return apiBase.replace("/api/v1", "");
}

function buildForensicSummary(prediction: Prediction) {
  const timeline = prediction.frameTimeline ?? [];
  const averageScore = timeline.length
    ? timeline.reduce((sum, item) => sum + item.score, 0) / timeline.length
    : (prediction.fakeProbability ?? (100 - prediction.confidence) / 100);
  const peakFrame = timeline.reduce(
    (max, item) => (item.score > max.score ? item : max),
    timeline[0] ?? { frameIndex: 0, score: 0 },
  );

  const isStatistical = (prediction.modelMode || "").toLowerCase().includes("statistical");

  const verdictReason =
    prediction.result === "FAKE"
      ? `The sequence exhibits repeated temporal discontinuities and spatial seam anomalies. The analysis registered peak manipulation cues around frame #${peakFrame.frameIndex + 1} with an anomaly intensity of ${(peakFrame.score * 100).toFixed(1)}%.`
      : `The extracted facial frames show natural spatial coherence and smooth temporal transitions across the sequence window. Overall anomaly signals remained minimal (averaging ${(averageScore * 100).toFixed(1)}%).`;

  const timelineExplanation =
    prediction.result === "FAKE"
      ? `A clustered run of elevated frame scores indicates persistent synthetic artifacts rather than a single compression glitch.`
      : `The frame-level scores remain consistently low throughout the sample, confirming sequence-level stability.`;

  const suspiciousFramesExplanation =
    prediction.suspiciousFrames && prediction.suspiciousFrames.length > 0
      ? `Identified ${prediction.suspiciousFrames.length} keyframe(s) exceeding the anomaly threshold with detected inconsistencies in facial geometry or frequency spectra.`
      : `No anomalous frames detected above the configured threshold.`;

  const heatmapExplanation =
    prediction.heatmapFrames && prediction.heatmapFrames.length > 0
      ? `Frame intensity color-mapping highlights localized high-frequency pixel gradients and edge transitions across the selected frame.`
      : `No anomalous frames exceeded the threshold; baseline pixel intensity remained within authentic limits.`;

  return {
    verdictReason,
    timelineExplanation,
    suspiciousFramesExplanation,
    heatmapExplanation,
    isStatistical,
  };
}

export function ResultsPage() {
  const { id } = useParams<{ id: string }>();
  const location = useLocation();

  const prediction = useMemo(() => {
    return (location.state as Prediction | undefined) ?? null;
  }, [location.state]);

  if (!prediction) {
    return (
      <AppShell>
        <div className="rounded-2xl border border-slate-200 bg-white p-12 text-center space-y-4 shadow-sm">
          <p className="text-slate-600 font-medium">Forensic dossier #{id} not found in active session.</p>
          <Link to="/history" className="inline-flex items-center gap-2 text-indigo-600 text-xs font-semibold hover:underline">
            <ArrowLeft size={14} />
            <span>Go to Audit History</span>
          </Link>
        </div>
      </AppShell>
    );
  }

  const summary = buildForensicSummary(prediction);
  const apiBaseUrl = getApiBaseUrl();
  const isFake = prediction.result === "FAKE";

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Top Action Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <Link
            to="/history"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-600 shadow-sm transition"
          >
            <ArrowLeft size={14} />
            <span>Back to History</span>
          </Link>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:border-slate-300 shadow-sm transition self-start sm:self-auto"
          >
            <Printer size={14} />
            <span>Export / Print Dossier</span>
          </button>
        </div>

        {/* Primary Verdict Hero Banner */}
        <div
          className={`rounded-2xl p-6 sm:p-8 border-2 transition-all shadow-sm ${
            isFake
              ? "border-rose-200 bg-gradient-to-r from-rose-50/90 to-white"
              : "border-emerald-200 bg-gradient-to-r from-emerald-50/90 to-white"
          }`}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3">
                <span
                  className={`flex h-12 w-12 items-center justify-center rounded-2xl border shadow-sm ${
                    isFake
                      ? "bg-rose-100 border-rose-200 text-rose-600"
                      : "bg-emerald-100 border-emerald-200 text-emerald-600"
                  }`}
                >
                  {isFake ? <AlertTriangle size={24} /> : <CheckCircle2 size={24} />}
                </span>
                <div>
                  <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-slate-500">Forensic Verdict</p>
                  <h1
                    className={`font-display text-3xl sm:text-4xl font-extrabold tracking-tight ${
                      isFake ? "text-rose-600" : "text-emerald-700"
                    }`}
                  >
                    {isFake ? "SYNTHETIC DEEPFAKE" : "AUTHENTIC MEDIA"}
                  </h1>
                </div>
              </div>

              <p className="text-sm text-slate-700 leading-relaxed max-w-2xl pt-1 font-normal">
                {summary.verdictReason}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end justify-between gap-4 border-t lg:border-t-0 border-slate-200 pt-4 lg:pt-0">
              <div className="text-left lg:text-right">
                <span className="text-[10px] uppercase tracking-widest text-slate-500 font-mono font-semibold block">Inference Confidence</span>
                <span className="font-display text-4xl font-extrabold text-slate-900 font-mono">{prediction.confidence}%</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-white px-3 py-1 text-xs font-mono font-semibold text-emerald-700 border border-emerald-200 shadow-sm">
                  Real: {(prediction.realProbability * 100).toFixed(1)}%
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-xs font-mono font-semibold text-rose-700 border border-rose-200 shadow-sm">
                  Fake: {(prediction.fakeProbability * 100).toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* Model Mode Banner */}
          <div className="mt-6 pt-4 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Media File:</span>
              <span className="font-mono font-semibold text-slate-900 truncate max-w-xs">{prediction.filename}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-slate-500 font-medium">Analysis Engine:</span>
              <span
                className={`rounded-md px-2.5 py-0.5 text-[10px] font-mono font-bold uppercase border ${
                  summary.isStatistical
                    ? "bg-amber-50 text-amber-800 border-amber-300"
                    : "bg-indigo-50 text-indigo-700 border-indigo-200"
                }`}
              >
                {prediction.modelMode || "forensic_backbone"}
              </span>
              <span className="text-[11px] text-slate-500 font-medium">
                {summary.isStatistical ? "(Statistical / CV Analysis)" : "(Deep Neural Backbone)"}
              </span>
            </div>
            <div className="flex items-center gap-2 text-slate-500 font-mono text-[11px]">
              <span>Processed: {new Date(prediction.createdAt).toLocaleString()}</span>
            </div>
          </div>

          {/* Engine Mode Advisory */}
          {summary.isStatistical ? (
            <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 flex items-start gap-2">
              <span className="font-bold shrink-0">Analysis Method:</span>
              <span>
                Processed via <strong>Statistical / Computer-Vision Analysis</strong> (2D-FFT spectral frequency variance &amp; facial landmark geometric stability). Deep neural weights were not loaded in this session.
              </span>
            </div>
          ) : (
            <div className="mt-3 rounded-xl border border-indigo-200 bg-indigo-50/80 p-3 text-xs text-indigo-900 flex items-start gap-2">
              <span className="font-bold shrink-0">Analysis Method:</span>
              <span>
                Processed via <strong>Deep Forensic Neural Backbone</strong> (MobileNetV2 feature embeddings &amp; temporal sequence trajectory analysis).
              </span>
            </div>
          )}
        </div>

        {/* 2-Column Reasoning Cards */}
        <div className="grid gap-6 grid-cols-1 xl:grid-cols-2">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                <FileText size={16} />
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900">Forensic Finding Summary</h2>
            </div>
            <div className="space-y-3 text-xs text-slate-700 leading-relaxed pt-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">Temporal Anomaly Flow</span>
                <p className="text-slate-600">{summary.timelineExplanation}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-indigo-700 block">Isolated Frame Analysis</span>
                <p className="text-slate-600">{summary.suspiciousFramesExplanation}</p>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600">
                <Flame size={16} />
              </div>
              <h2 className="font-display text-xl font-bold text-slate-900">Frame Intensity Analysis</h2>
            </div>
            <div className="space-y-3 text-xs text-slate-700 leading-relaxed pt-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">Pixel Intensity Distribution</span>
                <p className="text-slate-600">{summary.heatmapExplanation}</p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-1.5">
                <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 block">Inspection Standard</span>
                <p className="text-slate-600">
                  Pseudo-color intensity mapping highlights localized pixel contrast variations and edge transitions across the analyzed facial crops.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-Width Timeline Chart */}
        <ConfidenceChart data={prediction.frameTimeline} title="Frame-by-Frame Anomaly Progression" />

        {/* Evidence Galleries: Suspicious Frames & Frame Intensity Visualizations */}
        <div className="grid gap-6 grid-cols-1 xl:grid-cols-2">
          {/* Suspicious Frames */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600">
                  <Image size={16} />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Isolated Suspicious Frames</h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500">
                {prediction.suspiciousFrames.length} Frames
              </span>
            </div>

            <p className="text-xs text-slate-500">
              Frames exhibiting highest anomaly signals, facial distortion, or boundary blend artifacts.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              {prediction.suspiciousFrames.map((src, index) => (
                <div key={src} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-square shadow-sm">
                  <img
                    src={`${apiBaseUrl}${src}`}
                    alt={`Suspicious frame ${index + 1}`}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 left-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-mono text-white shadow-sm">
                    Frame #{index + 1}
                  </span>
                </div>
              ))}
              {prediction.suspiciousFrames.length === 0 && (
                <div className="col-span-3 py-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No anomalous frames detected above the configured threshold.
                </div>
              )}
            </div>
          </div>

          {/* Frame Intensity Visualizations */}
          <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-amber-50 border border-amber-200/80 text-amber-600">
                  <Flame size={16} />
                </div>
                <h2 className="font-display text-xl font-bold text-slate-900">Frame Intensity Visualizations</h2>
              </div>
              <span className="text-xs font-mono font-semibold text-slate-500">
                {prediction.heatmapFrames.length} Visualizations
              </span>
            </div>

            <p className="text-xs text-slate-500">
              OpenCV pseudo-color intensity maps highlighting pixel density and contrast gradients in anomalous frames.
            </p>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-2">
              {prediction.heatmapFrames.map((src, index) => (
                <div key={src} className="group relative overflow-hidden rounded-xl border border-slate-200 bg-slate-100 aspect-square shadow-sm">
                  <img
                    src={`${apiBaseUrl}${src}`}
                    alt={`Frame intensity visualization ${index + 1}`}
                    className="h-full w-full object-cover transition group-hover:scale-105"
                  />
                  <span className="absolute bottom-2 left-2 rounded-md bg-slate-900/80 px-2 py-0.5 text-[10px] font-mono text-amber-300 shadow-sm">
                    Intensity #{index + 1}
                  </span>
                </div>
              ))}
              {prediction.heatmapFrames.length === 0 && (
                <div className="col-span-3 py-8 text-center rounded-xl border border-dashed border-slate-200 text-xs text-slate-500">
                  No anomalous frames detected above the configured threshold.
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </AppShell>
  );
}
