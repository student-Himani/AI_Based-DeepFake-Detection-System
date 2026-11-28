import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import {
  Activity,
  FileClock,
  LayoutDashboard,
  LogOut,
  ShieldAlert,
  UploadCloud,
  SplitSquareHorizontal,
  Menu,
  X,
  Radio,
  PlusCircle,
  ExternalLink,
} from "lucide-react";
import { UserButton } from "@clerk/clerk-react";
import { useAuth } from "../../context/AuthContext";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, tag: "Overview" },
  { to: "/upload", label: "Analyze", icon: UploadCloud, tag: "Forensic Scan" },
  { to: "/compare", label: "Model Compare", icon: SplitSquareHorizontal, tag: "CNN vs LSTM" },
  { to: "/analytics", label: "Analytics", icon: Activity, tag: "Telemetry" },
  { to: "/history", label: "History", icon: FileClock, tag: "Dossier Logs" },
  { to: "/admin", label: "Admin", icon: ShieldAlert, tag: "System Health" },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const { logout, user, isClerk } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="h-screen w-screen overflow-hidden flex flex-col lg:flex-row bg-[#F8FAFC] text-slate-800 antialiased">
      {/* Mobile Top Navigation Header */}
      <header className="lg:hidden flex items-center justify-between border-b border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-md z-30">
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white shadow-sm">
            <Radio className="h-5 w-5 animate-pulse" />
          </div>
          <div>
            <span className="font-display font-bold text-lg leading-tight tracking-tight text-slate-900">DeepSight AI</span>
            <span className="block text-[10px] uppercase tracking-widest text-indigo-600 font-semibold">Workstation</span>
          </div>
        </Link>

        <div className="flex items-center gap-3">
          {isClerk && <UserButton />}
          <button
            type="button"
            onClick={handleLogout}
            title="Log Out"
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:text-rose-600 hover:border-rose-200"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Logout</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-600 hover:text-slate-900"
            aria-label="Toggle Navigation Menu"
          >
            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </header>

      {/* Mobile Navigation Drawer Overlay */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 top-[61px] z-40 bg-white/95 backdrop-blur-xl p-6 flex flex-col justify-between overflow-y-auto animate-in fade-in slide-in-from-top-4 duration-200">
          <div className="space-y-6">
            <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700 font-medium">
              <span className="h-2 w-2 rounded-full bg-emerald-500 animate-ping" />
              <span>Neural Engine Online • 24ms</span>
            </div>

            <nav className="space-y-1.5">
              {navItems.map(({ to, label, icon: Icon, tag }) => (
                <NavLink
                  key={to}
                  to={to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={({ isActive }) =>
                    `flex items-center justify-between rounded-xl px-4 py-3 text-sm font-medium transition ${
                      isActive
                        ? "bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200 shadow-sm"
                        : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    }`
                  }
                >
                  <div className="flex items-center gap-3">
                    <Icon size={18} />
                    <span>{label}</span>
                  </div>
                  <span className="text-[10px] uppercase tracking-wider text-slate-400">{tag}</span>
                </NavLink>
              ))}
            </nav>

            <Link
              to="/upload"
              onClick={() => setMobileMenuOpen(false)}
              className="flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
            >
              <PlusCircle size={18} />
              <span>New Analysis Scan</span>
            </Link>
          </div>

          <div className="mt-8 border-t border-slate-200 pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-slate-900">{user?.name || "Analyst"}</p>
                <p className="text-xs text-slate-500">{user?.email}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-rose-200 bg-rose-50/80 px-4 py-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition shadow-sm"
            >
              <LogOut size={16} />
              <span>Sign Out / Log Out</span>
            </button>
          </div>
        </div>
      )}

      {/* Desktop Fixed Full-Height Sidebar Dock */}
      <aside className="hidden lg:flex w-72 h-screen flex-shrink-0 flex-col justify-between border-r border-slate-200/90 bg-white p-5 z-20 select-none shadow-[2px_0_12px_rgba(0,0,0,0.02)]">
        <div className="space-y-6">
          {/* Logo & Platform Info */}
          <div>
            <Link to="/" className="group flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-indigo-600 text-white shadow-glowIndigo transition group-hover:scale-105">
                <Radio className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-xl font-bold tracking-tight text-slate-900 group-hover:text-indigo-600 transition">
                    DeepSight
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-[9px] font-bold text-indigo-700 uppercase tracking-wider border border-indigo-200">
                    v2.4
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 font-medium">Forensic Workstation</p>
              </div>
            </Link>
          </div>

          {/* Engine Status Pill */}
          <div className="flex items-center justify-between rounded-xl border border-emerald-200/80 bg-emerald-50/70 px-3.5 py-2.5">
            <div className="flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
              </span>
              <span className="text-xs font-semibold text-emerald-800">Neural Core Active</span>
            </div>
            <span className="font-mono text-[10px] text-emerald-700 font-semibold">24ms</span>
          </div>

          {/* Quick Action Button */}
          <Link
            to="/upload"
            className="group flex items-center justify-between rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-glowIndigo transition hover:bg-indigo-700 hover:shadow-md"
          >
            <div className="flex items-center gap-2">
              <PlusCircle size={17} className="transition group-hover:rotate-90" />
              <span>New Analysis</span>
            </div>
            <span className="rounded-md bg-white/20 px-1.5 py-0.5 text-[10px] font-mono font-medium">Ctrl+N</span>
          </Link>

          {/* Navigation Links */}
          <div className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.2em] text-slate-400">
              Navigation
            </p>
            <nav className="mt-2 space-y-1">
              {navItems.map(({ to, label, icon: Icon, tag }) => {
                const isActive = location.pathname === to;
                return (
                  <NavLink
                    key={to}
                    to={to}
                    className={
                      `group relative flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                        isActive
                          ? "bg-indigo-50 text-indigo-700 font-semibold border border-indigo-200/80 shadow-sm"
                          : "text-slate-600 hover:bg-slate-100/70 hover:text-slate-900 border border-transparent"
                      }`
                    }
                  >
                    <div className="flex items-center gap-3">
                      <Icon
                        size={18}
                        className={`transition-colors ${isActive ? "text-indigo-600" : "text-slate-400 group-hover:text-slate-700"}`}
                      />
                      <span>{label}</span>
                    </div>
                    {isActive ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-indigo-600" />
                    ) : (
                      <span className="text-[10px] text-slate-400 font-medium group-hover:text-slate-600 hidden group-hover:inline-block transition">
                        {tag}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
          </div>
        </div>

        {/* User Profile & Dedicated Logout Footer */}
        <div className="space-y-2.5">
          {/* External Landing Link */}
          <Link
            to="/"
            className="flex items-center justify-between rounded-xl border border-slate-200/70 bg-slate-50/70 px-3.5 py-2 text-xs font-medium text-slate-500 transition hover:border-slate-300 hover:bg-slate-100 hover:text-slate-800"
          >
            <span>Landing Page</span>
            <ExternalLink size={14} />
          </Link>

          {/* Profile Card */}
          <div className="rounded-2xl border border-slate-200/90 bg-slate-50/70 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <p className="truncate text-sm font-semibold text-slate-900">{user?.name || "Analyst"}</p>
                  <span className="rounded-full bg-indigo-100 px-1.5 py-0.2 text-[9px] font-mono font-bold uppercase text-indigo-800 border border-indigo-200">
                    Pro
                  </span>
                </div>
                <p className="truncate text-xs text-slate-500">{user?.email || "analyst@deepsight.ai"}</p>
              </div>
              {isClerk && <UserButton />}
            </div>

            {/* Dedicated Clear Sign Out / Log Out Button */}
            <button
              type="button"
              onClick={handleLogout}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50/60 shadow-sm transition"
            >
              <LogOut size={14} className="text-slate-400 group-hover:text-rose-500" />
              <span>Log Out</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Main Workstation Scrollable Viewport */}
      <main className="flex-1 h-screen overflow-y-auto p-4 sm:p-6 lg:p-8 space-y-6">
        {children}
      </main>
    </div>
  );
}
