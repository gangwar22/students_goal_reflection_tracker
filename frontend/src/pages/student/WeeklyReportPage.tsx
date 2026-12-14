import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  Sparkles,
  AlertCircle,
  CheckCircle2,
  TrendingUp,
  Brain,
  Lightbulb,
  Calculator,
  Printer,
  ThumbsUp,
  ThumbsDown,
  RotateCcw,
  AlertTriangle,
  MessageSquare,
} from "lucide-react";
import { getStatusBadgeClass, getStatusLabel } from "@/lib/utils";
import { apiFetch } from "@/lib/api";

function WeeklyReportContent() {
  const [searchParams] = useSearchParams();
  const initialWeekId = searchParams.get("weekId");

  const [weeks, setWeeks] = useState<any[]>([]);
  const [selectedWeekId, setSelectedWeekId] = useState<string>("");
  const [report, setReport] = useState<any>(null);
  const [mentorComments, setMentorComments] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [analysing, setAnalysing] = useState(false);

  // Dispute modal
  const [showDisputeModal, setShowDisputeModal] = useState(false);
  const [disputeGoal, setDisputeGoal] = useState<any>(null);
  const [disputeComment, setDisputeComment] = useState("");
  const [submittingDispute, setSubmittingDispute] = useState(false);
  const [disputeMsg, setDisputeMsg] = useState<string | null>(null);

  // Breakdown modal
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);

  // Toast
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const loadWeeksAndSelect = async () => {
    try {
      setLoading(true);
      const [currentRes, allRes] = await Promise.all([
        apiFetch("/api/weeks/current"),
        apiFetch("/api/weeks"),
      ]);
      const currentJson = await currentRes.json();
      const allJson = await allRes.json();
      const weekList = allJson.weeks || [];
      setWeeks(weekList);

      const targetId =
        initialWeekId ||
        selectedWeekId ||
        currentJson.week?.id ||
        weekList[0]?.id ||
        "";

      if (targetId) {
        setSelectedWeekId(targetId);
        await fetchReportForWeek(targetId);
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  const fetchReportForWeek = async (weekId: string) => {
    if (!weekId) return;
    try {
      const [repRes, commRes] = await Promise.all([
        apiFetch(`/api/reports/weekly/${weekId}`),
        apiFetch(`/api/mentor/comments?weekId=${weekId}`),
      ]);
      const repJson = await repRes.json();
      const commJson = await commRes.json();
      setReport(repJson.report);
      setMentorComments(commJson.comments || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    loadWeeksAndSelect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialWeekId]);

  const handleWeekChange = async (weekId: string) => {
    setSelectedWeekId(weekId);
    setLoading(true);
    await fetchReportForWeek(weekId);
    setLoading(false);
  };

  const handleGenerateAnalysis = async () => {
    if (!selectedWeekId) return;
    setAnalysing(true);
    try {
      const res = await apiFetch(`/api/reports/weekly/${selectedWeekId}/analyse`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Analysis failed");
      await fetchReportForWeek(selectedWeekId);
      setToastMsg("Weekly AI analysis completed!");
      setTimeout(() => setToastMsg(null), 3000);
    } catch (err: any) {
      alert(err.message || "Failed to generate report");
      await fetchReportForWeek(selectedWeekId);
    } finally {
      setAnalysing(false);
    }
  };

  const handleFairnessVote = async (rating: "fair" | "unfair") => {
    if (!selectedWeekId) return;
    try {
      const res = await apiFetch(`/api/reports/weekly/${selectedWeekId}/feedback`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating }),
      });
      if (res.ok) {
        setReport((prev: any) => (prev ? { ...prev, fairnessRating: rating } : prev));
        setToastMsg(`Feedback recorded (${rating === "fair" ? "Fair" : "Needs Review"}). Thank you!`);
        setTimeout(() => setToastMsg(null), 3000);
      }
    } catch {}
  };

  const handleCarryForward = async (goalId: string, title: string) => {
    try {
      const res = await apiFetch("/api/weekly-goals/carry-forward", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ goalId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Carry forward failed");
      setToastMsg(`Carried forward "${title}" into your current week!`);
      setTimeout(() => setToastMsg(null), 4000);
    } catch (err: any) {
      alert(err.message);
    }
  };

  const openDispute = (goalScore: any) => {
    setDisputeGoal(goalScore);
    setDisputeComment("");
    setDisputeMsg(null);
    setShowDisputeModal(true);
  };

  const handleSubmitDispute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!disputeGoal) return;
    setSubmittingDispute(true);
    setDisputeMsg(null);

    try {
      const res = await apiFetch(`/api/goal-scores/${disputeGoal.id}/dispute`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ comment: disputeComment }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to file dispute");

      setDisputeMsg("Dispute filed successfully! An administrator will review your reflection evidence.");
      setTimeout(() => {
        setShowDisputeModal(false);
        fetchReportForWeek(selectedWeekId);
      }, 1400);
    } catch (err: any) {
      setDisputeMsg(`Error: ${err.message}`);
    } finally {
      setSubmittingDispute(false);
    }
  };

  const data = report?.parsedData;
  const hasPlan = data?.has_plan !== false && data?.breakdown?.hasPlan !== false;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm no-print">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">
            <Sparkles className="w-3.5 h-3.5" />
            <span>AI Evidence Evaluation Engine</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Weekly Reflection Report</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Transparent breakdown of achievements, missed targets, learnings, and arithmetic.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
          {weeks.length > 0 && (
            <select
              value={selectedWeekId}
              onChange={(e) => handleWeekChange(e.target.value)}
              className="w-full sm:w-auto max-w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-semibold bg-slate-50 text-slate-800"
            >
              {weeks.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.weekStart} → {w.weekEnd}
                  {w.latestReport?.status === "done" ? ` (${Math.round(w.latestReport.overallPercent)}%)` : ""}
                </option>
              ))}
            </select>
          )}

          <button
            onClick={() => window.print()}
            className="inline-flex items-center px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition"
          >
            <Printer className="w-3.5 h-3.5 mr-1.5" />
            Export / Print PDF
          </button>

          <button
            onClick={handleGenerateAnalysis}
            disabled={analysing || !selectedWeekId}
            className="inline-flex items-center px-4 py-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-700 hover:to-indigo-700 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-500/20 disabled:opacity-50 transition"
          >
            <Sparkles className="w-4 h-4 mr-1.5" />
            {analysing ? "Auditing Week..." : report ? "Re-Run Analysis" : "Generate Analysis"}
          </button>
        </div>
      </div>

      {toastMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center no-print">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {toastMsg}
        </div>
      )}

      {/* Guidance Banner */}
      <div className="p-4 bg-purple-50/60 border border-purple-200/80 rounded-2xl text-xs space-y-2 no-print">
        <div className="font-bold text-purple-950 flex items-center justify-between">
          <div className="flex items-center">
            <Calculator className="w-4 h-4 text-purple-600 mr-1.5" />
            <span>Step 3 of 3: How AI Audits Your Work &amp; Scores Are Calculated</span>
          </div>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-purple-100/70 text-purple-800">
            Sunday Audit
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-purple-900 pt-1">
          <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100">
            <span className="font-semibold block text-slate-800">1. Evidence Matching</span>
            <span className="text-[11px] text-slate-500">AI compares each weekly goal against all daily reflections logged under it.</span>
          </div>
          <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100">
            <span className="font-semibold block text-slate-800">2. Weighted Arithmetic</span>
            <span className="text-[11px] text-slate-500">Score = &Sigma;(Weight &times; Grade) / &Sigma;(Weights). 3x goals impact your rank 3x more.</span>
          </div>
          <div className="bg-white/80 p-2.5 rounded-xl border border-purple-100">
            <span className="font-semibold block text-slate-800">3. 1-Click Dispute Rights</span>
            <span className="text-[11px] text-slate-500">Unsatisfied with any score? Click &quot;Dispute Score&quot; to request human Mentor/Admin review.</span>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center text-xs text-slate-400">
          Loading weekly report...
        </div>
      ) : !report ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-16 text-center space-y-4">
          <Brain className="w-12 h-12 text-slate-300 mx-auto" />
          <h3 className="text-lg font-bold text-slate-900">No Weekly Report Available Yet</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Once you log daily goals and evening reflections, trigger the AI analysis engine to produce your auditable score breakdown.
          </p>
          <button
            onClick={handleGenerateAnalysis}
            disabled={analysing}
            className="inline-flex items-center px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold shadow-sm"
          >
            <Sparkles className="w-4 h-4 mr-1.5" />
            {analysing ? "Evaluating Evidence..." : "Analyse This Week Now"}
          </button>
        </div>
      ) : report.status === "failed" ? (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-8 text-center space-y-3">
          <AlertTriangle className="w-10 h-10 text-amber-600 mx-auto" />
          <h3 className="text-base font-bold text-amber-950">Report Delayed</h3>
          <p className="text-xs text-amber-800 max-w-md mx-auto">
            Your weekly analysis encountered a temporary AI processing issue and administrators have been alerted. Automatic retries run every 15 minutes, or you can retry now.
          </p>
          <button
            onClick={handleGenerateAnalysis}
            disabled={analysing}
            className="inline-flex items-center px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold"
          >
            {analysing ? "Retrying..." : "Retry Analysis Now"}
          </button>
        </div>
      ) : (
        <div className="space-y-6 print:space-y-4">
          <div className="hidden print-only border-b pb-4 mb-4">
            <h1 className="text-2xl font-bold">ReflectAI - Weekly Reflection Audit Report</h1>
            <p className="text-sm text-gray-600">Week of {data?.week_start}</p>
          </div>

          {/* Hero Score & Arithmetic Breakdown */}
          <div className="bg-gradient-to-br from-slate-900 via-slate-800 to-blue-950 text-white rounded-3xl p-6 sm:p-8 shadow-xl relative overflow-hidden">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 relative z-10">
              <div className="space-y-2 max-w-xl">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-blue-300 bg-blue-900/60 px-2.5 py-1 rounded-md border border-blue-700/60">
                    Week of {data?.week_start}
                  </span>
                  <span className="text-[11px] font-mono text-slate-300 bg-slate-800/70 px-2 py-0.5 rounded">
                    Model: {report.model} • {report.promptVersion}
                  </span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-extrabold text-white">
                  {hasPlan
                    ? `Overall Achievement: ${Math.round(data?.overall_percent || 0)}%`
                    : "No Weekly Plan Set (% Not Available)"}
                </h2>
                <p className="text-sm text-slate-300 leading-relaxed pt-1">
                  {data?.summary}
                </p>

                {/* Fairness Thumbs Feedback (PRD page 1 metric) */}
                <div className="pt-3 flex flex-wrap items-center gap-2.5 text-xs no-print">
                  <span className="text-slate-300">Was this AI score fair?</span>
                  <button
                    onClick={() => handleFairnessVote("fair")}
                    className={`inline-flex items-center px-2.5 py-1 rounded-lg border transition ${
                      report.fairnessRating === "fair"
                        ? "bg-emerald-500 text-white border-emerald-400"
                        : "bg-slate-800/70 text-slate-200 border-slate-700 hover:bg-slate-700"
                    }`}
                  >
                    <ThumbsUp className="w-3.5 h-3.5 mr-1" />
                    Fair
                  </button>
                  <button
                    onClick={() => handleFairnessVote("unfair")}
                    className={`inline-flex items-center px-2.5 py-1 rounded-lg border transition ${
                      report.fairnessRating === "unfair"
                        ? "bg-rose-500 text-white border-rose-400"
                        : "bg-slate-800/70 text-slate-200 border-slate-700 hover:bg-slate-700"
                    }`}
                  >
                    <ThumbsDown className="w-3.5 h-3.5 mr-1" />
                    Unfair
                  </button>
                </div>
              </div>

              {/* Arithmetic Formula Box */}
              <div className="bg-slate-800/80 border border-slate-700/80 p-5 rounded-2xl flex flex-col justify-between text-left space-y-3">
                <div className="flex items-center justify-between text-slate-300 text-xs">
                  <span className="font-semibold flex items-center">
                    <Calculator className="w-4 h-4 mr-1.5 text-blue-400" />
                    Arithmetic Breakdown
                  </span>
                  <button
                    onClick={() => setShowBreakdownModal(true)}
                    className="text-[11px] text-blue-400 hover:text-blue-300 underline no-print"
                  >
                    View Steps
                  </button>
                </div>

                <div className="p-3 bg-slate-900/90 rounded-xl border border-slate-700/50 font-mono text-xs text-blue-200">
                  {data?.breakdown?.formula || `Weekly% = (${data?.overall_percent}%)`}
                </div>

                <div className="text-[11px] text-slate-400">
                  Formula: <span className="font-mono text-slate-300">&sum;(weight &times; score) &divide; &sum;weight</span>
                </div>
              </div>
            </div>
          </div>

          {/* Goals Breakdown List */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Per-Goal Scores &amp; Evidence Quotes</h3>
                <p className="text-xs text-slate-500">Each score is audited directly from your written daily reflections.</p>
              </div>
            </div>

            {(!data?.goals || data.goals.length === 0) ? (
              <p className="text-xs text-slate-500 py-4">
                No weekly goals were set for this week. Add 3–10 weekly goals next week to track weighted achievement %.
              </p>
            ) : (
              <div className="space-y-4">
                {data.goals.map((g: any, i: number) => {
                  const linkedDailyScores = (report.goalScores || []).filter(
                    (gs: any) => gs.dailyGoal?.weeklyGoalId === g.goal_id
                  );

                  return (
                    <div
                      key={g.goal_id || i}
                      className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold px-2 py-0.5 rounded bg-blue-100 text-blue-700">
                              {g.category}
                            </span>
                            <span className="text-xs text-slate-500 font-medium">
                              Weight: {g.weight}x
                            </span>
                            <span
                              className={`text-xs font-semibold px-2.5 py-0.5 rounded-full border ${getStatusBadgeClass(
                                g.status
                              )}`}
                            >
                              {getStatusLabel(g.status)} ({g.score}%)
                            </span>
                          </div>
                          <h4 className="font-bold text-slate-900 text-sm">{g.title}</h4>
                        </div>

                        {(g.status === "missed" || g.status === "no_evidence" || g.status === "partial") && g.goal_id && (
                          <button
                            onClick={() => handleCarryForward(g.goal_id, g.title)}
                            className="no-print inline-flex items-center px-3 py-1.5 rounded-lg text-xs font-semibold bg-white border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 transition self-start sm:self-auto"
                          >
                            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
                            Carry Forward
                          </button>
                        )}
                      </div>

                      <p className="text-xs text-slate-700 leading-relaxed bg-white p-3 rounded-lg border border-slate-200">
                        <span className="font-semibold text-slate-900">Rollup Summary:</span> {g.reason}
                      </p>

                      {/* Daily Goal Score Rows */}
                      {linkedDailyScores.length > 0 && (
                        <div className="pl-3 border-l-2 border-blue-200 space-y-2">
                          {linkedDailyScores.map((gs: any) => (
                            <div
                              key={gs.id}
                              className="bg-white p-3 rounded-lg border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                            >
                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-semibold text-slate-900">
                                    {gs.dailyGoal?.title}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-400">
                                    {gs.dailyGoal?.goalDate}
                                  </span>
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                                    {gs.score}% ({gs.status})
                                  </span>
                                  {gs.confidence === "low" && (
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-200">
                                      Low Confidence (&lt;20 chars)
                                    </span>
                                  )}
                                </div>
                                <p className="text-slate-600">{gs.reason}</p>
                              </div>

                              <div className="no-print flex-shrink-0">
                                {gs.disputes && gs.disputes.length > 0 ? (
                                  <span className="text-[11px] text-amber-700 bg-amber-50 px-2.5 py-1 rounded border border-amber-200 font-medium">
                                    Dispute {gs.disputes[0].status}
                                  </span>
                                ) : (
                                  <button
                                    onClick={() => openDispute(gs)}
                                    className="text-xs font-semibold text-slate-600 hover:text-blue-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-lg transition"
                                  >
                                    Dispute Score
                                  </button>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Deep Coaching Feedback (Strengths, Gaps & Action Plan) */}
          {data?.deep_coaching && (
            <div className="bg-white rounded-2xl border border-indigo-200/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center space-x-2 text-indigo-700 font-bold text-sm border-b pb-3 border-slate-100">
                <Brain className="w-4 h-4 text-indigo-600" />
                <span>Deep AI Mentor Coaching (Goals &amp; Reflection Analysis)</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200/70 space-y-2">
                  <span className="font-bold text-emerald-800 block uppercase tracking-wider text-[11px]">
                    Key Strengths
                  </span>
                  <ul className="space-y-1.5 text-slate-700">
                    {(data.deep_coaching.strengths || []).map((s: string, idx: number) => (
                      <li key={idx} className="leading-relaxed">• {s}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-amber-50/60 border border-amber-200/70 space-y-2">
                  <span className="font-bold text-amber-900 block uppercase tracking-wider text-[11px]">
                    Gaps &amp; Root Causes
                  </span>
                  <ul className="space-y-1.5 text-slate-700">
                    {(data.deep_coaching.gaps || []).map((g: string, idx: number) => (
                      <li key={idx} className="leading-relaxed">• {g}</li>
                    ))}
                  </ul>
                </div>

                <div className="p-4 rounded-xl bg-blue-50/60 border border-blue-200/70 space-y-2">
                  <span className="font-bold text-blue-900 block uppercase tracking-wider text-[11px]">
                    Action Plan Next Week
                  </span>
                  <ul className="space-y-1.5 text-slate-700">
                    {(data.deep_coaching.action_plan || []).map((a: string, idx: number) => (
                      <li key={idx} className="leading-relaxed">• {a}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}

          {/* Achieved vs Missed Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-emerald-700 font-bold text-sm">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                <span>What Was Achieved</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {data?.achieved?.map((item: string, idx: number) => (
                  <li key={idx} className="p-2.5 rounded-lg bg-emerald-50/60 border border-emerald-100 flex items-start space-x-2">
                    <span className="text-emerald-600 font-bold">•</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-rose-700 font-bold text-sm">
                <AlertCircle className="w-4 h-4 text-rose-600" />
                <span>What Was Missed &amp; Quoted Reasons</span>
              </div>
              {(!data?.missed || data.missed.length === 0) ? (
                <p className="text-xs text-slate-500 italic">No missed goals for this week!</p>
              ) : (
                <ul className="space-y-2 text-xs text-slate-700">
                  {data.missed.map((item: any, idx: number) => (
                    <li key={idx} className="p-2.5 rounded-lg bg-rose-50/60 border border-rose-100 flex items-start space-x-2">
                      <span className="text-rose-600 font-bold">•</span>
                      <span>{item.why}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {/* Patterns & Suggestions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-indigo-700 font-bold text-sm">
                <TrendingUp className="w-4 h-4 text-indigo-600" />
                <span>Observed Execution Patterns</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {data?.patterns?.map((pat: string, idx: number) => (
                  <li key={idx} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 flex items-start space-x-2">
                    <span className="text-indigo-600 font-bold">&rarr;</span>
                    <span>{pat}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-amber-700 font-bold text-sm">
                <Lightbulb className="w-4 h-4 text-amber-600" />
                <span>3 Actionable Suggestions for Next Week</span>
              </div>
              <ul className="space-y-2 text-xs text-slate-700">
                {data?.next_week_suggestions?.map((sug: string, idx: number) => (
                  <li key={idx} className="p-2.5 rounded-lg bg-amber-50/60 border border-amber-200 flex items-start space-x-2">
                    <span className="text-amber-600 font-bold">{idx + 1}.</span>
                    <span>{sug}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Clustered Learnings */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
            <div className="flex items-center space-x-2 text-purple-700 font-bold text-sm">
              <Brain className="w-4 h-4 text-purple-600" />
              <span>Clustered Weekly Learnings (AI Extracted)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {data?.learnings?.map((l: any, idx: number) => (
                <div key={idx} className="p-4 rounded-xl bg-purple-50/50 border border-purple-200/80 space-y-2">
                  <h4 className="text-xs font-bold text-purple-900 uppercase tracking-wider">{l.theme}</h4>
                  <ul className="space-y-1.5 text-xs text-purple-800">
                    {l.points?.map((pt: string, pidx: number) => (
                      <li key={pidx} className="flex items-start space-x-1.5">
                        <span className="text-purple-500">•</span>
                        <span>{pt}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </div>

          {/* Mentor Comments for Week */}
          {mentorComments.length > 0 && (
            <div className="bg-white rounded-2xl border border-indigo-200 p-6 shadow-sm space-y-3">
              <div className="flex items-center space-x-2 text-indigo-700 font-bold text-sm">
                <MessageSquare className="w-4 h-4 text-indigo-600" />
                <span>Mentor &amp; Faculty Comments</span>
              </div>
              <div className="space-y-2">
                {mentorComments.map((mc) => (
                  <div key={mc.id} className="p-3 bg-indigo-50/60 border border-indigo-100 rounded-xl text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-indigo-900">{mc.authorName} ({mc.authorRole})</span>
                      <span className="text-[11px] text-indigo-500">{new Date(mc.createdAt).toLocaleDateString()}</span>
                    </div>
                    <p className="text-slate-700">{mc.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Arithmetic Breakdown Modal */}
      {showBreakdownModal && data?.breakdown && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900 flex items-center">
                <Calculator className="w-4 h-4 mr-2 text-blue-600" />
                Auditable % Calculation Breakdown
              </h3>
              <button onClick={() => setShowBreakdownModal(false)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <p className="text-xs text-slate-500">
              Your overall score is calculated directly using weighted goal averages for transparent, consistent results.
            </p>

            <div className="space-y-2 border rounded-xl p-3 bg-slate-50 text-xs">
              <div className="font-semibold text-slate-700">Formula Breakdown:</div>
              <div className="p-2 rounded bg-white font-mono text-blue-900 border">
                {data.breakdown.formula}
              </div>

              {data.breakdown.steps?.length > 0 && (
                <div className="pt-2 space-y-1">
                  {data.breakdown.steps.map((s: any) => (
                    <div key={s.goalId} className="flex justify-between text-[11px] text-slate-700">
                      <span className="truncate max-w-[240px]">{s.title}</span>
                      <span className="font-mono">w={s.weight} × s={s.score} = {s.product}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="pt-2 border-t text-slate-600 space-y-1">
                <div>• Total Weights (&sum; w): <b>{data.breakdown.totalWeight}</b></div>
                <div>• Weighted Sum (&sum; w &times; s): <b>{data.breakdown.weightedScoreSum}</b></div>
                <div>• Final %: <b>{data.breakdown.calculatedPercent}%</b></div>
              </div>
            </div>

            <div className="text-right pt-2">
              <button
                onClick={() => setShowBreakdownModal(false)}
                className="px-4 py-2 bg-slate-800 text-white rounded-xl text-xs font-semibold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Score Dispute Modal */}
      {showDisputeModal && disputeGoal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 no-print">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Dispute AI Score (Feature F14)
              </h3>
              <button onClick={() => setShowDisputeModal(false)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border text-xs space-y-1">
              <div><span className="font-semibold">Goal:</span> {disputeGoal.dailyGoal?.title || disputeGoal.reason}</div>
              <div><span className="font-semibold">Current Score:</span> {disputeGoal.score}% ({disputeGoal.status})</div>
              <div><span className="font-semibold">AI Reason:</span> {disputeGoal.reason}</div>
            </div>

            {disputeMsg && (
              <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 rounded-lg text-xs">
                {disputeMsg}
              </div>
            )}

            <form onSubmit={handleSubmitDispute} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Why do you believe this score was judged unfairly? *
                </label>
                <textarea
                  required
                  rows={4}
                  value={disputeComment}
                  onChange={(e) => setDisputeComment(e.target.value)}
                  placeholder="Explain why your written reflection shows higher completion than the AI judged..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex items-center justify-end space-x-3 pt-2">
                <button
                  type="button"
                  onClick={() => setShowDisputeModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingDispute}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-semibold shadow-md shadow-blue-500/20 disabled:opacity-50"
                >
                  {submittingDispute ? "Submitting..." : "Submit Dispute"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function WeeklyReportPage() {
  return (
    <Suspense fallback={<div className="p-8 text-center text-xs text-slate-400">Loading report...</div>}>
      <WeeklyReportContent />
    </Suspense>
  );
}
