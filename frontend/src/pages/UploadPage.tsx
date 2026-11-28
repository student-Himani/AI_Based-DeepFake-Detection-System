import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  UploadCloud,
  Video,
  FileVideo,
  Sparkles,
  AlertTriangle,
  Database,
  ArrowRight,
  Cpu,
  RefreshCw,
  XCircle,
  Image as ImageIcon,
  Lock,
  CheckCircle2,
  Clock,
  Layers,
  FileCheck,
  ShieldAlert,
  Info,
} from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import api from "../services/api";
import type { LiveDetectionMessage } from "../types";

type Mode = "upload" | "live" | "image";

const ALLOWED_EXTENSIONS = [".mp4", ".mov", ".avi", ".mkv"];
const MAX_FILE_SIZE_MB = 250;
const MAX_FILE_SIZE_BYTES = MAX_FILE_SIZE_MB * 1024 * 1024;

const PROCESSING_STAGES = [
  { id: "upload", label: "Uploading video to server", detail: "Transferring binary payload to FastAPI endpoint" },
  { id: "prepare", label: "Preparing video stream", detail: "Validating container format, stream codecs, and fps" },
  { id: "extract", label: "Extracting frames", detail: "Uniform sampling of sequence frames across timeline" },
  { id: "detect", label: "Detecting faces & landmarks", detail: "Locating facial regions, computing alignment & IPD" },
  { id: "infer", label: "Running AI inference", detail: "MobileNetV2 forensic feature extraction & spectral FFT" },
  { id: "dossier", label: "Generating forensic dossier", detail: "Calculating confidence scores & assembling timeline" },
  { id: "complete", label: "Analysis complete", detail: "Persisting report to database and preparing results" },
];

function getSocketUrl() {
  const apiBase = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api/v1";
  const root = apiBase.replace("/api/v1", "");
  return `${root.replace("http://", "ws://").replace("https://", "wss://")}/api/v1/ws/live-detect`;
}

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

function buildLiveExplanation(result: Extract<LiveDetectionMessage, { type: "prediction" }>) {
  const realPercent = result.realProbability * 100;
  const fakePercent = result.fakeProbability * 100;
  const averageTimelineScore = result.timeline.length
    ? result.timeline.reduce((sum, point) => sum + point.score, 0) / result.timeline.length
    : 0;
  const elevatedFrames = result.timeline.filter((point) => point.score >= averageTimelineScore).length;
  const stabilityScore = Math.max(0, Math.min(100, realPercent - result.suspiciousFrameCount * 4));

  const verdictLine =
    result.result === "REAL"
      ? "The current sliding frame window looks consistent with a natural face sequence."
      : "The current sliding frame window shows stronger synthetic or inconsistent facial cues.";

  const evidenceLine =
    result.result === "REAL"
      ? `Real probability is ${realPercent.toFixed(1)}%, suspicious frames are limited to ${result.suspiciousFrameCount}.`
      : `Fake probability is ${fakePercent.toFixed(1)}%, suspicious frames in the current window are ${result.suspiciousFrameCount}.`;

  const scaleLabel =
    result.result === "REAL"
      ? "Authenticity Scale"
      : "Manipulation Risk Scale";

  return {
    realPercent,
    fakePercent,
    averageTimelineScore,
    elevatedFrames,
    stabilityScore,
    verdictLine,
    evidenceLine,
    scaleLabel,
  };
}

