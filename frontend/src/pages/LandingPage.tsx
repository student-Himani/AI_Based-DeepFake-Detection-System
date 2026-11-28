import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { Brain, Radar, ShieldCheck, Radio, Sparkles, ArrowRight, CheckCircle, Shield, Cpu, Activity, Play } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { InteractiveParticles } from "../components/ui/InteractiveParticles";

const features = [
  {
    icon: Brain,
    title: "Hybrid CNN-LSTM",
    text: "Extracts deep spatial feature maps per frame using EfficientNet and captures micro-temporal inconsistencies across consecutive frames.",
    badge: "Spatial + Temporal",
    badgeColor: "bg-indigo-50 text-indigo-700 border-indigo-200",
    iconBg: "bg-indigo-50 text-indigo-600 border-indigo-200",
  },
  {
    icon: Radar,
    title: "Explainable Grad-CAM",
    text: "Generates visual attention heatmaps, flags suspicious facial boundaries, and builds confidence timelines for forensic auditability.",
    badge: "Explainable AI",
    badgeColor: "bg-cyan-50 text-cyan-700 border-cyan-200",
    iconBg: "bg-cyan-50 text-cyan-600 border-cyan-200",
  },
  {
    icon: ShieldCheck,
    title: "Enterprise Grade",
    text: "Cryptographic token verification, rate-limited endpoints, validated upload schemas, and containerized deployment.",
    badge: "Production Ready",
    badgeColor: "bg-emerald-50 text-emerald-700 border-emerald-200",
    iconBg: "bg-emerald-50 text-emerald-600 border-emerald-200",
  },
];

const stats = [
  { value: "98.4%", label: "Benchmark Accuracy", hint: "FaceForensics++ dataset" },
  { value: "< 42ms", label: "Inference Latency", hint: "Per-frame sequence pass" },
  { value: "20+", label: "Temporal Frame Depth", hint: "Bidirectional LSTM window" },
  { value: "100%", label: "Explainable Artifacts", hint: "Grad-CAM visual proofs" },
];

