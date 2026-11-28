import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, Radio } from "lucide-react";
import { SignIn, SignUp } from "@clerk/clerk-react";
import { useAuth } from "../context/AuthContext";
import { InteractiveParticles } from "../components/ui/InteractiveParticles";

type AuthMode = "login" | "register";

export function AuthPage({ mode }: { mode: AuthMode }) {
  const { login, signup, isClerk } = useAuth();
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const navigate = useNavigate();

  const clerkAppearance = {
    variables: {
      colorPrimary: "#4f46e5",
      colorBackground: "#ffffff",
      colorText: "#0f172a",
      colorTextSecondary: "#64748b",
      colorInputBackground: "#f8fafc",
      colorInputText: "#0f172a",
      borderRadius: "0.875rem",
      fontFamily: "Inter, sans-serif",
    },
    elements: {
      card: "border border-slate-200/90 shadow-xl bg-white/95 backdrop-blur-xl rounded-2xl p-6 sm:p-8",
      headerTitle: "font-display text-2xl font-bold text-slate-900 tracking-tight",
      headerSubtitle: "text-slate-600 text-sm",
      formButtonPrimary: "bg-indigo-600 text-white hover:bg-indigo-700 font-semibold transition shadow-glowIndigo py-3",
      socialButtonsBlockButton: "border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 transition shadow-sm",
      socialButtonsBlockButtonText: "text-slate-700 font-medium text-sm",
      dividerLine: "bg-slate-200",
      dividerText: "text-slate-400 text-xs uppercase tracking-widest",
      formFieldLabel: "text-slate-700 text-xs uppercase tracking-wider font-semibold",
      formFieldInput: "border border-slate-200 bg-slate-50/80 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 text-slate-900",
      footerActionLink: "text-indigo-600 hover:text-indigo-700 font-semibold",
      footer: "border-t border-slate-100 mt-4 pt-4",
    },
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      if (mode === "login") {
        await login(form.email, form.password);
      } else {
        await signup(form.name, form.email, form.password);
      }
      navigate("/dashboard");
    } catch (err: any) {
      if (!err.response) {
        setError("Unable to connect to the server. Please ensure the backend is running.");
      } else if (err.response.status === 401) {
        setError(err.response.data?.detail || "Invalid credentials. Please check your email and password.");
      } else if (err.response.status === 409) {
        setError(err.response.data?.detail || "An account with this email already exists.");
      } else if (err.response.status >= 500) {
        setError("Something went wrong on the server. Please try again.");
      } else if (err.response?.data?.detail) {
        const detail = err.response.data.detail;
        if (Array.isArray(detail)) {
          setError(detail.map((d: any) => d.msg).join(", "));
        } else {
          setError(String(detail));
        }
      } else {
        setError("An error occurred during authentication. Please try again.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-screen bg-[#F8FAFC] flex flex-col justify-between overflow-x-hidden selection:bg-indigo-500 selection:text-white relative">
      {/* Interactive Constellation Particle Background Animation */}
      <InteractiveParticles className="z-0 opacity-75" />

      {/* Ambient Radial Gradient Glows */}
      <div className="absolute top-[-10%] right-[-5%] w-[500px] h-[500px] rounded-full bg-gradient-to-br from-indigo-200/30 to-cyan-100/25 blur-3xl pointer-events-none -z-10" />
      <div className="absolute bottom-[-10%] left-[-5%] w-[500px] h-[500px] rounded-full bg-gradient-to-tr from-cyan-200/25 to-indigo-100/25 blur-3xl pointer-events-none -z-10" />

      {/* Top Floating Navigation Bar */}
      <header className="w-full max-w-7xl mx-auto px-6 py-6 flex items-center justify-between z-20">
        <Link to="/" className="group flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-glowIndigo transition group-hover:scale-105">
            <Radio className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <span className="font-display font-bold text-xl text-slate-900 tracking-tight group-hover:text-indigo-600 transition">
              DeepSight AI
            </span>
            <span className="block text-[10px] uppercase tracking-widest text-indigo-600 font-semibold">
              Forensic Lab
            </span>
          </div>
        </Link>

        <Link
          to="/"
          className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white/90 backdrop-blur-md px-4 py-2 text-xs font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:text-indigo-600"
        >
          <ArrowLeft size={14} />
          <span>Back to Home</span>
        </Link>
      </header>

      {/* Main Centered Login Box (Left Content Removed as Requested) */}
      <main className="w-full max-w-md mx-auto flex-1 px-4 py-8 flex flex-col justify-center items-center z-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="w-full"
        >
          {isClerk ? (
            <div className="w-full">
              {mode === "login" ? (
                <SignIn
                  routing="path"
                  path="/login"
                  signUpUrl="/register"
                  forceRedirectUrl="/dashboard"
                  fallbackRedirectUrl="/dashboard"
                  signUpForceRedirectUrl="/dashboard"
                  signUpFallbackRedirectUrl="/dashboard"
                  appearance={clerkAppearance}
                />
              ) : (
                <SignUp
                  routing="path"
                  path="/register"
                  signInUrl="/login"
                  forceRedirectUrl="/dashboard"
                  fallbackRedirectUrl="/dashboard"
                  signInForceRedirectUrl="/dashboard"
                  signInFallbackRedirectUrl="/dashboard"
                  appearance={clerkAppearance}
                />
              )}
            </div>
          ) : (
            <form
              onSubmit={onSubmit}
              className="w-full rounded-2xl border border-slate-200/90 bg-white/95 backdrop-blur-xl p-8 space-y-6 shadow-xl"
            >
              <div>
                <p className="text-xs uppercase tracking-[0.2em] text-indigo-600 font-semibold">
                  {mode === "login" ? "Authentication" : "Register Account"}
                </p>
                <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900">
                  {mode === "login" ? "Welcome Back" : "Create Account"}
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {mode === "login"
                    ? "Enter your credentials to access the forensic workstation"
                    : "Fill in your details to initialize your analyst account"}
                </p>
              </div>

              {error && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-700">
                  {error}
                </div>
              )}

              <div className="space-y-4">
                {mode === "register" && (
                  <div className="space-y-1.5">
                    <label className="text-xs uppercase tracking-wider text-slate-700 font-semibold">
                      Full Name
                    </label>
                    <input
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none transition"
                      placeholder="e.g. Alex Hunter"
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                    />
                  </div>
                )}
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-slate-700 font-semibold">
                    Email Address
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none transition"
                    placeholder="analyst@domain.com"
                    type="email"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider text-slate-700 font-semibold">
                    Password
                  </label>
                  <input
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-indigo-500 focus:bg-white focus:ring-1 focus:ring-indigo-500 outline-none transition"
                    placeholder="••••••••••••"
                    type="password"
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full rounded-xl bg-indigo-600 py-3 text-sm font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-md hover:scale-[1.01] disabled:opacity-50"
              >
                {loading ? "Authenticating..." : mode === "login" ? "Sign In to Workstation" : "Create Account"}
              </button>

              <div className="text-center pt-1 border-t border-slate-100">
                {mode === "login" ? (
                  <p className="text-xs text-slate-500">
                    Don't have an account?{" "}
                    <Link to="/register" className="text-indigo-600 font-semibold hover:underline">
                      Sign up
                    </Link>
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    Already registered?{" "}
                    <Link to="/login" className="text-indigo-600 font-semibold hover:underline">
                      Log in
                    </Link>
                  </p>
                )}
              </div>
            </form>
          )}
        </motion.div>
      </main>

      {/* Footer Info */}
      <footer className="w-full max-w-7xl mx-auto px-6 py-4 text-center text-xs text-slate-500 z-10">
        <p>© 2026 DeepSight AI • Forensic Video Integrity Architecture • Powered by CNN-LSTM & Explainable Grad-CAM</p>
      </footer>
    </div>
  );
}
