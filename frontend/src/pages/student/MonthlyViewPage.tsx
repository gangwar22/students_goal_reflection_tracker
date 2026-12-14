import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Calendar,
  TrendingUp,
  AlertOctagon,
  BrainCircuit,
  RefreshCw,
  RotateCcw,
  ArrowRight,
  CheckCircle2,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
} from "recharts";
import { getTodayString } from "@/lib/date-utils";
import { apiFetch } from "@/lib/api";

export default function MonthlyViewPage() {
  const [selectedMonth, setSelectedMonth] = useState("");
  const [data, setData] = useState<any>(null);
  const [mentorMonthlyGoals, setMentorMonthlyGoals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    const today = getTodayString();
    setSelectedMonth(today.substring(0, 7));
  }, []);

  const fetchMonthlyData = async (month: string) => {
    setLoading(true);
    try {
      const [repRes, mgRes] = await Promise.all([
        apiFetch(`/api/reports/monthly?month=${month}`),
        apiFetch(`/api/monthly-goals?month=${month}`),
      ]);
      const json = await repRes.json();
      setData(json);

      if (mgRes.ok) {
        const mgJson = await mgRes.json();
        setMentorMonthlyGoals(mgJson.monthlyGoals || []);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (selectedMonth) {
      fetchMonthlyData(selectedMonth);
    }
  }, [selectedMonth]);

  const handleRefreshMonthly = async () => {
    if (!selectedMonth) return;
    setRefreshing(true);
    try {
      const res = await apiFetch("/api/reports/monthly", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ month: selectedMonth }),
      });
      const json = await res.json();
      setData(json);
      setToast("Monthly summary regenerated and saved.");
      setTimeout(() => setToast(null), 3000);
    } finally {
      setRefreshing(false);
    }
  };

  const handleCarryForward = async (goalId: string, title: string) => {
    try {
      const res = await apiFetch("/api/weekly-goals/carry-forward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Carry forward failed");
      setToast(`Carried forward "${title}" into your current week!`);
      setTimeout(() => setToast(null), 3500);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const trendData =
    data?.weeks?.map((w: any, idx: number) => ({
      name: `Week ${idx + 1} (${w.weekStart.slice(5)})`,
      Achievement: w.percent !== null ? Math.round(w.percent) : null,
      GoalCount: w.goalCount,
    })) || [];

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
      {/* Month Picker Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">
            <Calendar className="w-3.5 h-3.5" />
            <span>Monthly Rollup &amp; Trajectory</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Monthly Habit View</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aggregated performance of all weeks ending in {selectedMonth}.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          <label className="text-xs font-semibold text-slate-600">Month:</label>
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="flex-1 sm:flex-none px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium bg-slate-50 text-slate-900"
          />
          <button
            onClick={handleRefreshMonthly}
            disabled={refreshing}
            className="w-full sm:w-auto inline-flex items-center justify-center px-3.5 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${refreshing ? "animate-spin" : ""}`} />
            Regenerate Rollup
          </button>
        </div>
      </div>

      {toast && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Mentor / School Monthly Goals (e.g. SOB Monthly Goals) */}
      {mentorMonthlyGoals.length > 0 && (
        <div className="bg-white rounded-2xl border border-amber-200 p-6 shadow-sm space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Monthly Goals from Mentor ({mentorMonthlyGoals[0].school} &bull; {selectedMonth})
              </h3>
              <p className="text-xs text-slate-500">
                Monthly targets assigned to you by your Mentor
              </p>
            </div>
            <Link
              to="/app/weekly-goals"
              className="text-xs font-semibold text-blue-600 hover:text-blue-700 shrink-0"
            >
              Add to Weekly Plan &rarr;
            </Link>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {mentorMonthlyGoals.map((mg) => (
              <div
                key={mg.id}
                className="p-4 rounded-xl border border-amber-200/70 bg-amber-50/40 space-y-1.5"
              >
                <div className="flex items-center justify-between text-[10px]">
                  <span className="font-bold px-2 py-0.5 rounded bg-white text-amber-800 border border-amber-200">
                    {mg.category} &bull; {mg.priority}
                  </span>
                  <span className="text-slate-500">By {mg.createdBy}</span>
                </div>
                <h4 className="text-sm font-bold text-slate-900">{mg.title}</h4>
                {mg.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">{mg.description}</p>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Monthly Weighted Average
          </span>
          <div className="text-3xl font-extrabold text-blue-600 mt-1">
            {data?.monthlyPercent ? `${Math.round(data.monthlyPercent)}%` : "N/A"}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            {data?.calculationFormula || "Weighted by goal count per week"}
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Weeks Recorded
          </span>
          <div className="text-3xl font-extrabold text-slate-900 mt-1">
            {data?.totalWeeks || 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Weeks ending in this month
          </p>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Missed Items
          </span>
          <div className="text-3xl font-extrabold text-rose-600 mt-1">
            {data?.repeatedMisses?.length || 0}
          </div>
          <p className="text-[11px] text-slate-400 mt-1">
            Bottlenecks across this month
          </p>
        </div>
      </div>

      {/* Trend Line Chart */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">Weekly Achievement Trend</h3>
            <p className="text-xs text-slate-500">Historical velocity across weeks of the month</p>
          </div>
          <TrendingUp className="w-5 h-5 text-blue-600" />
        </div>

        {loading ? (
          <div className="text-center py-12 text-slate-400 text-xs">Loading trend...</div>
        ) : trendData.length > 0 ? (
          <div className="h-64 w-full pt-4">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={trendData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Line
                  type="monotone"
                  dataKey="Achievement"
                  stroke="#2563eb"
                  strokeWidth={3}
                  dot={{ r: 5, fill: "#2563eb" }}
                  activeDot={{ r: 7 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="text-center py-12 text-slate-400 text-xs">
            No completed weeks recorded in this month yet.
          </div>
        )}
      </div>

      {/* Weeks as Cards Grid */}
      <div className="space-y-3">
        <h3 className="text-base font-bold text-slate-900">All Weeks in Month</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {data?.weeks?.map((w: any, idx: number) => (
            <div
              key={w.weekId || idx}
              className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm space-y-3 hover:border-blue-200 transition"
            >
              <div className="flex items-start justify-between">
                <div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-50 text-blue-700">
                    Week {idx + 1}
                  </span>
                  <h4 className="text-sm font-bold text-slate-900 mt-1">
                    {w.weekStart} &rarr; {w.weekEnd}
                  </h4>
                  <span className="text-xs text-slate-500">{w.goalCount} weekly goals</span>
                </div>
                <div className="text-right">
                  <span className="text-2xl font-black text-slate-900">
                    {w.percent !== null ? `${Math.round(w.percent)}%` : "N/A"}
                  </span>
                  <span className="block text-[10px] text-slate-400">Score</span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-100 space-y-1">
                {w.goals?.map((g: any) => (
                  <div key={g.id} className="text-xs text-slate-600 flex items-center justify-between">
                    <span className="truncate max-w-xs">• {g.title}</span>
                    <span className="text-[11px] text-slate-400">{g.category}</span>
                  </div>
                ))}
              </div>

              <div className="pt-2 text-right">
                <Link
                  to={`/app/reports?weekId=${w.weekId}`}
                  className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-800"
                >
                  Open Weekly Report
                  <ArrowRight className="w-3.5 h-3.5 ml-1" />
                </Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Repeated Misses & Monthly Learning Summary */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center space-x-2 text-rose-700 font-bold text-sm">
            <AlertOctagon className="w-4 h-4 text-rose-600" />
            <span>Repeated Misses Across Month</span>
          </div>
          {!data?.repeatedMisses || data.repeatedMisses.length === 0 ? (
            <p className="text-xs text-slate-500 italic">No recurring blockers detected this month.</p>
          ) : (
            <ul className="space-y-2 text-xs text-slate-700">
              {data.repeatedMisses.map((rm: any, i: number) => (
                <li key={i} className="p-3 bg-rose-50/60 border border-rose-100 rounded-xl space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="font-semibold text-rose-900">
                      {rm.title} {rm.count > 1 && <span className="text-[10px] font-bold">({rm.count}×)</span>}
                    </div>
                    {rm.goalId && (
                      <button
                        onClick={() => handleCarryForward(rm.goalId, rm.title)}
                        className="inline-flex items-center px-2 py-1 rounded bg-white border border-rose-200 text-[10px] font-semibold text-rose-700 hover:bg-rose-100 flex-shrink-0"
                      >
                        <RotateCcw className="w-3 h-3 mr-1" />
                        Carry Forward
                      </button>
                    )}
                  </div>
                  {rm.reasons && rm.reasons.length > 0 && (
                    <p className="text-rose-800 text-[11px]">Reason: {rm.reasons[0]}</p>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-3">
          <div className="flex items-center space-x-2 text-indigo-700 font-bold text-sm">
            <BrainCircuit className="w-4 h-4 text-indigo-600" />
            <span>Monthly Learning Summary &amp; Recurring Skills</span>
          </div>

          {data?.monthlyThemes?.length > 0 && (
            <div className="space-y-2">
              {data.monthlyThemes.map((t: any, idx: number) => (
                <div key={idx} className="p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs space-y-0.5">
                  <div className="flex items-center justify-between font-bold text-slate-900">
                    <span>{t.theme}</span>
                    <span className="text-[10px] text-indigo-600">{t.count} notes</span>
                  </div>
                  <p className="text-[11px] text-slate-600">{t.insight}</p>
                </div>
              ))}
            </div>
          )}

          {data?.recurringSkills?.length > 0 ? (
            <ul className="space-y-2 text-xs text-slate-700 pt-1">
              {data.recurringSkills.map((skill: string, i: number) => (
                <li key={i} className="p-2.5 bg-indigo-50/60 border border-indigo-100 rounded-xl flex items-center space-x-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  <span className="font-medium text-indigo-950">{skill}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-400 italic">
              Log daily &quot;What I Learned&quot; reflections to surface recurring skills this month.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
