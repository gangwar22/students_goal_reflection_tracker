import { useEffect, useState } from "react";
import { Target, Plus, Trash2, Calendar, CheckCircle2, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getTodayString } from "@/lib/date-utils";

interface SchoolMonthlyGoal {
  id: string;
  school: string;
  month: string;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  createdBy: string;
  creatorRole: string;
  createdAt: string;
}

export default function AdminMonthlyGoalsPage() {
  const [selectedMonth, setSelectedMonth] = useState(getTodayString().substring(0, 7));
  const [goals, setGoals] = useState<SchoolMonthlyGoal[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Career");
  const [priority, setPriority] = useState("High");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadGoals = async (month: string) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/monthly-goals?month=${month}`);
      const data = await res.json();
      setGoals(data.monthlyGoals || []);
      setCanManage(Boolean(data.canManage));
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGoals(selectedMonth);
  }, [selectedMonth]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      const res = await apiFetch("/api/monthly-goals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          school: "SOB",
          month: selectedMonth,
          title,
          description,
          category,
          priority,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add monthly goal");

      setShowModal(false);
      setTitle("");
      setDescription("");
      setToast(
        `Monthly goal published to all SOB students (${data.notifiedStudents || 0} notified)!`
      );
      setTimeout(() => setToast(null), 4000);
      loadGoals(selectedMonth);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Remove this monthly goal for all SOB students?")) return;
    try {
      const res = await apiFetch(`/api/monthly-goals/${id}`, { method: "DELETE" });
      if (res.ok) {
        loadGoals(selectedMonth);
      } else {
        const d = await res.json();
        alert(d.error || "Could not delete");
      }
    } catch {}
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-amber-700 uppercase tracking-wider mb-1">
            <Target className="w-4 h-4" />
            <span>SOB &bull; School of Business</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            SOB Monthly Goals
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Goals added here are automatically visible to all SOB students and mentors.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <input
            type="month"
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="px-3 py-2 border border-slate-300 rounded-xl text-xs font-medium bg-slate-50 text-slate-900"
          />
          {canManage && (
            <button
              onClick={() => {
                setErrorMsg(null);
                setShowModal(true);
              }}
              className="inline-flex items-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
            >
              <Plus className="w-4 h-4 mr-1.5" />
              Add SOB Monthly Goal
            </button>
          )}
        </div>
      </div>

      {toast && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center font-medium">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {!loading && !canManage && (
        <div className="bg-amber-50 border border-amber-200 text-amber-900 p-4 rounded-xl flex items-center space-x-2 text-xs">
          <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0" />
          <span>Only Mentors with SOB access or Admins can add or edit SOB Monthly Goals.</span>
        </div>
      )}

      {/* Goals List */}
      <div className="space-y-3">
        {loading ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
            Loading monthly goals...
          </div>
        ) : goals.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-3">
            <Calendar className="w-10 h-10 text-slate-300 mx-auto" />
            <h3 className="text-base font-bold text-slate-900">
              No SOB monthly goals set for {selectedMonth}
            </h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Add shared monthly targets so every SOB student can track them on their Dashboard and Monthly View.
            </p>
            {canManage && (
              <button
                onClick={() => setShowModal(true)}
                className="inline-flex items-center px-4 py-2 bg-indigo-600 text-white rounded-xl text-xs font-semibold"
              >
                <Plus className="w-4 h-4 mr-1.5" />
                Add First Monthly Goal
              </button>
            )}
          </div>
        ) : (
          goals.map((g) => (
            <div
              key={g.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm flex items-start justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
                    {g.school} &bull; {g.month}
                  </span>
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-blue-50 text-blue-700 border border-blue-200">
                    {g.category}
                  </span>
                  <span
                    className={`text-[10px] font-semibold px-2 py-0.5 rounded-md border ${
                      g.priority === "Critical"
                        ? "bg-rose-50 text-rose-700 border-rose-200"
                        : g.priority === "High"
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    {g.priority} Priority
                  </span>
                </div>
                <h3 className="text-base font-bold text-slate-900">{g.title}</h3>
                {g.description && (
                  <p className="text-xs text-slate-600 leading-relaxed">{g.description}</p>
                )}
                <div className="text-[11px] text-slate-400 pt-1">
                  Added by <strong className="text-slate-600">{g.createdBy}</strong>
                </div>
              </div>

              {canManage && (
                <button
                  onClick={() => handleDelete(g.id)}
                  className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition shrink-0"
                  title="Delete monthly goal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          ))
        )}
      </div>

      {/* Add Monthly Goal Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Add SOB Monthly Goal ({selectedMonth})
              </h3>
              <button
                onClick={() => setShowModal(false)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>

            {errorMsg && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  Monthly Goal Title *
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Launch Market Research Survey & Pitch Deck"
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  Description / Target Outcome
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Interview 15 target customers and finalize your B2B go-to-market deck..."
                  className="w-full px-3 py-2 border border-slate-300 rounded-xl text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">
                    Category
                  </label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-900"
                  >
                    <option value="Career">Business / Career</option>
                    <option value="Academic">Case Study / Academic</option>
                    <option value="Technical">Analytics / Technical</option>
                    <option value="Personal">Leadership / Personal</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-900"
                  >
                    <option value="Normal">Normal</option>
                    <option value="High">High</option>
                    <option value="Critical">Critical</option>
                  </select>
                </div>
              </div>

              <div className="flex justify-end space-x-2 pt-3 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl disabled:opacity-50"
                >
                  {submitting ? "Publishing..." : "Publish to All SOB Students"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
