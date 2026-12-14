import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Sparkles,
  TrendingUp,
  Flame,
  CheckCircle2,
  Clock,
  Plus,
  Calendar,
  Layers,
  ChevronRight,
  MessageSquare,
  ArrowRight,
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
import { apiFetch } from "@/lib/api";
import { DashboardSkeleton } from "@/components/Skeleton";

interface WeeklyGoal {
  id: string;
  title: string;
  category: string;
  weight: number;
  dailyGoals: {
    id: string;
    title: string;
    reflection: { id: string } | null;
  }[];
}

interface DailyGoal {
  id: string;
  title: string;
  goalDate: string;
  isExtra: boolean;
  weeklyGoal?: { title: string; category: string } | null;
  reflection: {
    id: string;
    didText: string;
    selfRating: number | null;
  } | null;
}

export default function StudentHomePage() {
  const [loading, setLoading] = useState(true);
  const [weekData, setWeekData] = useState<any>(null);
  const [weeklyGoals, setWeeklyGoals] = useState<WeeklyGoal[]>([]);
  const [todayGoals, setTodayGoals] = useState<DailyGoal[]>([]);
  const [latestReport, setLatestReport] = useState<any>(null);
  const [allWeeks, setAllWeeks] = useState<any[]>([]);
  const [streakDays, setStreakDays] = useState<number>(0);
  const [consistencyCalendar, setConsistencyCalendar] = useState<any[]>([]);
  const [mentorComments, setMentorComments] = useState<any[]>([]);
  const [schoolMonthlyGoals, setSchoolMonthlyGoals] = useState<any[]>([]);
  const [analysing, setAnalysing] = useState(false);
  const [analysisSuccess, setAnalysisSuccess] = useState<string | null>(null);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const fetchDashboardData = async () => {
    try {
      setLoading(true);
      const [weekRes, dailyRes, historyRes, monthlyGoalsRes] = await Promise.all([
        apiFetch("/api/weeks/current"),
        apiFetch("/api/daily-goals"),
        apiFetch("/api/weeks"),
        apiFetch("/api/monthly-goals"),
      ]);

      const weekJson = await weekRes.json();
      setWeekData(weekJson);
      setWeeklyGoals(weekJson.week?.goals || []);

      const dailyJson = await dailyRes.json();
      setTodayGoals(dailyJson.dailyGoals || []);

      const historyJson = await historyRes.json();
      setAllWeeks(historyJson.weeks || []);
      setStreakDays(historyJson.streakDays || 0);
      setConsistencyCalendar(historyJson.consistencyCalendar || []);
      setMentorComments(historyJson.mentorComments || []);

      if (monthlyGoalsRes.ok) {
        const mgJson = await monthlyGoalsRes.json();
        setSchoolMonthlyGoals(mgJson.monthlyGoals || []);
      }

      if (weekJson.week?.id) {
        const repRes = await apiFetch(`/api/reports/weekly/${weekJson.week.id}`);
        const repJson = await repRes.json();
        setLatestReport(repJson.report);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const handleAnalyseNow = async () => {
    if (!weekData?.week?.id) return;
    setAnalysing(true);
    setAnalysisSuccess(null);
    setAnalysisError(null);
    try {
      const res = await apiFetch(`/api/reports/weekly/${weekData.week.id}/analyse`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");

      const pctText =
        data.data?.has_plan === false ? "No weekly goals set yet" : `${data.data.overall_percent}%`;
      setAnalysisSuccess(`AI review updated (${pctText})`);
      fetchDashboardData();
    } catch (err: any) {
      setAnalysisError(err.message || "Could not analyze week right now.");
    } finally {
      setAnalysing(false);
    }
  };

  const pendingCount = todayGoals.filter((g) => !g.reflection).length;
  const doneTodayCount = todayGoals.length - pendingCount;
  const currentPercent =
    latestReport?.status === "done"
      ? latestReport?.parsedData?.has_plan === false
        ? null
        : latestReport?.overallPercent
      : null;

  const trendData = [...allWeeks]
    .filter((w) => w.latestReport && w.latestReport.status === "done")
    .reverse()
    .slice(-8)
    .map((w) => ({
      week: w.weekStart.slice(5),
      Score: Math.round(w.latestReport.overallPercent),
    }));

  const minGoals = weekData?.limits?.min || 3;
  const maxGoals = weekData?.limits?.max || 10;
  const step1Done = weeklyGoals.length >= minGoals;
  const step2Done = todayGoals.length > 0 && pendingCount === 0;
  const step3Done = latestReport?.status === "done";

  const nextAction = !step1Done
    ? {
        badge: "Step 1 of 3",
        title: `Set your goals for this week (${weeklyGoals.length}/${minGoals} minimum added)`,
        subtitle: "Pick 3 to 10 clear goals you want to finish by Sunday.",
        href: "/app/weekly-goals",
        cta: "Add Weekly Goals",
        tone: "border-blue-200 bg-blue-50/50",
        btn: "bg-blue-600 hover:bg-blue-700 text-white",
      }
    : todayGoals.length === 0 || pendingCount > 0
    ? {
        badge: "Step 2 of 3",
        title:
          todayGoals.length === 0
            ? "Plan your tasks for today"
            : `Write reflection for ${pendingCount} pending ${pendingCount === 1 ? "task" : "tasks"}`,
        subtitle: "Add what you're working on today and log what you completed & learned.",
        href: "/app/today",
        cta: "Open Today's Checklist",
        tone: "border-amber-200 bg-amber-50/40",
        btn: "bg-slate-900 hover:bg-slate-800 text-white",
      }
    : {
        badge: "All Caught Up",
        title: "Great job! Today's reflections are saved.",
        subtitle: "Review your weekly AI coaching report or run a fresh progress check.",
        href: "/app/reports",
        cta: "View AI Feedback",
        tone: "border-emerald-200 bg-emerald-50/40",
        btn: "bg-emerald-600 hover:bg-emerald-700 text-white",
      };

  const priorityLabel = (w: number) =>
    w === 3 ? "Critical" : w === 2 ? "High" : "Normal";

  if (loading && !weekData) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Simple Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center space-x-1.5 text-xs font-medium text-slate-500 mb-1">
            <Calendar className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {weekData?.week?.weekStart || "..."} &ndash; {weekData?.week?.weekEnd || "..."}
            </span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Dashboard</h1>
        </div>

        <button
          onClick={handleAnalyseNow}
          disabled={analysing}
          className="inline-flex items-center justify-center px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm disabled:opacity-50 transition self-start sm:self-auto"
        >
          <Sparkles className="w-4 h-4 mr-2" />
          {analysing ? "Updating..." : "Refresh AI Score"}
        </button>
      </div>

      {analysisSuccess && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 px-4 py-3 rounded-xl flex items-center justify-between text-sm">
          <div className="flex items-center space-x-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{analysisSuccess}</span>
          </div>
          <Link to="/app/reports" className="font-semibold text-emerald-700 hover:underline ml-4">
            Open Report &rarr;
          </Link>
        </div>
      )}

      {analysisError && (
        <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl flex items-center justify-between text-xs">
          <span>{analysisError}</span>
          <button onClick={() => setAnalysisError(null)} className="font-semibold text-rose-600 ml-3">
            Dismiss
          </button>
        </div>
      )}

      {/* Single Clear "What to Do Next" Card */}
      <div className={`rounded-2xl border p-5 sm:p-6 transition ${nextAction.tone}`}>
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
              <span className="px-2.5 py-0.5 rounded-full bg-white text-slate-700 border border-slate-200">
                {nextAction.badge}
              </span>
              <span className={step1Done ? "text-emerald-700" : "text-slate-500"}>
                {step1Done ? "✓" : "1."} Weekly Goals
              </span>
              <span className="text-slate-300">&rarr;</span>
              <span className={step2Done ? "text-emerald-700" : "text-slate-500"}>
                {step2Done ? "✓" : "2."} Daily Reflection
              </span>
              <span className="text-slate-300">&rarr;</span>
              <span className={step3Done ? "text-emerald-700" : "text-slate-500"}>
                {step3Done ? "✓" : "3."} AI Feedback
              </span>
            </div>

            <h2 className="text-lg font-bold text-slate-900">{nextAction.title}</h2>
            <p className="text-sm text-slate-600">{nextAction.subtitle}</p>
          </div>

          <Link
            to={nextAction.href}
            className={`inline-flex items-center justify-center px-4 py-2.5 rounded-xl text-sm font-semibold shadow-sm transition shrink-0 ${nextAction.btn}`}
          >
            <span>{nextAction.cta}</span>
            <ArrowRight className="w-4 h-4 ml-2" />
          </Link>
        </div>
      </div>

      {/* 4 Clean Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-card hover:border-blue-200 transition">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-semibold">Weekly Score</span>
            <span className="w-8 h-8 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <TrendingUp className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {currentPercent !== null ? `${Math.round(currentPercent)}%` : "—"}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {latestReport?.status === "done" ? "Updated by AI" : "Not checked yet"}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-card hover:border-amber-200 transition">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-semibold">Daily Streak</span>
            <span className="w-8 h-8 rounded-xl bg-amber-50 text-amber-500 flex items-center justify-center">
              <Flame className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">{streakDays} days</div>
          <div className="mt-1.5 text-xs text-slate-500">
            {streakDays > 0 ? "Keep it going!" : "Reflect today to start"}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-card hover:border-indigo-200 transition">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-semibold">Today&apos;s Tasks</span>
            <span className="w-8 h-8 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center">
              <Clock className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {doneTodayCount}/{todayGoals.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {pendingCount > 0 ? `${pendingCount} left to reflect` : "All done today"}
          </div>
        </div>

        <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-card hover:border-purple-200 transition">
          <div className="flex items-center justify-between text-slate-500 mb-3">
            <span className="text-xs font-semibold">Weekly Goals</span>
            <span className="w-8 h-8 rounded-xl bg-purple-50 text-purple-600 flex items-center justify-center">
              <Layers className="w-4 h-4" />
            </span>
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-slate-900 tabular-nums">
            {weeklyGoals.length}/{maxGoals}
          </div>
          <div className="mt-1.5 text-xs text-slate-500">
            {weekData?.isLocked ? "Week locked" : "Open to edit"}
          </div>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Main Workspace */}
        <div className="lg:col-span-2 space-y-6">
          {/* Today's Checklist (Most frequent daily action first) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">Today&apos;s Checklist</h2>
                <p className="text-xs text-slate-500">Your tasks and reflections for today</p>
              </div>
              <Link
                to="/app/today"
                className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Open Today
                <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading tasks...</div>
            ) : todayGoals.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                <p className="text-sm text-slate-600 mb-3">No tasks planned for today yet.</p>
                <Link
                  to="/app/today"
                  className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Add Today&apos;s First Task
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {todayGoals.map((dg) => (
                  <div
                    key={dg.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="text-sm font-semibold text-slate-900 truncate">{dg.title}</div>
                      <div className="text-xs text-slate-500 truncate">
                        {dg.isExtra ? "Extra task" : dg.weeklyGoal?.title || "Weekly goal"}
                      </div>
                    </div>

                    <div className="shrink-0">
                      {dg.reflection ? (
                        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
                          <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                          Done
                        </span>
                      ) : (
                        <Link
                          to="/app/today"
                          className="inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 transition"
                        >
                          Reflect
                        </Link>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* This Week's Goals */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="text-base font-bold text-slate-900">This Week&apos;s Goals</h2>
                <p className="text-xs text-slate-500">Your targets for the week</p>
              </div>
              <Link
                to="/app/weekly-goals"
                className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                Manage Goals
                <ChevronRight className="w-3.5 h-3.5 ml-0.5" />
              </Link>
            </div>

            {loading ? (
              <div className="py-8 text-center text-xs text-slate-400">Loading goals...</div>
            ) : weeklyGoals.length === 0 ? (
              <div className="text-center py-8 border border-dashed border-slate-200 rounded-xl bg-slate-50/40">
                <p className="text-sm text-slate-600 mb-3">No weekly goals set yet.</p>
                <Link
                  to="/app/weekly-goals"
                  className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition"
                >
                  <Plus className="w-3.5 h-3.5 mr-1.5" />
                  Set {minGoals}–{maxGoals} Weekly Goals
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {weeklyGoals.map((goal) => {
                  const dailyCount = goal.dailyGoals.length;
                  const reflectedCount = goal.dailyGoals.filter((d) => d.reflection).length;
                  const repGoal = latestReport?.parsedData?.goals?.find(
                    (rg: any) => rg.goal_id === goal.id
                  );
                  const progressPercent =
                    repGoal && typeof repGoal.score === "number"
                      ? repGoal.score
                      : dailyCount > 0
                      ? Math.round((reflectedCount / dailyCount) * 100)
                      : 0;

                  return (
                    <div
                      key={goal.id}
                      className="p-4 rounded-xl border border-slate-200/70 bg-slate-50/40 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex items-center space-x-2 text-[11px]">
                            <span className="font-semibold text-blue-700">{goal.category}</span>
                            <span className="text-slate-300">&bull;</span>
                            <span className="text-slate-500">{priorityLabel(goal.weight)} Priority</span>
                          </div>
                          <h3 className="font-semibold text-slate-900 text-sm mt-0.5">{goal.title}</h3>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-xs font-bold text-slate-800">{progressPercent}%</span>
                          <span className="text-[11px] block text-slate-400">
                            {reflectedCount}/{dailyCount} logged
                          </span>
                        </div>
                      </div>

                      <div className="w-full bg-slate-200 h-1.5 rounded-full overflow-hidden">
                        <div
                          className="bg-blue-600 h-1.5 rounded-full transition-all duration-300"
                          style={{ width: `${progressPercent}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Right Side Column */}
        <div className="space-y-6">
          {/* School Monthly Goals from Mentor (visible when e.g. SOB Mentor adds monthly goals) */}
          {schoolMonthlyGoals.length > 0 && (
            <div className="bg-white rounded-2xl border border-amber-200 shadow-sm p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">
                  {schoolMonthlyGoals[0].school} Monthly Goals (Mentor)
                </h3>
                <Link
                  to="/app/monthly"
                  className="text-xs font-semibold text-blue-600 hover:text-blue-700"
                >
                  View All &rarr;
                </Link>
              </div>
              <div className="space-y-2">
                {schoolMonthlyGoals.slice(0, 5).map((mg) => (
                  <div
                    key={mg.id}
                    className="p-3 rounded-xl bg-amber-50/50 border border-amber-200/70 space-y-1"
                  >
                    <div className="flex items-center justify-between text-[10px] text-amber-800 font-semibold">
                      <span>{mg.category}</span>
                      <span>{mg.priority}</span>
                    </div>
                    <div className="text-xs font-bold text-slate-900">{mg.title}</div>
                    {mg.description && (
                      <p className="text-[11px] text-slate-600 line-clamp-2">{mg.description}</p>
                    )}
                    <div className="text-[10px] text-slate-400">
                      Assigned by {mg.createdBy}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* AI Weekly Summary */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900">AI Weekly Summary</h3>
              <Sparkles className="w-4 h-4 text-blue-600" />
            </div>

            {latestReport?.parsedData ? (
              <div className="space-y-3">
                <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 p-3.5 rounded-xl border border-slate-200/70">
                  {latestReport.parsedData.summary}
                </p>
                <Link
                  to="/app/reports"
                  className="block text-center w-full py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold rounded-xl transition"
                >
                  Open Full AI Feedback
                </Link>
              </div>
            ) : (
              <div className="text-center py-4 text-slate-500 text-xs space-y-3">
                <p>Complete a few reflections, then run an AI check to see feedback here.</p>
                <button
                  onClick={handleAnalyseNow}
                  disabled={analysing}
                  className="w-full py-2 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl text-xs font-semibold transition"
                >
                  Generate Weekly Summary
                </button>
              </div>
            )}
          </div>

          {/* 28-Day Streak Calendar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
            <h3 className="text-sm font-bold text-slate-900 mb-1">28-Day Consistency</h3>
            <p className="text-xs text-slate-500 mb-3.5">Your daily reflection habit</p>
            <div className="grid grid-cols-7 gap-1.5">
              {consistencyCalendar.map((day) => {
                const color =
                  day.status === "reflected"
                    ? "bg-emerald-500 text-white border-emerald-600"
                    : day.status === "partial"
                    ? "bg-amber-400 text-slate-900 border-amber-500"
                    : day.status === "missed"
                    ? "bg-rose-100 text-rose-700 border-rose-200"
                    : "bg-slate-100 text-slate-400 border-slate-200/80";
                return (
                  <div
                    key={day.date}
                    title={`${day.date}: ${day.reflectedCount}/${day.totalGoals} reflected`}
                    className={`h-7 rounded-lg border text-[10px] font-bold flex items-center justify-center ${color}`}
                  >
                    {day.date.slice(8)}
                  </div>
                );
              })}
            </div>
            <div className="flex items-center justify-between mt-3 text-[10px] text-slate-500">
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded bg-emerald-500 mr-1" />
                Done
              </span>
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded bg-amber-400 mr-1" />
                Partial
              </span>
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded bg-rose-200 mr-1" />
                Missed
              </span>
              <span className="flex items-center">
                <span className="w-2.5 h-2.5 rounded bg-slate-100 border mr-1" />
                None
              </span>
            </div>
          </div>

          {/* Recent Score Trend (shown only when past weeks have scores) */}
          {trendData.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-sm p-5">
              <h3 className="text-sm font-bold text-slate-900 mb-1">Weekly Score Trend</h3>
              <p className="text-xs text-slate-500 mb-3">Your recent progress over time</p>
              <div className="h-36 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData} margin={{ top: 5, right: 10, left: -24, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Line
                      type="monotone"
                      dataKey="Score"
                      stroke="#2563eb"
                      strokeWidth={2.5}
                      dot={{ r: 3.5, fill: "#2563eb" }}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {/* Mentor Feedback (only when present) */}
          {mentorComments.length > 0 && (
            <div className="bg-white rounded-2xl border border-indigo-200 shadow-sm p-5 space-y-3">
              <div className="flex items-center space-x-2 text-indigo-700 text-xs font-bold uppercase tracking-wider">
                <MessageSquare className="w-4 h-4" />
                <span>Mentor Feedback</span>
              </div>
              <div className="space-y-2">
                {mentorComments.slice(0, 3).map((mc) => (
                  <div
                    key={mc.id}
                    className="p-3 bg-indigo-50/50 border border-indigo-100 rounded-xl text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-bold text-indigo-900">{mc.authorName}</span>
                      <span className="text-indigo-500">
                        {new Date(mc.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="text-slate-700 leading-relaxed">{mc.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
