import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  Mail,
  ArrowRight,
  ShieldAlert,
  CheckCircle2,
  Bell,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getSchoolBadgeClass, SCHOOLS, SchoolCode } from "@/lib/schools";

export default function AdminAtRiskPage() {
  const [atRiskStudents, setAtRiskStudents] = useState<any[]>([]);
  const [selectedSchool, setSelectedSchool] = useState<"ALL" | SchoolCode>("ALL");
  const [allowedSchools, setAllowedSchools] = useState<SchoolCode[]>(["SOP", "SOF", "SOB"]);
  const [nudgeMsg, setNudgeMsg] = useState<string | null>(null);
  const [nudgingId, setNudgingId] = useState<string | null>(null);
  const [dispatching, setDispatching] = useState(false);

  const fetchAtRisk = async () => {
    try {
      const [riskRes, meRes] = await Promise.all([
        apiFetch("/api/admin/students?risk=true"),
        apiFetch("/api/auth/me"),
      ]);
      const json = await riskRes.json();
      setAtRiskStudents(json.students || []);

      if (meRes.ok) {
        const meJson = await meRes.json();
        if (meJson.user?.role === "mentor" && Array.isArray(meJson.user.allowedSchools)) {
          setAllowedSchools(meJson.user.allowedSchools);
          if (meJson.user.allowedSchools.length === 1) {
            setSelectedSchool(meJson.user.allowedSchools[0]);
          }
        }
      }
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => {
    fetchAtRisk();
  }, []);

  const visibleSchools = SCHOOLS.filter((s) => allowedSchools.includes(s.code));
  const filteredAtRisk =
    selectedSchool === "ALL"
      ? atRiskStudents
      : atRiskStudents.filter((st) => st.school === selectedSchool);

  const handleNudge = async (id: string) => {
    setNudgingId(id);
    try {
      const res = await apiFetch(`/api/admin/students/${id}/nudge`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send nudge");
      setNudgeMsg(data.message);
      setTimeout(() => setNudgeMsg(null), 4000);
    } catch (err: any) {
      alert(err.message);
    } finally {
      setNudgingId(null);
    }
  };

  const handleTriggerAlerts = async () => {
    setDispatching(true);
    try {
      const res = await apiFetch("/api/notifications/dispatch", { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        const emailNote = data.emailConfigured
          ? `${data.emailsSent || 0} email reminder(s) sent!`
          : "In-app notifications sent (set SMTP_USER & SMTP_PASS in backend/.env to also deliver emails).";
        setNudgeMsg(
          `Alerts check completed: ${data.studentsChecked} students checked, ${data.alertsCreated} notifications dispatched. ${emailNote}`
        );
        setTimeout(() => setNudgeMsg(null), 6000);
      } else {
        alert(data.error || "Failed to trigger alerts");
      }
    } catch {
      alert("Network error dispatching alerts");
    } finally {
      setDispatching(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-rose-600 uppercase tracking-wider mb-1">
            <ShieldAlert className="w-4 h-4" />
            <span>Early Warning System</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">At-Risk Student Intervention</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Automatically flags students scoring below 40% for 2 weeks or inactive for 3+ days.
          </p>
        </div>

        <div>
          <button
            onClick={handleTriggerAlerts}
            disabled={dispatching}
            className="inline-flex items-center px-4 py-2.5 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white shadow-sm transition disabled:opacity-50"
          >
            <Bell className="w-4 h-4 mr-2" />
            {dispatching ? "Checking & Dispatching..." : "Scan & Dispatch Compliance Alerts"}
          </button>
        </div>
      </div>

      {nudgeMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {nudgeMsg}
        </div>
      )}

      {/* Course-Wise At-Risk Filter Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        {visibleSchools.length > 1 && (
          <button
            type="button"
            onClick={() => setSelectedSchool("ALL")}
            className={`text-left p-4 rounded-2xl border bg-white shadow-sm transition ${
              selectedSchool === "ALL"
                ? "border-rose-500 ring-2 ring-rose-500/20"
                : "border-slate-200/80 hover:border-slate-300"
            }`}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              All Courses
            </div>
            <div className="text-2xl font-black text-slate-900 mt-1">
              {atRiskStudents.length}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">Total at-risk</div>
          </button>
        )}

        {visibleSchools.map((sch) => {
          const count = atRiskStudents.filter((st) => st.school === sch.code).length;
          const active = selectedSchool === sch.code;
          return (
            <button
              key={sch.code}
              type="button"
              onClick={() => setSelectedSchool(sch.code)}
              className={`text-left p-4 rounded-2xl border bg-white shadow-sm transition ${
                active
                  ? "border-rose-500 ring-2 ring-rose-500/20"
                  : "border-slate-200/80 hover:border-slate-300"
              }`}
            >
              <span
                className={`inline-block text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full border ${getSchoolBadgeClass(
                  sch.code
                )}`}
              >
                {sch.code}
              </span>
              <div className="text-2xl font-black text-slate-900 mt-1.5">{count}</div>
              <div className="text-[11px] text-slate-500 truncate">{sch.name}</div>
            </button>
          );
        })}
      </div>

      {/* At-Risk Cards List */}
      <div className="space-y-4">
        {filteredAtRisk.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-12 text-center text-xs text-slate-400">
            <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto mb-2" />
            <h3 className="text-base font-bold text-slate-900">
              Zero At-Risk Students{selectedSchool !== "ALL" ? ` in ${selectedSchool}` : ""}
            </h3>
            <p className="mt-1 text-slate-500">All learners currently meet habit consistency and score thresholds.</p>
          </div>
        ) : (
          filteredAtRisk.map((st) => (
            <div
              key={st.id}
              className="bg-white rounded-2xl border-l-4 border-l-rose-500 border border-slate-200/80 p-6 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-bold text-slate-900">{st.name}</span>
                  {st.school && (
                    <span
                      className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${getSchoolBadgeClass(
                        st.school
                      )}`}
                    >
                      {st.school}
                    </span>
                  )}
                  <span className="text-xs px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                    {st.batchName}
                  </span>
                  <span className="text-[11px] font-bold px-2 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200">
                    {st.riskReason}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  Email: {st.email} • Last active: <b>{st.lastActive}</b> (Inactivity: {st.inactiveDays} days)
                </div>
                <div className="text-xs text-slate-700 font-medium pt-1">
                  Latest Weekly Score: <b className="text-rose-600">{st.weeklyPercent !== null ? `${st.weeklyPercent}%` : "0%"}</b>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto">
                <button
                  onClick={() => handleNudge(st.id)}
                  disabled={nudgingId === st.id}
                  className="flex-1 sm:flex-none justify-center px-3.5 py-2 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold flex items-center transition disabled:opacity-50"
                >
                  <Mail className="w-3.5 h-3.5 mr-1.5" />
                  {nudgingId === st.id ? "Sending..." : "Nudge Student"}
                </button>
                <Link
                  to={`/admin/students/${st.id}`}
                  className="flex-1 sm:flex-none justify-center px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold flex items-center transition"
                >
                  View Dossier
                  <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                </Link>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
