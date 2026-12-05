import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  CheckCircle2,
  Lock,
  Sparkles,
  ArrowRight,
  Calendar,
  Award,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getSchoolBadgeClass, SCHOOLS, SchoolCode } from "@/lib/schools";

interface CourseItem {
  id: string;
  name: string;
  school: SchoolCode;
  schoolName: string;
  track: string;
  description: string;
  levelOrder: number;
  prerequisiteTrack: string | null;
  startDate: string;
  endDate: string;
  isCurrentActiveCohort: boolean;
  enrollmentStatus: "not_enrolled" | "active" | "completed";
  enrolledAt: string | null;
  completedAt: string | null;
  canEnroll: boolean;
  prerequisiteMet: boolean;
}

interface SchoolAccessInfo {
  selectedSchool: SchoolCode | null;
  allowedSchools: SchoolCode[];
  requestedSchool: SchoolCode | null;
  hasSchoolAccess: boolean;
  schoolMeta: { code: SchoolCode; name: string; tagline: string } | null;
}

export default function CoursesPage() {
  const [courses, setCourses] = useState<CourseItem[]>([]);
  const [schoolAccess, setSchoolAccess] = useState<SchoolAccessInfo | null>(null);
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadCourses = async () => {
    setLoading(true);
    try {
      const res = await apiFetch("/api/courses");
      const data = await res.json();
      setCourses(data.courses || []);
      setSchoolAccess(data.schoolAccess || null);
      setStats(data.stats || null);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
  }, []);

  const handleAction = async (batchId: string, action: "complete" | "enroll" | "switch") => {
    setBusyId(batchId);
    setToast(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch(`/api/courses/${batchId}/${action}`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Action failed");
      setToast(data.message);
      await loadCourses();
      setTimeout(() => setToast(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleSwitchSchool = async (school: SchoolCode) => {
    setBusyId(`school-${school}`);
    setToast(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/courses/switch-school", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ school }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Could not switch school");
      setToast(data.message);
      await loadCourses();
      setTimeout(() => setToast(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestSchool = async (school: SchoolCode) => {
    setBusyId(`req-${school}`);
    setToast(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/courses/request-school", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ school }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setToast(data.message);
      await loadCourses();
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setBusyId(null);
    }
  };

  const activeSchool = schoolAccess?.selectedSchool;
  const allowedSchools = schoolAccess?.allowedSchools || [];
  const hasSchoolAccess = schoolAccess?.hasSchoolAccess ?? true;

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-5xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1">
            <span className="inline-flex items-center space-x-1.5 text-xs font-semibold text-indigo-600 uppercase tracking-wider">
              <GraduationCap className="w-4 h-4" />
              <span>Your School Courses</span>
            </span>
            {activeSchool && (
              <span
                className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${getSchoolBadgeClass(
                  activeSchool
                )}`}
              >
                {activeSchool} &bull; {schoolAccess?.schoolMeta?.name}
              </span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            Courses &amp; Learning Tracks
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            {hasSchoolAccess && activeSchool
              ? `Showing courses for ${activeSchool} (${schoolAccess?.schoolMeta?.name}) approved by Admin.`
              : "Courses depend on your selected School and Admin approval."}
          </p>
        </div>

        {stats && (
          <div className="flex items-center space-x-3 bg-slate-50 px-4 py-2.5 rounded-xl border border-slate-200 text-xs shrink-0">
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Avg Score</span>
              <span className="font-extrabold text-slate-900 text-sm">{stats.averageScore}%</span>
            </div>
            <div className="h-6 w-px bg-slate-200"></div>
            <div>
              <span className="text-slate-400 block text-[10px] uppercase font-bold">Reflections</span>
              <span className="font-extrabold text-slate-900 text-sm">{stats.reflectionCount}</span>
            </div>
          </div>
        )}
      </div>

      {/* Approved Schools Switcher (only shown if student has >1 Admin-approved schools) */}
      {allowedSchools.length > 1 && (
        <div className="bg-white px-4 py-3 rounded-xl border border-slate-200/80 flex flex-wrap items-center justify-between gap-3 text-xs">
          <span className="font-semibold text-slate-700">
            Admin Approved Schools for Your Account:
          </span>
          <div className="flex items-center gap-2">
            {allowedSchools.map((sch) => (
              <button
                key={sch}
                onClick={() => handleSwitchSchool(sch)}
                disabled={busyId === `school-${sch}` || activeSchool === sch}
                className={`px-3 py-1.5 rounded-lg font-bold border transition ${
                  activeSchool === sch
                    ? "bg-blue-600 text-white border-blue-600"
                    : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                {sch}
              </button>
            ))}
          </div>
        </div>
      )}

      {toast && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center font-medium">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 flex-shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-medium">
          {errorMsg}
        </div>
      )}

      {/* Courses Area */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-400">
          Loading courses...
        </div>
      ) : !hasSchoolAccess ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center space-y-5 shadow-sm">
          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
            <ShieldAlert className="w-6 h-6" />
          </div>

          <div className="space-y-1.5 max-w-md mx-auto">
            <h2 className="text-lg font-bold text-slate-900">
              {activeSchool
                ? `Waiting for Admin Access to ${activeSchool}`
                : "No School Course Access Yet"}
            </h2>
            <p className="text-xs text-slate-600 leading-relaxed">
              {activeSchool
                ? `You selected ${activeSchool} (${
                    SCHOOLS.find((s) => s.code === activeSchool)?.name || activeSchool
                  }), but Admin has not enabled ${activeSchool} courses for your account yet.`
                : "Please ask your Admin to grant course access for SOP, SOF, or SOB."}
            </p>
          </div>

          {allowedSchools.length > 0 && (
            <div className="pt-2 space-y-2">
              <div className="text-xs font-semibold text-slate-700">
                Your Admin-approved School{allowedSchools.length > 1 ? "s" : ""}:
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {allowedSchools.map((sch) => (
                  <button
                    key={sch}
                    onClick={() => handleSwitchSchool(sch)}
                    disabled={busyId !== null}
                    className="inline-flex items-center px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition"
                  >
                    Open Approved {sch} Courses
                    <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSchool && !allowedSchools.includes(activeSchool) && (
            <div className="pt-1">
              <button
                onClick={() => handleRequestSchool(activeSchool)}
                disabled={busyId !== null}
                className="inline-flex items-center px-4 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
              >
                Notify Admin for {activeSchool} Access
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {courses.map((course) => {
            const isCompleted = course.enrollmentStatus === "completed";
            const isActive = course.enrollmentStatus === "active";
            const isLocked = !course.prerequisiteMet && course.enrollmentStatus === "not_enrolled";

            return (
              <div
                key={course.id}
                className={`bg-white rounded-2xl border p-6 shadow-sm flex flex-col justify-between space-y-5 transition ${
                  course.isCurrentActiveCohort
                    ? "border-blue-400 ring-2 ring-blue-500/15"
                    : "border-slate-200/80 hover:border-slate-300"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${getSchoolBadgeClass(
                        course.school
                      )}`}
                    >
                      {course.school} &bull; Level {course.levelOrder} ({course.track})
                    </span>

                    {isCompleted ? (
                      <span className="inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                        <Award className="w-3.5 h-3.5 mr-1" />
                        Completed
                      </span>
                    ) : isActive ? (
                      <span className="inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-full bg-blue-100 text-blue-800">
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1" />
                        {course.isCurrentActiveCohort ? "Active Program" : "Enrolled"}
                      </span>
                    ) : isLocked ? (
                      <span className="inline-flex items-center text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                        <Lock className="w-3.5 h-3.5 mr-1" />
                        Complete {course.prerequisiteTrack} First
                      </span>
                    ) : (
                      <span className="text-[11px] font-semibold px-2.5 py-1 rounded-full bg-slate-100 text-slate-600">
                        Open for Enrollment
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900">{course.name}</h3>
                    <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">
                      {course.description}
                    </p>
                  </div>

                  <div className="flex items-center text-[11px] text-slate-400 space-x-1.5 pt-1">
                    <Calendar className="w-3.5 h-3.5" />
                    <span>
                      {new Date(course.startDate).toLocaleDateString()} &rarr;{" "}
                      {new Date(course.endDate).toLocaleDateString()}
                    </span>
                  </div>
                </div>

                {/* Action Footer */}
                <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {isActive && (
                    <>
                      <button
                        onClick={() => handleAction(course.id, "complete")}
                        disabled={busyId === course.id}
                        className="inline-flex items-center px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-50"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 mr-1.5" />
                        {busyId === course.id ? "Updating..." : "Mark Course Completed"}
                      </button>

                      {!course.isCurrentActiveCohort && (
                        <button
                          onClick={() => handleAction(course.id, "switch")}
                          disabled={busyId === course.id}
                          className="inline-flex items-center px-3 py-2 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                        >
                          <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                          Set Active
                        </button>
                      )}
                    </>
                  )}

                  {isCompleted && (
                    <div className="flex items-center justify-between w-full text-xs">
                      <span className="text-emerald-700 font-semibold">
                        Completed on{" "}
                        {course.completedAt
                          ? new Date(course.completedAt).toLocaleDateString()
                          : "Today"}
                      </span>
                      {!course.isCurrentActiveCohort && (
                        <button
                          onClick={() => handleAction(course.id, "switch")}
                          disabled={busyId === course.id}
                          className="text-blue-600 hover:text-blue-800 font-semibold"
                        >
                          Switch Back
                        </button>
                      )}
                    </div>
                  )}

                  {course.enrollmentStatus === "not_enrolled" && (
                    <>
                      {course.canEnroll ? (
                        <button
                          onClick={() => handleAction(course.id, "enroll")}
                          disabled={busyId === course.id}
                          className="w-full inline-flex items-center justify-center px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-50"
                        >
                          <Sparkles className="w-3.5 h-3.5 mr-1.5" />
                          {busyId === course.id ? "Enrolling..." : `Enroll in ${course.track}`}
                          <ArrowRight className="w-3.5 h-3.5 ml-1.5" />
                        </button>
                      ) : (
                        <div className="w-full p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-[11px] text-amber-900">
                          Complete <strong>{course.prerequisiteTrack}</strong> first to unlock this course.
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="text-center pt-2">
        <Link
          to="/app/weekly-goals"
          className="inline-flex items-center text-xs font-semibold text-blue-600 hover:text-blue-800"
        >
          Go to Weekly Goals &rarr;
        </Link>
      </div>
    </div>
  );
}
