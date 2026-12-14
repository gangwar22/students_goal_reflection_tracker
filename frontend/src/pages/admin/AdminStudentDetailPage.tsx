import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useParams } from "react-router-dom";
import {
  ArrowLeft,
  Shield,
  MessageSquare,
  Send,
  Sparkles,
  CheckCircle2,
} from "lucide-react";
import { getTodayString } from "@/lib/date-utils";
import { apiFetch } from "@/lib/api";

export default function AdminStudentDetailPage() {
  const params = useParams();
  const studentId = params?.id as string;
  const [student, setStudent] = useState<any>(null);
  const [mentorComments, setMentorComments] = useState<any[]>([]);
  const [monthlyData, setMonthlyData] = useState<any>(null);
  const [selectedMonth, setSelectedMonth] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"goals" | "reports" | "monthly" | "learnings" | "comments">("goals");

  const [commentText, setCommentText] = useState("");
  const [commentWeekId, setCommentWeekId] = useState("");
  const [postingComment, setPostingComment] = useState(false);
  const [analysingWeekId, setAnalysingWeekId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const loadStudent = async () => {
    if (!studentId) return;
    try {
      const res = await apiFetch(`/api/admin/students/${studentId}`);
      const data = await res.json();
      setStudent(data.student);
      setMentorComments(data.mentorComments || []);
      if (data.student?.weeks?.[0]?.id && !commentWeekId) {
        setCommentWeekId(data.student.weeks[0].id);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const today = getTodayString();
    setSelectedMonth(today.slice(0, 7));
    loadStudent();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentId]);

  useEffect(() => {
    if (!studentId || !selectedMonth) return;
    apiFetch(`/api/reports/monthly?studentId=${studentId}&month=${selectedMonth}`)
      .then((res) => res.json())
      .then((json) => setMonthlyData(json))
      .catch(() => {});
  }, [studentId, selectedMonth]);

  const handlePostComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim()) return;
    setPostingComment(true);
    try {
      const res = await apiFetch("/api/mentor/comments", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId,
          weekId: commentWeekId || null,
          content: commentText,
        }),
      });
      if (res.ok) {
        setCommentText("");
        setToast("Feedback comment posted and student notified!");
        setTimeout(() => setToast(null), 3000);
        loadStudent();
      }
    } finally {
      setPostingComment(false);
    }
  };

  const handleAnalyseWeek = async (weekId: string) => {
    setAnalysingWeekId(weekId);
    try {
      const res = await apiFetch(`/api/reports/weekly/${weekId}/analyse`, { method: "POST" });
      if (res.ok) {
        setToast("Weekly analysis generated successfully!");
        setTimeout(() => setToast(null), 3000);
        loadStudent();
      }
    } finally {
      setAnalysingWeekId(null);
    }
  };

  if (loading) {
    return <div className="p-8 text-center text-xs text-slate-400">Loading student dossier...</div>;
  }

  if (!student) {
    return (
      <div className="p-8 text-center text-xs text-rose-500">
        Student profile not found or access restricted.
      </div>
    );
  }

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      <div>
        <Link
          to="/admin/students"
          className="inline-flex items-center text-xs font-semibold text-slate-500 hover:text-slate-800"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back to Students Cohort
        </Link>
      </div>

      {/* Student Banner */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-100 flex items-center justify-center font-black text-indigo-600 text-lg">
            {student.name.slice(0, 2).toUpperCase()}
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <h1 className="text-xl font-bold text-slate-900">{student.name}</h1>
              <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-700">
                {student.batch?.name || "General Batch"}
              </span>
            </div>
            <p className="text-xs text-slate-500">{student.email} • Timezone: {student.timezone}</p>
          </div>
        </div>

        <div className="flex items-center space-x-2 text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200 text-slate-600">
          <Shield className="w-4 h-4 text-indigo-600" />
          <span>Read-Only Student Entries • Mentor Feedback Enabled</span>
        </div>
      </div>

      {toast && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {toast}
        </div>
      )}

      {/* Tabs */}
      <div className="flex items-center gap-1 overflow-x-auto flex-nowrap whitespace-nowrap border-b border-slate-200 text-xs font-semibold">
        {[
          { id: "goals", label: `Weekly & Daily Goals (${student.weeks?.length || 0})` },
          { id: "reports", label: "AI Reflection Reports" },
          { id: "monthly", label: "Monthly View" },
          { id: "learnings", label: `Learning Logs (${student.learnings?.length || 0})` },
          { id: "comments", label: `Mentor Comments (${mentorComments.length})` },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={`pb-3 px-4 transition border-b-2 ${
              activeTab === tab.id
                ? "border-indigo-600 text-indigo-600"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab 1: Goals & Reflections */}
      {activeTab === "goals" && (
        <div className="space-y-6">
          {student.weeks?.map((w: any) => (
            <div key={w.id} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b pb-3 border-slate-100">
                <div>
                  <span className="text-xs font-bold text-indigo-600 uppercase">Week Cycle</span>
                  <h3 className="text-base font-bold text-slate-900">
                    {w.weekStart} &rarr; {w.weekEnd}
                  </h3>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-700">
                  Status: {w.status}
                </span>
              </div>

              <div className="space-y-4">
                {w.goals?.map((g: any) => (
                  <div key={g.id} className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                          {g.category}
                        </span>
                        <span className="text-xs text-slate-500">Weight: {g.weight}x</span>
                        <span className="text-sm font-bold text-slate-900">{g.title}</span>
                      </div>
                    </div>

                    <div className="pl-4 space-y-2 border-l-2 border-slate-200 pt-1">
                      {g.dailyGoals?.map((dg: any) => (
                        <div key={dg.id} className="text-xs bg-white p-3 rounded-lg border border-slate-200 space-y-1">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-900">{dg.title}</span>
                            <span className="text-slate-400 font-mono text-[10px]">{dg.goalDate}</span>
                          </div>

                          {dg.reflection ? (
                            <div className="mt-1 space-y-1 text-slate-700 bg-slate-50 p-2 rounded">
                              <div><span className="font-semibold text-slate-900">What student did:</span> {dg.reflection.didText}</div>
                              {dg.reflection.blockedText && (
                                <div><span className="font-semibold text-slate-900">Blockers:</span> {dg.reflection.blockedText}</div>
                              )}
                              {dg.reflection.learnedText && (
                                <div><span className="font-semibold text-slate-900">Learnings:</span> {dg.reflection.learnedText}</div>
                              )}
                            </div>
                          ) : (
                            <span className="text-rose-500 italic block text-[11px]">No reflection recorded (Score 0)</span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Reports */}
      {activeTab === "reports" && (
        <div className="space-y-6">
          {student.weeks?.map((w: any) => {
            const report = w.reports?.[0];
            let reportData = null;
            if (report?.reportJson) {
              try {
                reportData = JSON.parse(report.reportJson);
              } catch {}
            }

            return (
              <div key={w.id} className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-3 border-slate-100">
                  <div>
                    <span className="text-xs font-bold text-indigo-600 uppercase">Week Report</span>
                    <h3 className="text-base font-bold text-slate-900">{w.weekStart} &rarr; {w.weekEnd}</h3>
                  </div>
                  <div className="flex items-center space-x-3">
                    <div className="text-right">
                      <span className="text-2xl font-black text-slate-900">
                        {report ? `${Math.round(report.overallPercent)}%` : "Not Analysed"}
                      </span>
                      <span className="block text-[10px] text-slate-400">Audited Score</span>
                    </div>
                    <button
                      onClick={() => handleAnalyseWeek(w.id)}
                      disabled={analysingWeekId === w.id}
                      className="inline-flex items-center px-3 py-1.5 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 rounded-lg text-xs font-semibold"
                    >
                      <Sparkles className="w-3.5 h-3.5 mr-1" />
                      {analysingWeekId === w.id ? "Analysing..." : report ? "Re-Analyse" : "Analyse Now"}
                    </button>
                  </div>
                </div>

                {reportData && (
                  <div className="space-y-3 text-xs">
                    <p className="p-3 rounded-xl bg-slate-50 text-slate-800 leading-relaxed">
                      {reportData.summary}
                    </p>
                    <div className="p-2.5 rounded-lg bg-blue-50 border border-blue-200 font-mono text-blue-900">
                      Formula: {reportData.breakdown?.formula}
                    </div>
                    {reportData.goals?.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                        {reportData.goals.map((g: any) => (
                          <div key={g.goal_id} className="p-2.5 rounded-lg border bg-white">
                            <div className="flex justify-between font-bold text-slate-900">
                              <span className="truncate max-w-[200px]">{g.title}</span>
                              <span>{g.score}%</span>
                            </div>
                            <p className="text-[11px] text-slate-500 mt-0.5">{g.reason}</p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Tab 3: Monthly View */}
      {activeTab === "monthly" && (
        <div className="space-y-6">
          <div className="bg-white p-5 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Monthly Rollup ({selectedMonth})</h3>
              <p className="text-xs text-slate-500">{monthlyData?.calculationFormula}</p>
            </div>
            <input
              type="month"
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3 py-2 border border-slate-300 rounded-xl text-xs bg-slate-50"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
              <span className="text-xs font-semibold text-slate-500 uppercase">Monthly Score</span>
              <div className="text-3xl font-extrabold text-indigo-600 mt-1">
                {monthlyData?.monthlyPercent ? `${Math.round(monthlyData.monthlyPercent)}%` : "N/A"}
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
              <span className="text-xs font-semibold text-slate-500 uppercase">Weeks in Month</span>
              <div className="text-3xl font-extrabold text-slate-900 mt-1">
                {monthlyData?.totalWeeks || 0}
              </div>
            </div>
            <div className="bg-white p-5 rounded-2xl border border-slate-200/80">
              <span className="text-xs font-semibold text-slate-500 uppercase">Repeated Misses</span>
              <div className="text-3xl font-extrabold text-rose-600 mt-1">
                {monthlyData?.repeatedMisses?.length || 0}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {monthlyData?.weeks?.map((w: any, idx: number) => (
              <div key={w.weekId || idx} className="bg-white p-5 rounded-2xl border border-slate-200/80 space-y-2">
                <div className="flex justify-between items-center">
                  <span className="text-xs font-bold text-slate-900">{w.weekStart} &rarr; {w.weekEnd}</span>
                  <span className="text-lg font-black text-indigo-600">
                    {w.percent !== null ? `${Math.round(w.percent)}%` : "Pending"}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500">{w.goalCount} weekly goals</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 4: Learnings */}
      {activeTab === "learnings" && (
        <div className="space-y-3">
          {student.learnings?.map((l: any) => (
            <div key={l.id} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm text-xs space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded">
                  {l.theme || l.source}
                </span>
                <span className="text-slate-400">{l.date}</span>
              </div>
              <p className="text-slate-900 font-medium leading-relaxed">{l.text}</p>
            </div>
          ))}
        </div>
      )}

      {/* Tab 5: Mentor & Admin Comments (PRD F16) */}
      {activeTab === "comments" && (
        <div className="space-y-6">
          <form onSubmit={handlePostComment} className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm space-y-4 text-xs">
            <h3 className="text-sm font-bold text-slate-900 flex items-center">
              <MessageSquare className="w-4 h-4 mr-2 text-indigo-600" />
              Leave Mentor / Advisor Comment
            </h3>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Related Week (Optional)
              </label>
              <select
                value={commentWeekId}
                onChange={(e) => setCommentWeekId(e.target.value)}
                className="w-full sm:w-72 px-3 py-2 border border-slate-300 rounded-xl bg-slate-50"
              >
                <option value="">General Feedback</option>
                {student.weeks?.map((w: any) => (
                  <option key={w.id} value={w.id}>
                    {w.weekStart} → {w.weekEnd}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Feedback Comment *
              </label>
              <textarea
                required
                rows={3}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write constructive feedback, coaching advice, or check-in notes..."
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
              />
            </div>

            <div className="text-right">
              <button
                type="submit"
                disabled={postingComment}
                className="inline-flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                {postingComment ? "Posting..." : "Post Comment & Notify Student"}
              </button>
            </div>
          </form>

          <div className="space-y-3">
            {mentorComments.length === 0 ? (
              <div className="bg-white p-8 rounded-2xl border border-slate-200/80 text-center text-xs text-slate-400">
                No mentor comments posted for this student yet.
              </div>
            ) : (
              mentorComments.map((mc) => (
                <div key={mc.id} className="bg-white p-4 rounded-xl border border-slate-200/80 shadow-sm text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold text-indigo-700">
                      {mc.authorName} ({mc.authorRole})
                    </span>
                    <span className="text-slate-400">
                      {new Date(mc.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-800 leading-relaxed">{mc.content}</p>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