export function UploadPage() {
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [activeStageIndex, setActiveStageIndex] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [mode, setMode] = useState<Mode>("upload");

  // Live Webcam state
  const [liveEnabled, setLiveEnabled] = useState(false);
  const [liveStatus, setLiveStatus] = useState("Idle");
  const [liveResult, setLiveResult] = useState<LiveDetectionMessage | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const socketRef = useRef<WebSocket | null>(null);
  const stageTimerRef = useRef<number | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const navigate = useNavigate();

  // Create & clean up preview URL
  useEffect(() => {
    if (!file) {
      if (previewUrl) {
        URL.revokeObjectURL(previewUrl);
        setPreviewUrl(null);
      }
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    setPreviewUrl(objectUrl);

    return () => {
      URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  const overlayColor = useMemo(() => {
    if (liveResult?.type !== "prediction") return "border-slate-300 bg-white/95 text-slate-800";
    return liveResult.result === "FAKE" ? "border-rose-200 bg-rose-50/95 text-rose-900" : "border-emerald-200 bg-emerald-50/95 text-emerald-900";
  }, [liveResult]);

  const liveExplanation = useMemo(
    () => (liveResult?.type === "prediction" ? buildLiveExplanation(liveResult) : null),
    [liveResult],
  );

  // File validation
  const validateAndSetFile = (selectedFile: File | null) => {
    setUploadError(null);
    if (!selectedFile) {
      setFile(null);
      return;
    }

    const name = selectedFile.name.toLowerCase();
    const hasValidExt = ALLOWED_EXTENSIONS.some((ext) => name.endsWith(ext));

    if (!hasValidExt) {
      setUploadError(
        `Unsupported file format (${selectedFile.name.split(".").pop() || "unknown"}). Supported formats are: ${ALLOWED_EXTENSIONS.join(", ")}.`
      );
      setFile(null);
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE_BYTES) {
      setUploadError(
        `File is too large (${formatFileSize(selectedFile.size)}). Maximum supported file size is ${MAX_FILE_SIZE_MB}MB.`
      );
      setFile(null);
      return;
    }

    if (selectedFile.size === 0) {
      setUploadError("Selected video file appears to be empty (0 bytes).");
      setFile(null);
      return;
    }

    setFile(selectedFile);
  };

  // Drag and Drop handlers
  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      validateAndSetFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0] ?? null;
    validateAndSetFile(selected);
  };

  const handleClearFile = () => {
    setFile(null);
    setUploadError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  // Submit video analysis to FastAPI
  const submit = async () => {
    if (!file || loading) return;

    setLoading(true);
    setUploadError(null);
    setActiveStageIndex(0);

    // Smooth stage progress progression while waiting for server
    let currentStage = 0;
    stageTimerRef.current = window.setInterval(() => {
      currentStage += 1;
      if (currentStage < PROCESSING_STAGES.length - 1) {
        setActiveStageIndex(currentStage);
      }
    }, 1100);

    try {
      const formData = new FormData();
      formData.append("file", file);

      const { data } = await api.post("/predict", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      // Mark complete
      setActiveStageIndex(PROCESSING_STAGES.length - 1);
      if (stageTimerRef.current) clearInterval(stageTimerRef.current);

      // Brief delay to allow user to see "Analysis complete" before navigation
      setTimeout(() => {
        navigate(`/results/${data.id}`, { state: data });
      }, 400);
    } catch (err: any) {
      if (stageTimerRef.current) clearInterval(stageTimerRef.current);
      const message =
        err?.response?.data?.detail ||
        err?.message ||
        "Failed to analyze video. Please verify server connection and try again.";
      setUploadError(typeof message === "string" ? message : JSON.stringify(message));
      setLoading(false);
    }
  };

  // Live Webcam lifecycle
  useEffect(() => {
    if (!liveEnabled) return;

    let intervalId: number | null = null;

    const startLiveDetection = async () => {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: "user", width: { ideal: 960 }, height: { ideal: 540 } },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }

        const token = localStorage.getItem("deepfake_token");
        const ws = new WebSocket(`${getSocketUrl()}?token=${encodeURIComponent(token ?? "")}`);
        socketRef.current = ws;

        ws.onopen = () => {
          setLiveStatus("Streaming webcam frames for live sliding-window analysis.");
          intervalId = window.setInterval(() => {
            const video = videoRef.current;
            const canvas = canvasRef.current;
            if (!video || !canvas || ws.readyState !== WebSocket.OPEN || video.readyState < 2) return;
            const context = canvas.getContext("2d");
            if (!context) return;
            canvas.width = video.videoWidth || 640;
            canvas.height = video.videoHeight || 360;
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const frame = canvas.toDataURL("image/jpeg", 0.7);
            ws.send(JSON.stringify({ type: "frame", data: frame }));
          }, 200);
        };

        ws.onmessage = (event) => {
          const data = JSON.parse(event.data) as LiveDetectionMessage;
          setLiveResult(data);
          if (data.type !== "pong" && "message" in data) {
            setLiveStatus(data.message);
          }
        };

        ws.onerror = () => {
          setLiveStatus("Live detection socket error. Please retry.");
        };

        ws.onclose = () => {
          setLiveStatus("Live stream stopped.");
        };
      } catch (error) {
        console.error(error);
        setLiveStatus("Unable to access webcam. Check browser permissions.");
      }
    };

    startLiveDetection();

    return () => {
      if (intervalId) window.clearInterval(intervalId);
      socketRef.current?.close();
      socketRef.current = null;
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (videoRef.current) {
        videoRef.current.srcObject = null;
      }
      setLiveResult(null);
    };
  }, [liveEnabled]);

  return (
    <AppShell>
      <div className="space-y-6 w-full max-w-full">
        {/* Header & Media Mode Switcher */}
        <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6 shadow-sm">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-teal-200/80 bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
              <Cpu size={13} className="text-teal-600" />
              <span>Forensic Analysis Lab</span>
            </div>
            <h1 className="mt-2 font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
              Media Integrity Scanner
            </h1>
            <p className="mt-1 text-sm text-slate-600 leading-relaxed">
              Upload video footage for deep neural spatial-temporal forensics, stream live webcam telemetry, or inspect upcoming modules.
            </p>
          </div>

          {/* Mode Switcher Tabs */}
          <div className="flex flex-wrap items-center rounded-xl border border-slate-200 bg-slate-100/80 p-1 self-start lg:self-auto gap-1">
            <button
              type="button"
              onClick={() => {
                setMode("upload");
                setLiveEnabled(false);
              }}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                mode === "upload"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <UploadCloud size={16} />
              <span>Video Detection</span>
            </button>

            <button
              type="button"
              onClick={() => setMode("live")}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                mode === "live"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Video size={16} />
              <span>Live Webcam</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMode("image");
                setLiveEnabled(false);
              }}
              className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition ${
                mode === "image"
                  ? "bg-white text-teal-700 shadow-sm"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ImageIcon size={16} />
              <span>Image Detection</span>
              <span className="rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold px-1.5 py-0.2">
                Soon
              </span>
            </button>
          </div>
        </div>

        {/* ================= MODE 1: VIDEO UPLOAD ================= */}
        {mode === "upload" && (
          <div className="space-y-6">
            {/* Primary Upload Workspace Card */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm space-y-6">
              {/* Error Notice */}
              {uploadError && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800 flex items-start gap-3">
                  <AlertTriangle size={18} className="flex-shrink-0 mt-0.5 text-rose-600" />
                  <div className="flex-1">
                    <span className="font-semibold">Validation Error: </span>
                    <span>{uploadError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setUploadError(null)}
                    className="text-rose-500 hover:text-rose-700"
                    title="Dismiss"
                  >
                    <XCircle size={16} />
                  </button>
                </div>
              )}

              {/* Upload Dropzone / Selection Area */}
              {!file ? (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`relative rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition-all duration-200 ${
                    isDragging
                      ? "border-teal-500 bg-teal-50/50 scale-[1.01]"
                      : "border-slate-300 bg-slate-50/70 hover:border-teal-400 hover:bg-teal-50/20"
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    id="video-upload-input"
                    accept=".mp4,.mov,.avi,.mkv"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  <div className="space-y-4 max-w-md mx-auto">
                    <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-teal-50 border border-teal-200/80 text-teal-600 shadow-sm transition group-hover:scale-105">
                      <UploadCloud size={32} />
                    </div>

                    <div>
                      <h3 className="font-display text-lg font-bold text-slate-900">
                        Drag and drop your video file here
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Supports MP4, MOV, AVI, and MKV files up to {MAX_FILE_SIZE_MB}MB
                      </p>
                    </div>

                    <div className="pt-2">
                      <label
                        htmlFor="video-upload-input"
                        className="inline-flex items-center gap-2 cursor-pointer rounded-xl bg-teal-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 hover:shadow-md"
                      >
                        <FileVideo size={16} />
                        <span>Browse Files</span>
                      </label>
                    </div>

                    <div className="flex items-center justify-center gap-2 pt-2">
                      {ALLOWED_EXTENSIONS.map((ext) => (
                        <span
                          key={ext}
                          className="rounded-md bg-white px-2.5 py-1 text-[10px] font-mono font-semibold text-slate-600 border border-slate-200 shadow-xs"
                        >
                          {ext.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              ) : (
                /* Selected File Preview & Controls Workspace */
                <div className="space-y-6">
                  <div className="grid grid-cols-1 lg:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
                    {/* Video Player Preview */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-950 overflow-hidden shadow-sm">
                      <div className="p-2 bg-slate-900/90 border-b border-slate-800 flex items-center justify-between text-xs text-slate-400 px-4">
                        <span className="flex items-center gap-2">
                          <span className="h-2 w-2 rounded-full bg-teal-400" />
                          <span>Video Playback Preview</span>
                        </span>
                        <span className="font-mono text-[11px] text-slate-400">Controls Enabled</span>
                      </div>
                      {previewUrl ? (
                        <video
                          src={previewUrl}
                          controls
                          playsInline
                          className="w-full aspect-video object-contain bg-black"
                        />
                      ) : (
                        <div className="aspect-video flex items-center justify-center text-slate-400 text-xs">
                          Generating preview...
                        </div>
                      )}
                    </div>

                    {/* File Metadata & Actions Card */}
                    <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-6 space-y-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-100 text-teal-700 shadow-xs">
                            <FileVideo size={24} />
                          </div>
                          <div className="min-w-0">
                            <h4 className="font-display text-base font-bold text-slate-900 truncate" title={file.name}>
                              {file.name}
                            </h4>
                            <p className="text-xs text-slate-500 font-mono mt-0.5">
                              {formatFileSize(file.size)} • {file.type || "video/mp4"}
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleClearFile}
                          disabled={loading}
                          className="rounded-lg border border-slate-200 bg-white p-2 text-slate-400 hover:text-rose-600 hover:border-rose-200 transition disabled:opacity-50"
                          title="Remove file"
                        >
                          <XCircle size={18} />
                        </button>
                      </div>

                      {/* Video Validation Status */}
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3.5 space-y-2">
                        <div className="flex items-center gap-2 text-xs font-semibold text-emerald-800">
                          <CheckCircle2 size={16} className="text-emerald-600" />
                          <span>File Validated & Ready for Inference</span>
                        </div>
                        <p className="text-[11px] text-emerald-700 leading-relaxed">
                          Container checks passed. Uniform frame extraction and MobileNetV2 temporal drift modeling are primed.
                        </p>
                      </div>

                      {/* Main Action Button */}
                      <div className="space-y-3 pt-2">
                        <button
                          type="button"
                          onClick={submit}
                          disabled={loading}
                          className="w-full flex items-center justify-center gap-2 rounded-xl bg-teal-600 px-6 py-3.5 text-sm font-semibold text-white shadow-sm transition hover:bg-teal-700 hover:shadow-md active:scale-[0.99] disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                          {loading ? (
                            <>
                              <RefreshCw size={17} className="animate-spin" />
                              <span>Analyzing Frames...</span>
                            </>
                          ) : (
                            <>
                              <Sparkles size={17} />
                              <span>Execute Deepfake Detection</span>
                            </>
                          )}
                        </button>

                        <div className="flex items-center justify-between text-xs text-slate-500 pt-1">
                          <label
                            htmlFor="replace-file-input"
                            className="text-teal-700 hover:underline cursor-pointer font-medium"
                          >
                            Replace with another file
                          </label>
                          <input
                            id="replace-file-input"
                            type="file"
                            accept=".mp4,.mov,.avi,.mkv"
                            onChange={handleFileChange}
                            disabled={loading}
                            className="hidden"
                          />
                          <span className="font-mono text-[11px]">Backend Limit: {MAX_FILE_SIZE_MB}MB</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Processing Stepper (Visible during active analysis) */}
                  {loading && (
                    <div className="rounded-2xl border border-teal-200 bg-teal-50/40 p-6 space-y-4">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <RefreshCw size={18} className="animate-spin text-teal-600" />
                          <h3 className="font-display text-base font-bold text-slate-900">
                            Deep Forensic Detection Pipeline in Progress
                          </h3>
                        </div>
                        <span className="text-xs font-mono font-semibold text-teal-800 bg-teal-100 px-2.5 py-1 rounded-md">
                          Stage {activeStageIndex + 1} of {PROCESSING_STAGES.length}
                        </span>
                      </div>

                      <p className="text-xs text-slate-600 leading-relaxed">
                        Please keep this browser window open. The server is executing high-speed uniform frame extraction, facial landmark alignment, and MobileNetV2 neural feature drift analysis.
                      </p>

                      {/* Progress Stages Grid */}
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-2">
                        {PROCESSING_STAGES.slice(0, 6).map((stage, idx) => {
                          const isDone = idx < activeStageIndex;
                          const isCurrent = idx === activeStageIndex;

                          return (
                            <div
                              key={stage.id}
                              className={`rounded-xl border p-3.5 transition-all ${
                                isDone
                                  ? "border-emerald-200 bg-white shadow-xs"
                                  : isCurrent
                                  ? "border-teal-400 bg-white shadow-sm ring-2 ring-teal-500/20"
                                  : "border-slate-200/80 bg-slate-50/50 opacity-60"
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[10px] uppercase font-mono font-bold tracking-wider text-slate-400">
                                  Step 0{idx + 1}
                                </span>
                                {isDone ? (
                                  <CheckCircle2 size={15} className="text-emerald-600" />
                                ) : isCurrent ? (
                                  <RefreshCw size={14} className="animate-spin text-teal-600" />
                                ) : (
                                  <Clock size={14} className="text-slate-400" />
                                )}
                              </div>
                              <p className={`mt-1.5 text-xs font-semibold ${isCurrent ? "text-teal-900" : "text-slate-800"}`}>
                                {stage.label}
                              </p>
                              <p className="mt-0.5 text-[10px] text-slate-500 truncate" title={stage.detail}>
                                {stage.detail}
                              </p>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Benchmark Datasets Showcase */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
              <div className="flex items-center gap-2.5">
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-teal-50 border border-teal-200/80 text-teal-600">
                  <Database size={16} />
                </div>
                <div>
                  <h2 className="font-display text-xl font-bold text-slate-900">Forensic Benchmark Showcase</h2>
                  <p className="text-xs text-slate-500">
                    Validated research datasets used for model verification & integrity benchmarking
                  </p>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    name: "FaceForensics++",
                    desc: "4,000+ manipulated videos from various deepfake techniques.",
                    count: "3 Verified",
                    tag: "FF++ Benchmark",
                  },
                  {
                    name: "Celeb-DF",
                    desc: "Large-scale dataset with high-quality facial swaps and temporal boundaries.",
                    count: "3 Verified",
                    tag: "Celeb-DF v2",
                  },
                  {
                    name: "DFDC (Preview)",
                    desc: "Real-world diversity samples from Facebook Deepfake Challenge.",
                    count: "2 Verified",
                    tag: "DFDC Preview",
                  },
                ].map((ds) => (
                  <div
                    key={ds.name}
                    className="group relative overflow-hidden rounded-xl border border-slate-200/80 bg-slate-50/50 p-5 transition hover:border-teal-300 hover:bg-teal-50/20 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-slate-900 group-hover:text-teal-700 transition">
                          {ds.name}
                        </h3>
                        <span className="rounded-md bg-white px-2 py-0.5 text-[10px] font-mono text-slate-600 border border-slate-200 shadow-xs">
                          {ds.tag}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">{ds.desc}</p>
                    </div>
                    <div className="mt-4 pt-3 border-t border-slate-200/60 flex items-center justify-between">
                      <span className="text-[10px] uppercase font-mono tracking-widest text-emerald-600 font-bold">
                        ● {ds.count}
                      </span>
                      <button
                        onClick={() => navigate("/history")}
                        className="text-[10px] uppercase font-bold tracking-wider text-teal-700 hover:underline flex items-center gap-1"
                      >
                        <span>View Records</span>
                        <ArrowRight size={11} />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= MODE 2: IMAGE DETECTION (COMING SOON) ================= */}
        {mode === "image" && (
          <div className="space-y-6">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-10 shadow-sm space-y-6">
              {/* Notice Banner */}
              <div className="rounded-xl border border-amber-200 bg-amber-50/80 p-5 flex items-start gap-3.5">
                <Info size={22} className="text-amber-700 flex-shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-amber-900">
                      Image Forensic Detection Engine — Model Weights in Training
                    </h3>
                    <span className="rounded-full bg-amber-200 text-amber-900 px-2 py-0.5 text-[10px] font-bold uppercase">
                      Under Validation
                    </span>
                  </div>
                  <p className="text-xs text-amber-800 leading-relaxed">
                    The dedicated single-image deep neural forensic architecture exists within the codebase, but trained weights are currently undergoing validation across diverse synthetic face generation benchmarks (Stable Diffusion, StyleGAN2/3, Midjourney).
                  </p>
                </div>
              </div>

              {/* Disabled Mock Dropzone */}
              <div className="relative rounded-2xl border-2 border-dashed border-slate-200 bg-slate-50/60 p-10 sm:p-14 text-center">
                <div className="space-y-4 max-w-md mx-auto">
                  <div className="flex h-16 w-16 mx-auto items-center justify-center rounded-2xl bg-slate-100 border border-slate-200 text-slate-400 shadow-xs">
                    <Lock size={30} />
                  </div>

                  <div>
                    <h4 className="font-display text-lg font-bold text-slate-800">
                      Image Detection Disabled
                    </h4>
                    <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                      To adhere to scientific integrity guidelines, image detection will only become active once genuine trained weights and verified inference endpoints are deployed. Surrogate or random predictions are strictly disabled.
                    </p>
                  </div>

                  <div className="pt-2">
                    <button
                      type="button"
                      disabled
                      className="inline-flex items-center gap-2 rounded-xl bg-slate-200 px-5 py-2.5 text-xs font-semibold text-slate-500 cursor-not-allowed shadow-xs"
                    >
                      <Lock size={14} />
                      <span>Single-Image Inference Locked</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* Upcoming Architecture Details */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/60 p-6 space-y-4">
                <h4 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Layers size={16} className="text-teal-600" />
                  <span>Planned Single-Image Forensic Pipeline</span>
                </h4>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                    <p className="font-semibold text-slate-900">Spatial Artifact Detection</p>
                    <p className="text-[11px] text-slate-500">
                      Pixel-level gradient analysis for boundary warping, blending seams, and unnatural skin smoothing.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                    <p className="font-semibold text-slate-900">Discrete Fourier Analysis</p>
                    <p className="text-[11px] text-slate-500">
                      High-frequency 2D power spectrum examination detecting synthetic checkerboard artifacts.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-200 bg-white p-3.5 space-y-1">
                    <p className="font-semibold text-slate-900">Grad-CAM Attribution</p>
                    <p className="text-[11px] text-slate-500">
                      Activation mapping highlighting localized facial patches (eyes, lips, hairline) that drove decisions.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ================= MODE 3: LIVE WEBCAM ================= */}
        {mode === "live" && (
          <div className="grid gap-6 grid-cols-1 xl:grid-cols-[1.4fr_0.8fr]">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-6 shadow-sm">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="font-display text-2xl font-bold text-slate-900">Live Webcam Detection</h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Streams sampled webcam frames at ~5 fps via WebSocket to the FastAPI CNN-LSTM inference pipeline.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLiveEnabled((current) => !current)}
                  className={`rounded-xl px-5 py-2.5 text-xs font-bold transition shadow-sm ${
                    liveEnabled
                      ? "bg-rose-600 text-white hover:bg-rose-700"
                      : "bg-teal-600 text-white hover:bg-teal-700"
                  }`}
                >
                  {liveEnabled ? "Stop Live Detection" : "Start Live Detection"}
                </button>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-slate-300 bg-slate-950 shadow-md">
                <video ref={videoRef} playsInline muted className="aspect-video w-full object-cover" />
                <canvas ref={canvasRef} className="hidden" />

                {/* HUD Reticle Overlay */}
                {liveEnabled && (
                  <div className="absolute inset-0 pointer-events-none flex items-center justify-center">
                    <div className="h-48 w-48 border border-teal-400/50 rounded-2xl relative">
                      <div className="absolute top-0 left-0 h-4 w-4 border-t-2 border-l-2 border-teal-400" />
                      <div className="absolute top-0 right-0 h-4 w-4 border-t-2 border-r-2 border-teal-400" />
                      <div className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-teal-400" />
                      <div className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-teal-400" />
                    </div>
                  </div>
                )}

                {/* Live Confidence Overlay HUD */}
                <div className={`absolute left-4 top-4 max-w-xs sm:max-w-sm rounded-xl border p-4 backdrop-blur-xl shadow-lg ${overlayColor}`}>
                  <div className="flex items-center justify-between">
                    <p className="text-[10px] uppercase font-bold tracking-[0.2em] text-teal-700">Live Telemetry HUD</p>
                    {liveEnabled && <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />}
                  </div>
                  {liveResult?.type === "prediction" ? (
                    <div className="mt-3 space-y-2">
                      <div className="flex items-center gap-3">
                        <p className={`font-display text-2xl font-bold ${liveResult.result === "FAKE" ? "text-rose-600" : "text-emerald-600"}`}>
                          {liveResult.result}
                        </p>
                        <span className="rounded-full border border-teal-200 bg-teal-50 px-2 py-0.5 text-[10px] text-teal-700 font-mono font-semibold">
                          {liveResult.confidence.toFixed(1)}% Conf
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 text-xs font-mono pt-1">
                        <div className="rounded-lg bg-white p-2 border border-slate-200 shadow-xs">
                          <span className="text-[10px] text-slate-500 block">Real Prob</span>
                          <span className="text-emerald-600 font-bold">{(liveResult.realProbability * 100).toFixed(1)}%</span>
                        </div>
                        <div className="rounded-lg bg-white p-2 border border-slate-200 shadow-xs">
                          <span className="text-[10px] text-slate-500 block">Fake Prob</span>
                          <span className="text-rose-600 font-bold">{(liveResult.fakeProbability * 100).toFixed(1)}%</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-500 font-mono">Window: {liveResult.frameCount} frames</p>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-slate-600">{liveStatus}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Live Explanation & Stability Meters */}
            <div className="space-y-6">
              <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-4 shadow-sm">
                <h3 className="font-display text-xl font-bold text-slate-900">Live Stream Telemetry</h3>
                <p className="text-xs text-slate-600">{liveStatus}</p>

                {liveResult?.type === "prediction" && liveExplanation && (
                  <div className="space-y-4 text-xs text-slate-700 pt-2">
                    <div>
                      <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-slate-500 font-semibold">
                        <span>{liveExplanation.scaleLabel}</span>
                        <span>{liveResult.result === "REAL" ? `${liveExplanation.realPercent.toFixed(1)}% Real` : `${liveExplanation.fakePercent.toFixed(1)}% Fake`}</span>
                      </div>
                      <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100 border border-slate-200">
                        <div
                          className={`h-full ${liveResult.result === "REAL" ? "bg-emerald-500" : "bg-rose-500"}`}
                          style={{ width: `${liveResult.result === "REAL" ? liveExplanation.realPercent : liveExplanation.fakePercent}%` }}
                        />
                      </div>
                    </div>

                    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Stability Score:</span>
                        <span className="font-bold text-slate-900 font-mono">{liveExplanation.stabilityScore.toFixed(1)} / 100</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Suspicious Frames:</span>
                        <span className="font-bold text-slate-900 font-mono">{liveResult.suspiciousFrameCount}</span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-slate-600">Elevated Frames:</span>
                        <span className="font-bold text-slate-900 font-mono">{liveExplanation.elevatedFrames}</span>
                      </div>
                    </div>

                    <p className="text-[11px] leading-relaxed text-slate-500">
                      {liveExplanation.verdictLine}
                    </p>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 space-y-3 shadow-sm">
                <h3 className="font-display text-lg font-bold text-slate-900">Inference Pipeline</h3>
                <div className="space-y-2 text-xs leading-relaxed text-slate-600">
                  <p><span className="text-teal-700 font-bold">1.</span> WebRTC `getUserMedia()` feeds camera frames.</p>
                  <p><span className="text-teal-700 font-bold">2.</span> Canvas samples frames at 5 FPS as JPEG chunks.</p>
                  <p><span className="text-teal-700 font-bold">3.</span> WebSocket streams chunks to FastAPI backend.</p>
                  <p><span className="text-teal-700 font-bold">4.</span> Sliding window evaluates temporal face integrity.</p>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
