import { motion } from "framer-motion";
import { LucideIcon } from "lucide-react";

type StatCardProps = {
  label: string;
  value: string;
  hint: string;
  icon?: LucideIcon;
  trend?: string;
  trendUp?: boolean;
  accent?: "cyber" | "alert" | "glow" | "default";
};

export function StatCard({ label, value, hint, icon: Icon, trend, trendUp, accent = "default" }: StatCardProps) {
  const accentColors = {
    cyber: "text-teal-600 border-teal-200/80 bg-teal-50/80",
    alert: "text-red-600 border-red-200/80 bg-red-50/80",
    glow: "text-sky-600 border-sky-200/80 bg-sky-50/80",
    default: "text-slate-600 border-slate-200 bg-slate-50",
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="group relative overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm card-hover"
    >
      <div className="flex items-center justify-between">
        <p className="text-xs uppercase tracking-wider text-slate-500 font-semibold">{label}</p>
        {Icon && (
          <div className={`flex h-9 w-9 items-center justify-center rounded-xl border ${accentColors[accent]}`}>
            <Icon size={18} />
          </div>
        )}
      </div>

      <div className="mt-4 flex items-baseline justify-between">
        <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900">{value}</p>
        {trend && (
          <span
            className={`text-xs font-semibold px-2 py-0.5 rounded-md border ${
              trendUp ? "text-emerald-700 bg-emerald-50 border-emerald-200" : "text-red-700 bg-red-50 border-red-200"
            }`}
          >
            {trend}
          </span>
        )}
      </div>

      <p className="mt-2 text-xs text-slate-500 leading-normal">{hint}</p>
    </motion.div>
  );
}