export function LandingPage() {
  const { user } = useAuth();

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-800 flex flex-col justify-between selection:bg-indigo-500 selection:text-white relative overflow-hidden">
      {/* Interactive Constellation Particle Canvas Background */}
      <InteractiveParticles className="z-0 opacity-70" />

      {/* Ambient background glow orbs */}
      <div className="absolute top-[-8%] right-[-5%] w-[600px] h-[600px] rounded-full bg-gradient-to-br from-indigo-200/35 to-cyan-100/25 blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-[-8%] left-[-5%] w-[600px] h-[600px] rounded-full bg-gradient-to-tr from-cyan-200/25 to-indigo-100/25 blur-3xl pointer-events-none -z-10" />

      {/* Top Header */}
      <header className="w-full max-w-7xl mx-auto px-6 py-5 flex items-center justify-between z-20">
        <Link to="/" className="group flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-glowIndigo transition group-hover:scale-105">
            <Radio className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-display text-xl font-bold tracking-tight text-slate-900 group-hover:text-indigo-600 transition">
                DeepSight AI
              </span>
              <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[10px] font-bold text-indigo-700 border border-indigo-200 uppercase tracking-wider">
                v2.4
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium tracking-wide">AI Forensics Platform</p>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {user ? (
            <Link
              to="/dashboard"
              className="flex items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-md hover:scale-[1.02]"
            >
              <span>Go to Dashboard</span>
              <ArrowRight size={14} />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="rounded-xl border border-slate-200 bg-white/80 px-5 py-2.5 text-xs font-semibold text-slate-700 backdrop-blur-md shadow-sm transition hover:border-slate-300 hover:bg-white hover:text-slate-900"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="rounded-xl bg-indigo-600 px-5 py-2.5 text-xs font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-md hover:scale-[1.02]"
              >
                Get Started
              </Link>
            </>
          )}
        </div>
      </header>

      {/* Centered Hero Section with Ambient Particles */}
      <section className="w-full max-w-5xl mx-auto flex-1 px-6 py-12 lg:py-20 flex flex-col items-center justify-center text-center z-10">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="space-y-6 flex flex-col items-center"
        >
          {/* Top Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-indigo-200/80 bg-white/90 px-4 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm backdrop-blur-md">
            <Sparkles size={14} className="text-indigo-600 animate-pulse" />
            <span>Multi-Layer Spatial & Temporal Video Forensics</span>
          </div>

          {/* Grand Headline */}
          <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-slate-900 leading-[1.12] max-w-4xl">
            Detect manipulated videos with{" "}
            <span className="bg-gradient-to-r from-indigo-600 via-purple-600 to-cyan-500 bg-clip-text text-transparent">
              forensic depth
            </span>{" "}
            and production UX.
          </h1>

          {/* Subtitle */}
          <p className="max-w-2xl text-base sm:text-lg text-slate-600 leading-relaxed font-normal">
            Upload media files or stream live webcam feeds. Extract MTCNN facial sequences, classify spatial and temporal anomalies via Hybrid CNN-LSTM, and inspect explainable Grad-CAM heatmaps in real time.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-wrap items-center justify-center gap-4 pt-4">
            <Link
              to={user ? "/dashboard" : "/register"}
              className="flex items-center gap-2.5 rounded-xl bg-indigo-600 px-8 py-4 text-sm font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-lg hover:scale-[1.02]"
            >
              <span>{user ? "Open Workstation" : "Launch Forensic Console"}</span>
              <ArrowRight size={16} />
            </Link>
            <Link
              to="/dashboard"
              className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 px-7 py-4 text-sm font-semibold text-slate-700 shadow-sm backdrop-blur-md transition hover:border-indigo-300 hover:bg-white hover:text-indigo-600"
            >
              <Play size={15} className="text-indigo-600" />
              <span>Live Demo Workstation</span>
            </Link>
          </div>

          {/* Quick trust metrics */}
          <div className="pt-4 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 font-medium">
            <div className="flex items-center gap-2">
              <CheckCircle size={15} className="text-emerald-600" />
              <span>Zero model latency bottlenecks</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle size={15} className="text-emerald-600" />
              <span>Explainable Grad-CAM visual heatmaps</span>
            </div>
            <div className="flex items-center gap-2">
              <CheckCircle size={15} className="text-indigo-600" />
              <span>Interactive particle telemetry</span>
            </div>
          </div>
        </motion.div>

        {/* Stats Strip */}
        <div className="mt-14 w-full grid grid-cols-2 md:grid-cols-4 gap-4">
          {stats.map((s, idx) => (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, delay: 0.1 * idx }}
              className="rounded-2xl border border-slate-200/80 bg-white/90 p-5 shadow-sm backdrop-blur-md text-left"
            >
              <div className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
                {s.value}
              </div>
              <div className="text-xs font-semibold text-slate-700 mt-1">{s.label}</div>
              <div className="text-[11px] text-slate-400 mt-0.5">{s.hint}</div>
            </motion.div>
          ))}
        </div>

        {/* Feature Highlights Grid */}
        <div className="mt-8 w-full grid gap-6 grid-cols-1 md:grid-cols-3 text-left">
          {features.map(({ icon: Icon, title, text, badge, badgeColor, iconBg }, idx) => (
            <motion.div
              key={title}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.15 * idx }}
              className="card-hover group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-7 shadow-sm flex flex-col justify-between"
            >
              <div>
                <div className="flex items-center justify-between">
                  <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border ${iconBg} shadow-sm transition group-hover:scale-105`}>
                    <Icon size={24} />
                  </div>
                  <span className={`rounded-full px-3 py-1 text-[11px] font-semibold border ${badgeColor}`}>
                    {badge}
                  </span>
                </div>
                <h2 className="mt-5 font-display text-xl font-bold text-slate-900 group-hover:text-indigo-600 transition">
                  {title}
                </h2>
                <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                  {text}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer className="w-full max-w-7xl mx-auto px-6 py-6 border-t border-slate-200/80 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 z-10 mt-8">
        <p>© 2026 DeepSight AI Forensic Workstation • Built for Next-Generation Media Integrity</p>
        <div className="flex items-center gap-5 text-slate-600 font-medium">
          <Link to="/login" className="hover:text-indigo-600 transition">Login</Link>
          <Link to="/register" className="hover:text-indigo-600 transition">Register</Link>
          <Link to="/dashboard" className="hover:text-indigo-600 transition">Dashboard</Link>
        </div>
      </footer>
    </div>
  );
}
