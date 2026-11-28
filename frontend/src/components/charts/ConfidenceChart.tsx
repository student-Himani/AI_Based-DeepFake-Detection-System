import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity } from "lucide-react";

type ConfidenceChartProps = {
  data: { frameIndex: number; score: number }[];
  title?: string;
};

export function ConfidenceChart({ data, title = "Temporal Anomaly & Confidence Timeline" }: ConfidenceChartProps) {
  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-white p-6 sm:p-8 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-50 border border-indigo-200/80 text-indigo-600 shadow-sm">
            <Activity size={18} />
          </div>
          <div>
            <h3 className="font-display text-xl font-bold text-slate-900">{title}</h3>
            <p className="text-xs text-slate-500">Frame-by-frame anomaly score progression across sampled video window</p>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs font-mono text-slate-500">
          <span className="flex items-center gap-1.5 font-sans font-medium text-slate-700">
            <span className="h-2 w-2 rounded-full bg-indigo-600" />
            Anomaly Score
          </span>
          <span className="rounded-md bg-slate-100 px-2 py-0.5 border border-slate-200 text-slate-600 font-medium">
            {data.length} Sampled Frames
          </span>
        </div>
      </div>

      <div className="mt-6 h-72 sm:h-80 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart data={data} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
            <defs>
              <linearGradient id="indigoArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#4F46E5" stopOpacity={0.28} />
                <stop offset="70%" stopColor="#4F46E5" stopOpacity={0.04} />
                <stop offset="100%" stopColor="#4F46E5" stopOpacity={0.0} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#F1F5F9" strokeDasharray="3 3" vertical={false} />
            <XAxis
              dataKey="frameIndex"
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              tickFormatter={(v) => `F-${v}`}
            />
            <YAxis
              stroke="#94A3B8"
              fontSize={11}
              tickLine={false}
              domain={[0, 1]}
              tickFormatter={(v) => `${(v * 100).toFixed(0)}%`}
            />
            <Tooltip
              content={({ active, payload, label }) => {
                if (active && payload && payload.length) {
                  const score = Number(payload[0].value);
                  const isHigh = score >= 0.5;
                  return (
                    <div className="rounded-xl border border-slate-200/90 bg-white p-3.5 shadow-md">
                      <p className="text-[11px] font-mono text-slate-500 uppercase tracking-wider">
                        Frame #{label}
                      </p>
                      <div className="mt-1.5 flex items-baseline gap-2">
                        <span className={`font-display text-lg font-bold ${isHigh ? "text-rose-600" : "text-emerald-700"}`}>
                          {(score * 100).toFixed(1)}%
                        </span>
                        <span className={`text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded border ${
                          isHigh ? "bg-rose-50 text-rose-700 border-rose-200" : "bg-emerald-50 text-emerald-700 border-emerald-200"
                        }`}>
                          {isHigh ? "Manipulated Cue" : "Authentic"}
                        </span>
                      </div>
                    </div>
                  );
                }
                return null;
              }}
            />
            <Area
              type="monotone"
              dataKey="score"
              stroke="#4F46E5"
              strokeWidth={2.5}
              fill="url(#indigoArea)"
              dot={{ r: 3, fill: "#FFFFFF", stroke: "#4F46E5", strokeWidth: 2 }}
              activeDot={{ r: 6, fill: "#4F46E5", stroke: "#FFFFFF", strokeWidth: 2 }}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

