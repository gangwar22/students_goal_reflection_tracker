import { useEffect, useState } from "react";
import {
  Target,
  Plus,
  Trash2,
  Calendar,
  CheckCircle2,
  ShieldAlert,
  UserPlus,
  Users,
  Search,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getTodayString } from "@/lib/date-utils";

interface AssignedStudent {
  id: string;
  name: string;
  email: string;
}

interface SchoolMonthlyGoal {
  id: string;
  school: string;
  month: string;
  title: string;
  description?: string | null;
  category: string;
  priority: string;
  assignedStudentIds?: string[];
  assignedStudents?: AssignedStudent[];
  createdBy: string;
  creatorRole: string;
  createdAt: string;
}

export default function AdminMonthlyGoalsPage() {
  const [selectedMonth, setSelectedMonth] = useState(getTodayString().substring(0, 7));
  const [goals, setGoals] = useState<SchoolMonthlyGoal[]>([]);
  const [sobStudents, setSobStudents] = useState<AssignedStudent[]>([]);
  const [canManage, setCanManage] = useState(false);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);

  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("Career");
  const [priority, setPriority] = useState("High");
  const [createStudentIds, setCreateStudentIds] = useState<string[]>([]);
  const [createStudentSearch, setCreateStudentSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Student assignment modal state
  const [assignGoal, setAssignGoal] = useState<SchoolMonthlyGoal | null>(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [assignSaving, setAssignSaving] = useState(false);
  const [assignErr, setAssignErr] = useState<string | null>(null);

  const loadGoals = async (month: string) => {
    setLoading(true);
    try {
      const res = await apiFetch(`/api/monthly-goals?month=${month}`);
      const data = await res.json();
      setGoals(data.monthlyGoals || []);
      const mgr = Boolean(data.canManage);
      setCanManage(mgr);

      if (mgr) {
        const sRes = await apiFetch("/api/monthly-goals/students");
        if (sRes.ok) {
          const sJson = await sRes.json();
          setSobStudents(sJson.students || []);
        }
      }
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGoals(selectedMonth);
  }, [selectedMonth]);

  const openAssignModal = (goal: SchoolMonthlyGoal) => {
    setAssignGoal(goal);
    setSelectedStudentIds(goal.assignedStudentIds || []);
    setStudentSearch("");
    setAssignErr(null);
  };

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
          assignedStudentIds: createStudentIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to add monthly goal");

      setShowModal(false);
      setTitle("");
      setDescription("");
      setCreateStudentIds([]);
      setCreateStudentSearch("");
      setToast(
        createStudentIds.length > 0
          ? `Monthly goal created and shown on ${createStudentIds.length} student(s)' dashboard!`
          : "Monthly goal created. Add student names so it appears on their dashboards."
      );
      setTimeout(() => setToast(null), 4000);
      await loadGoals(selectedMonth);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const toggleStudentSelection = (id: string) => {
    setSelectedStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
  };

  const handleSaveAssignedStudents = async () => {
    if (!assignGoal) return;
    setAssignSaving(true);
    setAssignErr(null);
    try {
      const res = await apiFetch(`/api/monthly-goals/${assignGoal.id}/students`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentIds: selectedStudentIds }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to save assigned students");

      setAssignGoal(null);
      setToast(
        `Monthly goal "${assignGoal.title}" assigned to ${selectedStudentIds.length} student(s)!`
      );
      setTimeout(() => setToast(null), 4000);
      await loadGoals(selectedMonth);
    } catch (err: any) {
      setAssignErr(err.message);
    } finally {
      setAssignSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm("Remove this monthly goal?")) return;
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

  const filteredSobStudents = sobStudents.filter((s) => {
    if (!studentSearch.trim()) return true;
    const q = studentSearch.trim().toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const filteredCreateStudents = sobStudents.filter((s) => {
    if (!createStudentSearch.trim()) return true;
    const q = createStudentSearch.trim().toLowerCase();
    return s.name.toLowerCase().includes(q) || s.email.toLowerCase().includes(q);
  });

  const toggleCreateStudent = (id: string) => {
    setCreateStudentIds((prev) =>
      prev.includes(id) ? prev.filter((sid) => sid !== id) : [...prev, id]
    );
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
            Set monthly goals and select the SOB students who should see and work on each goal.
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
                setCreateStudentIds([]);
                setCreateStudentSearch("");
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
          <span>Only Mentors with SOB access can add or edit SOB Monthly Goals.</span>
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
              Create a monthly goal, then add the names of SOB students who should see it on their dashboard.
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
          goals.map((g) => {
            const assigned = g.assignedStudents || [];
            return (
              <div
                key={g.id}
                className="bg-white rounded-2xl border border-slate-200/80 p-5 shadow-sm space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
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
                    <div className="flex items-center space-x-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => openAssignModal(g)}
                        className="inline-flex items-center px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 text-xs font-semibold transition"
                      >
                        <UserPlus className="w-3.5 h-3.5 mr-1.5" />
                        {assigned.length > 0 ? `Students (${assigned.length})` : "Add Students"}
                      </button>
                      <button
                        onClick={() => handleDelete(g.id)}
                        className="p-2 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                        title="Delete monthly goal"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Assigned Students Strip */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                  <span className="inline-flex items-center text-[11px] font-semibold text-slate-500 mr-1">
                    <Users className="w-3.5 h-3.5 mr-1 text-slate-400" />
                    Visible to:
                  </span>
                  {assigned.length === 0 ? (
                    <span className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded-full font-medium">
                      No students added yet (only visible once students are added)
                    </span>
                  ) : (
                    assigned.map((st) => (
                      <span
                        key={st.id}
                        className="inline-flex items-center px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200 text-[11px] font-medium"
                      >
                        {st.name}
                      </span>
                    ))
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Add Monthly Goal Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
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

              {/* Add Students directly while creating Monthly Goal */}
              <div className="space-y-2 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <label className="block font-semibold text-slate-700 uppercase">
                    Add Students (Shows on their Dashboard)
                  </label>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCreateStudentIds(sobStudents.map((s) => s.id))}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateStudentIds([])}
                      className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-[11px]"
                    >
                      Clear
                    </button>
                  </div>
                </div>

                <div className="relative">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                  <input
                    type="text"
                    value={createStudentSearch}
                    onChange={(e) => setCreateStudentSearch(e.target.value)}
                    placeholder="Search SOB student by name or email..."
                    className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-900"
                  />
                </div>

                <div className="max-h-40 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
                  {sobStudents.length === 0 ? (
                    <div className="p-4 text-center text-slate-400">
                      No active SOB students found yet.
                    </div>
                  ) : filteredCreateStudents.length === 0 ? (
                    <div className="p-4 text-center text-slate-400">
                      No students match &ldquo;{createStudentSearch}&rdquo;.
                    </div>
                  ) : (
                    filteredCreateStudents.map((st) => {
                      const checked = createStudentIds.includes(st.id);
                      return (
                        <label
                          key={st.id}
                          className={`flex items-center justify-between px-3 py-2 cursor-pointer transition ${
                            checked ? "bg-indigo-50/60" : "hover:bg-slate-50"
                          }`}
                        >
                          <div className="flex items-center space-x-2.5 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleCreateStudent(st.id)}
                              className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                            />
                            <div className="min-w-0">
                              <div className="font-semibold text-slate-900 truncate">{st.name}</div>
                              <div className="text-[10px] text-slate-400 truncate">{st.email}</div>
                            </div>
                          </div>
                          {checked && (
                            <span className="text-[10px] font-bold text-indigo-600 shrink-0 ml-2">
                              Added
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
                <div className="text-[11px] text-slate-500">
                  {createStudentIds.length} student{createStudentIds.length === 1 ? "" : "s"} selected
                  {" "}(only selected students will see this goal on their dashboard).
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
                  {submitting
                    ? "Publishing..."
                    : createStudentIds.length > 0
                    ? `Publish to ${createStudentIds.length} Student(s)`
                    : "Save Monthly Goal"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Assign Students Modal */}
      {assignGoal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between border-b pb-3 border-slate-100 gap-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Add Students to Monthly Goal
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Select SOB students who should see &ldquo;{assignGoal.title}&rdquo;.
                </p>
              </div>
              <button
                onClick={() => setAssignGoal(null)}
                className="text-slate-400 hover:text-slate-600 text-sm"
              >
                ✕
              </button>
            </div>

            {assignErr && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-lg">
                {assignErr}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="relative flex-1 min-w-[180px]">
                <Search className="w-3.5 h-3.5 absolute left-3 top-2.5 text-slate-400" />
                <input
                  type="text"
                  value={studentSearch}
                  onChange={(e) => setStudentSearch(e.target.value)}
                  placeholder="Search SOB student by name or email..."
                  className="w-full pl-8 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-900"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds(sobStudents.map((s) => s.id))}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Select All
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedStudentIds([])}
                  className="px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold"
                >
                  Clear
                </button>
              </div>
            </div>

            <div className="max-h-64 overflow-y-auto divide-y divide-slate-100 border border-slate-200 rounded-xl">
              {sobStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No active SOB students found.
                </div>
              ) : filteredSobStudents.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">
                  No students match &ldquo;{studentSearch}&rdquo;.
                </div>
              ) : (
                filteredSobStudents.map((st) => {
                  const checked = selectedStudentIds.includes(st.id);
                  return (
                    <label
                      key={st.id}
                      className={`flex items-center justify-between px-3.5 py-2.5 cursor-pointer text-xs transition ${
                        checked ? "bg-indigo-50/60" : "hover:bg-slate-50"
                      }`}
                    >
                      <div className="flex items-center space-x-3 min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleStudentSelection(st.id)}
                          className="w-4 h-4 text-indigo-600 rounded border-slate-300"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">{st.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{st.email}</div>
                        </div>
                      </div>
                      {checked && (
                        <span className="text-[10px] font-bold text-indigo-600 shrink-0 ml-2">
                          Added
                        </span>
                      )}
                    </label>
                  );
                })
              )}
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 text-xs">
              <span className="text-slate-500 font-medium">
                {selectedStudentIds.length} student{selectedStudentIds.length === 1 ? "" : "s"} selected
              </span>
              <div className="flex items-center space-x-2">
                <button
                  type="button"
                  onClick={() => setAssignGoal(null)}
                  className="px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSaveAssignedStudents}
                  disabled={assignSaving}
                  className="px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-xl disabled:opacity-50"
                >
                  {assignSaving ? "Saving..." : "Save Assigned Students"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
