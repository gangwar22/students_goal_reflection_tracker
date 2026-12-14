import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  GraduationCap,
  Users,
  Search,
  AlertTriangle,
  Flame,
  CheckCircle2,
  ChevronRight,
  TrendingUp,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { getSchoolBadgeClass, SchoolCode } from "@/lib/schools";

interface CourseStudent {
  id: string;
  name: string;
  email: string;
  school: SchoolCode;
  batchName: string;
  weeklyPercent: number | null;
  monthlyPercent: number | null;
  streak: number;
  lastActive: string;
  isAtRisk: boolean;
  riskReason: string;
  isActive: boolean;
}

interface SchoolCourse {
  code: SchoolCode;
  name: string;
  tagline: string;
  studentCount: number;
  atRiskCount: number;
  averageWeeklyPercent: number;
  students: CourseStudent[];
}

export default function AdminCoursesPage() {
  const [courses, setCourses] = useState<SchoolCourse[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [selectedCode, setSelectedCode] = useState<SchoolCode>("SOP");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [riskOnly, setRiskOnly] = useState(false);

  useEffect(() => {
    const fetchCourses = async () => {
      setLoading(true);
      try {
        const res = await apiFetch("/api/admin/courses");
        if (res.status === 403) {
          setAccessDenied(true);
          setCourses([]);
          return;
        }
        const data = await res.json();
        const list: SchoolCourse[] = data.courses || [];
        setCourses(list);
        setIsAdmin(Boolean(data.isAdmin));
        if (list.length > 0 && !list.some((c) => c.code === selectedCode)) {
          setSelectedCode(list[0].code);
        }
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    fetchCourses();
  }, []);

  const activeCourse = courses.find((c) => c.code === selectedCode) || courses[0] || null;

  const filteredStudents = (activeCourse?.students || []).filter((st) => {
    if (riskOnly && !st.isAtRisk) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return st.name.toLowerCase().includes(q) || st.email.toLowerCase().includes(q);
    }
    return true;
  });

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
            <GraduationCap className="w-4 h-4" />
            <span>Courses (SOP / SOF / SOB)</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
            School Courses &amp; Enrolled Students
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Select SOP, SOF, or SOB to view all students enrolled in that course.
          </p>
        </div>

        {isAdmin && (
          <Link
            to="/admin/users"
            className="inline-flex items-center px-4 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-semibold transition self-start sm:self-auto"
          >
            Manage Student Schools &rarr;
          </Link>
        )}
      </div>

      {/* 3 Course Cards: SOP, SOF, SOB */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-xs text-slate-400">
          Loading courses...
        </div>
      ) : accessDenied ? (
        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center text-xs text-rose-700 font-medium">
          Courses section is restricted to Admin only.
        </div>
      ) : courses.length === 0 ? (
        <div className="bg-white rounded-2xl border border-amber-200 p-8 text-center text-xs text-amber-800">
          No course access assigned to your account yet.
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {courses.map((course) => {
              const isSelected = activeCourse?.code === course.code;
              return (
                <button
                  key={course.code}
                  type="button"
                  onClick={() => setSelectedCode(course.code)}
                  className={`text-left bg-white rounded-2xl border p-5 shadow-sm transition flex flex-col justify-between space-y-4 ${
                    isSelected
                      ? "border-indigo-500 ring-2 ring-indigo-500/20"
                      : "border-slate-200/80 hover:border-indigo-300"
                  }`}
                >
                  <div className="space-y-2 w-full">
                    <div className="flex items-center justify-between">
                      <span
                        className={`text-xs font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full border ${getSchoolBadgeClass(
                          course.code
                        )}`}
                      >
                        {course.code}
                      </span>
                      {isSelected && (
                        <span className="text-[10px] font-bold text-indigo-600 uppercase tracking-wider">
                          Selected
                        </span>
                      )}
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">{course.name}</h2>
                    <p className="text-xs text-slate-500">{course.tagline}</p>
                  </div>

                  <div className="pt-3 border-t border-slate-100 grid grid-cols-3 gap-2 w-full text-xs">
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        Students
                      </span>
                      <span className="font-extrabold text-slate-900 text-base flex items-center">
                        <Users className="w-3.5 h-3.5 mr-1 text-indigo-500" />
                        {course.studentCount}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        Avg Weekly
                      </span>
                      <span className="font-extrabold text-slate-900 text-base flex items-center">
                        <TrendingUp className="w-3.5 h-3.5 mr-1 text-emerald-500" />
                        {course.averageWeeklyPercent}%
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] text-slate-400 uppercase font-semibold block">
                        At-Risk
                      </span>
                      <span
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedCode(course.code);
                          setRiskOnly(true);
                        }}
                        title={`Show ${course.code} at-risk students`}
                        className={`font-extrabold text-base flex items-center hover:underline ${
                          course.atRiskCount > 0 ? "text-rose-600" : "text-slate-700"
                        }`}
                      >
                        {course.atRiskCount}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Students in Selected Course */}
          {activeCourse && (
            <div className="space-y-4">
              <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center space-x-2.5">
                  <span
                    className={`px-2.5 py-1 rounded-full font-bold border ${getSchoolBadgeClass(
                      activeCourse.code
                    )}`}
                  >
                    {activeCourse.code}
                  </span>
                  <span className="font-bold text-slate-900 text-sm">
                    {activeCourse.name} — {filteredStudents.length} Student
                    {filteredStudents.length === 1 ? "" : "s"}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                  <button
                    type="button"
                    onClick={() => setRiskOnly(!riskOnly)}
                    className={`px-3 py-2 rounded-xl font-semibold flex items-center transition ${
                      riskOnly
                        ? "bg-rose-600 text-white shadow-sm"
                        : "bg-slate-100 text-slate-700 hover:bg-slate-200"
                    }`}
                  >
                    <AlertTriangle className="w-3.5 h-3.5 mr-1.5" />
                    At-Risk Only
                  </button>

                  <div className="relative flex-1 sm:w-64">
                    <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
                    <input
                      type="text"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                      placeholder={`Search ${activeCourse.code} students...`}
                      className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-900 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </div>

              {/* Mobile Student Cards */}
              <div className="md:hidden space-y-3">
                {filteredStudents.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
                    No students found in {activeCourse.code}.
                  </div>
                ) : (
                  filteredStudents.map((st) => (
                    <div
                      key={st.id}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3 text-xs"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 text-sm truncate">{st.name}</div>
                          <div className="text-[11px] text-slate-400 truncate">{st.email}</div>
                        </div>
                        {st.isAtRisk ? (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] bg-rose-50 text-rose-700 border border-rose-200 shrink-0">
                            At-Risk
                          </span>
                        ) : (
                          <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                            On Track
                          </span>
                        )}
                      </div>
                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100">
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Weekly</span>
                          <span className="font-bold text-slate-900">
                            {st.weeklyPercent !== null ? `${st.weeklyPercent}%` : "Pending"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Monthly</span>
                          <span className="font-semibold text-slate-700">
                            {st.monthlyPercent !== null ? `${st.monthlyPercent}%` : "N/A"}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-400 uppercase block">Streak</span>
                          <span className="font-bold text-amber-600">{st.streak}d</span>
                        </div>
                      </div>
                      <div className="flex items-center justify-between pt-2 border-t border-slate-100">
                        <span className="text-[11px] text-slate-400">Last: {st.lastActive}</span>
                        <Link
                          to={`/admin/students/${st.id}`}
                          className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition"
                        >
                          Inspect
                          <ChevronRight className="w-3.5 h-3.5 ml-1" />
                        </Link>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-4">Student</th>
                        <th className="py-3 px-4">Weekly %</th>
                        <th className="py-3 px-4">Monthly %</th>
                        <th className="py-3 px-4">Streak</th>
                        <th className="py-3 px-4">Last Active</th>
                        <th className="py-3 px-4">Status</th>
                        <th className="py-3 px-4 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredStudents.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-slate-400">
                            No students found in {activeCourse.code}.
                          </td>
                        </tr>
                      ) : (
                        filteredStudents.map((st) => (
                          <tr key={st.id} className="hover:bg-slate-50/80 transition">
                            <td className="py-3.5 px-4">
                              <div className="font-bold text-slate-900">{st.name}</div>
                              <div className="text-[11px] text-slate-400">{st.email}</div>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-bold text-slate-900 text-sm">
                                {st.weeklyPercent !== null ? `${st.weeklyPercent}%` : "Pending"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="font-medium text-slate-700">
                                {st.monthlyPercent !== null ? `${st.monthlyPercent}%` : "N/A"}
                              </span>
                            </td>
                            <td className="py-3.5 px-4">
                              <span className="inline-flex items-center text-amber-600 font-semibold bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                <Flame className="w-3.5 h-3.5 mr-1 fill-amber-500" />
                                {st.streak}d
                              </span>
                            </td>
                            <td className="py-3.5 px-4 text-slate-600 font-mono">
                              {st.lastActive}
                            </td>
                            <td className="py-3.5 px-4">
                              {st.isAtRisk ? (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md font-bold text-[10px] bg-rose-50 text-rose-700 border border-rose-200">
                                  <AlertTriangle className="w-3 h-3 mr-1 text-rose-600" />
                                  {st.riskReason || "At-Risk"}
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 rounded-md font-semibold text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <CheckCircle2 className="w-3 h-3 mr-1 text-emerald-600" />
                                  On Track
                                </span>
                              )}
                            </td>
                            <td className="py-3.5 px-4 text-right">
                              <Link
                                to={`/admin/students/${st.id}`}
                                className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition"
                              >
                                Inspect
                                <ChevronRight className="w-3.5 h-3.5 ml-1" />
                              </Link>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
