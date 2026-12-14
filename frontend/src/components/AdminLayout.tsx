import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Shield,
  LayoutDashboard,
  Users,
  AlertTriangle,
  Trophy,
  FileSpreadsheet,
  MessageSquareWarning,
  Sliders,
  UserCog,
  LogOut,
  Download,
  Menu,
  X,
  Target,
  GraduationCap,
  Lock,
  Send,
  RefreshCw,
  CheckCircle2,
  Clock,
  Mail,
  ArrowRight,
  AlertCircle,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { apiFetch, clearAuthToken, setAuthToken } from "@/lib/api";
import { SCHOOLS, SchoolCode } from "@/lib/schools";

export default function AdminLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [studentSessionEmail, setStudentSessionEmail] = useState<string | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Direct /admin login form state
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginBusy, setLoginBusy] = useState(false);

  // Mentor school access request state
  const [requestSchool, setRequestSchool] = useState<SchoolCode>("SOP");
  const [requestBusy, setRequestBusy] = useState(false);
  const [requestMsg, setRequestMsg] = useState<string | null>(null);
  const [requestErr, setRequestErr] = useState<string | null>(null);

  const loadMe = async () => {
    try {
      const res = await apiFetch("/api/auth/me");
      if (!res.ok) {
        setUser(null);
        setStudentSessionEmail(null);
        return;
      }
      const data = await res.json();
      if (data.user?.role === "admin" || data.user?.role === "mentor") {
        setUser(data.user);
        setStudentSessionEmail(null);
        if (data.user?.requestedSchool) {
          setRequestSchool(data.user.requestedSchool as SchoolCode);
        }
      } else if (data.user) {
        setUser(null);
        setStudentSessionEmail(data.user.email || null);
      } else {
        setUser(null);
        setStudentSessionEmail(null);
      }
    } catch {
      setUser(null);
      setStudentSessionEmail(null);
    } finally {
      setLoadingUser(false);
    }
  };

  useEffect(() => {
    loadMe();
  }, []);

  useEffect(() => {
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileOpen]);

  const handleAdminLogin = async (emailVal: string, passwordVal: string) => {
    setLoginError(null);
    setLoginBusy(true);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: emailVal, password: passwordVal }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Sign in failed");
      }
      if (data.user?.role !== "admin" && data.user?.role !== "mentor") {
        throw new Error(
          "This account is a Student. Students sign in at /login and can request Mentor access from their Profile."
        );
      }
      if (data.token) setAuthToken(data.token);
      setLoginEmail("");
      setLoginPassword("");
      await loadMe();
    } catch (err: any) {
      setLoginError(err.message || "Sign in failed");
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    await apiFetch("/api/auth/me", { method: "POST" }).catch(() => {});
    clearAuthToken();
    setUser(null);
    setStudentSessionEmail(null);
    navigate("/admin", { replace: true });
  };

  const handleExportCsv = async () => {
    try {
      const res = await apiFetch("/api/admin/export?type=csv");
      if (!res.ok) return;
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `student_cohort_export_${new Date().toISOString().substring(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch {}
  };

  const handleRequestAccess = async () => {
    setRequestBusy(true);
    setRequestMsg(null);
    setRequestErr(null);
    try {
      const res = await apiFetch("/api/mentor/request-school", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ school: requestSchool }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Failed to send request");
      setRequestMsg(data.message);
      await loadMe();
    } catch (err: any) {
      setRequestErr(err.message);
    } finally {
      setRequestBusy(false);
    }
  };

  if (loadingUser) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-8 text-xs text-slate-500">
        Loading Admin Console...
      </div>
    );
  }

  // Direct Admin Sign-In screen right on /admin when not signed in as Admin/Mentor
  if (!user) {
    return (
      <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 text-slate-800">
        <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
          <div className="inline-flex items-center space-x-2.5">
            <div className="w-11 h-11 rounded-2xl bg-indigo-600 flex items-center justify-center font-bold text-white shadow-md shadow-indigo-500/25">
              <Shield className="w-6 h-6" />
            </div>
            <div className="text-left">
              <span className="font-bold text-xl text-slate-900 tracking-tight block leading-none">
                ReflectAI
              </span>
              <span className="text-[11px] font-bold text-indigo-600 uppercase tracking-wider">
                Admin Dashboard
              </span>
            </div>
          </div>
          <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
            Admin Console Sign In
          </h1>
          <p className="mt-1 text-xs sm:text-sm text-slate-500">
            Sign in with your Admin credentials to open the Admin Dashboard directly.
          </p>
        </div>

        <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
          <div className="bg-white py-8 px-6 sm:px-10 shadow-sm border border-slate-200 rounded-3xl space-y-5">
            {studentSessionEmail && (
              <div className="bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl text-xs space-y-1.5">
                <div>
                  Currently signed in as Student (<strong>{studentSessionEmail}</strong>).
                </div>
                <div className="flex items-center justify-between">
                  <span>Request Mentor access from your Profile, or sign in as Admin below.</span>
                  <Link to="/app" className="font-bold text-indigo-700 hover:underline shrink-0 ml-2">
                    Go to Portal &rarr;
                  </Link>
                </div>
              </div>
            )}

            {loginError && (
              <div className="bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-xs flex items-start space-x-2">
                <AlertCircle className="w-4 h-4 mt-0.5 shrink-0 text-rose-600" />
                <span>{loginError}</span>
              </div>
            )}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleAdminLogin(loginEmail, loginPassword);
              }}
              className="space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Admin Email
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Mail className="w-4 h-4" />
                  </div>
                  <input
                    type="email"
                    required
                    value={loginEmail}
                    onChange={(e) => setLoginEmail(e.target.value)}
                    placeholder="Enter admin email"
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                    <Lock className="w-4 h-4" />
                  </div>
                  <input
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter admin password"
                    className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500 transition"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loginBusy}
                className="w-full flex justify-center items-center py-2.5 px-4 rounded-xl shadow-sm text-sm font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 transition"
              >
                {loginBusy ? "Opening Admin Dashboard..." : "Open Admin Dashboard"}
                <ArrowRight className="w-4 h-4 ml-2" />
              </button>
            </form>

            <div className="pt-4 border-t border-slate-100 text-center text-xs">
              <Link to="/" className="text-slate-500 hover:text-slate-800 font-medium">
                &larr; Go to User Login
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  const isMentor = user?.role === "mentor";
  const hasMentorSchoolAccess =
    !isMentor || (Array.isArray(user?.allowedSchools) && user.allowedSchools.length > 0);
  const mentorLocked = isMentor && !hasMentorSchoolAccess;

  const canAccessSobMonthly =
    isMentor && Array.isArray(user?.allowedSchools) && user.allowedSchools.includes("SOB");

  const navItems = mentorLocked
    ? []
    : [
        { label: "Overview", href: "/admin", icon: LayoutDashboard },
        ...(!isMentor
          ? [{ label: "Courses", href: "/admin/courses", icon: GraduationCap }]
          : []),
        { label: "Students", href: "/admin/students", icon: Users },
        { label: "At-Risk Tracking", href: "/admin/at-risk", icon: AlertTriangle },
        { label: "Leaderboard", href: "/admin/leaderboard", icon: Trophy },
        ...(canAccessSobMonthly
          ? [{ label: "SOB Monthly Goals", href: "/admin/monthly-goals", icon: Target }]
          : []),
        { label: "Reports & Jobs", href: "/admin/reports", icon: FileSpreadsheet },
        { label: "Score Disputes", href: "/admin/disputes", icon: MessageSquareWarning },
        ...(!isMentor
          ? [
              { label: "System Settings", href: "/admin/settings", icon: Sliders },
              { label: "User Management", href: "/admin/users", icon: UserCog },
            ]
          : []),
      ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Admin Sidebar */}
      <aside className="hidden md:flex flex-col w-64 md:sticky md:top-0 md:h-screen shrink-0 bg-slate-950 border-r border-slate-800/80 text-slate-300 select-none">
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <Link to="/admin" className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center font-bold text-white shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base text-white tracking-tight">ReflectAI</span>
              <span className="text-[10px] block text-indigo-400 font-bold uppercase tracking-wider">
                {isMentor
                  ? `Mentor${user?.allowedSchools?.length ? ` • ${user.allowedSchools.join("/")}` : " • Locked"}`
                  : "Admin Console"}
              </span>
            </div>
          </Link>
          <NotificationBell isDarkSidebar align="left" />
        </div>

        {!mentorLocked && (
          <div className="p-3">
            <button
              onClick={handleExportCsv}
              className="w-full flex items-center justify-center py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition shadow-sm"
            >
              <Download className="w-3.5 h-3.5 mr-2 text-indigo-400" />
              Export Cohort CSV
            </button>
          </div>
        )}

        <nav className="flex-1 px-3 py-1 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = pathname === item.href;
            return (
              <Link
                key={item.href}
                to={item.href}
                className={`flex items-center px-3.5 py-2.5 rounded-xl text-xs font-semibold transition ${
                  isActive
                    ? "bg-indigo-600 text-white shadow-sm"
                    : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                }`}
              >
                <Icon className={`w-4 h-4 mr-3 ${isActive ? "text-white" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </Link>
            );
          })}

          {mentorLocked && (
            <div className="mt-4 mx-1 p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-200 leading-relaxed">
              <div className="flex items-center font-bold text-amber-300 mb-1">
                <Lock className="w-3.5 h-3.5 mr-1.5" />
                Access Locked
              </div>
              Request your school (SOP, SOF, or SOB) access to unlock student &amp; course data.
            </div>
          )}
        </nav>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between">
          <div className="truncate text-xs">
            <div className="font-bold text-white truncate">
              {user?.name || (isMentor ? "Mentor" : "Admin")}
            </div>
            <div className="text-[11px] text-indigo-400">
              {isMentor ? "Academic Mentor" : "Program Director"}
            </div>
          </div>
          <button
            onClick={handleLogout}
            title="Log out"
            className="p-1.5 text-slate-400 hover:text-white hover:bg-slate-800 rounded-lg transition"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile Admin Header */}
      <header className="md:hidden bg-slate-900 border-b border-slate-800 text-white h-16 px-4 flex items-center justify-between sticky top-0 z-50">
        <div className="flex items-center space-x-2">
          <Shield className="w-6 h-6 text-indigo-400" />
          <span className="font-bold text-base">
            {isMentor ? "Mentor Console" : "Admin Console"}
          </span>
        </div>
        <div className="flex items-center space-x-2">
          <NotificationBell isDarkSidebar />
          <button
            onClick={() => setMobileOpen(!mobileOpen)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            {mobileOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-slate-900 pt-16 px-4 pb-6 overflow-y-auto flex flex-col justify-between">
          <nav className="space-y-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center px-4 py-3 rounded-xl text-sm font-semibold ${
                    isActive ? "bg-indigo-600 text-white" : "text-slate-300 hover:bg-slate-800"
                  }`}
                >
                  <Icon className="w-4 h-4 mr-3" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="pt-6 border-t border-slate-800">
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center py-2.5 bg-slate-800 text-rose-400 rounded-xl text-sm font-semibold"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        {mentorLocked ? (
          <div className="flex-1 flex items-center justify-center p-4 sm:p-8">
            <div className="bg-white rounded-3xl border border-slate-200/80 shadow-xl max-w-lg w-full p-6 sm:p-8 space-y-6">
              <div className="text-center space-y-2">
                <div className="w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center mx-auto">
                  <Lock className="w-7 h-7" />
                </div>
                <h1 className="text-xl font-bold text-slate-900">
                  Admin School Access Required
                </h1>
                <p className="text-xs text-slate-500 leading-relaxed">
                  No student, course, or cohort data is shown until Admin approves access to your
                  school (<strong>SOP</strong>, <strong>SOF</strong>, or <strong>SOB</strong>).
                </p>
              </div>

              {user?.requestedSchool && (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2">
                    <Clock className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      Pending Admin approval for <strong>{user.requestedSchool}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={loadMe}
                    className="inline-flex items-center px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-800 font-semibold hover:bg-amber-100 transition shrink-0"
                  >
                    <RefreshCw className="w-3 h-3 mr-1" />
                    Refresh
                  </button>
                </div>
              )}

              {requestMsg && (
                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
                  <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
                  <span>{requestMsg}</span>
                </div>
              )}

              {requestErr && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
                  {requestErr}
                </div>
              )}

              <div className="space-y-3">
                <label className="block text-xs font-bold uppercase tracking-wider text-slate-700">
                  Select Your School to Request Access
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  {SCHOOLS.map((sch) => {
                    const active = requestSchool === sch.code;
                    return (
                      <button
                        key={sch.code}
                        type="button"
                        onClick={() => setRequestSchool(sch.code)}
                        className={`p-3 rounded-xl border text-left transition ${
                          active
                            ? "border-indigo-600 bg-indigo-50 ring-2 ring-indigo-500/20"
                            : "border-slate-200 bg-slate-50 hover:bg-slate-100"
                        }`}
                      >
                        <div
                          className={`text-sm font-extrabold ${
                            active ? "text-indigo-700" : "text-slate-900"
                          }`}
                        >
                          {sch.code}
                        </div>
                        <div className="text-[10px] text-slate-500 leading-tight mt-0.5">
                          {sch.shortDesc}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={handleRequestAccess}
                  disabled={requestBusy}
                  className="flex-1 inline-flex items-center justify-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5 mr-2" />
                  {requestBusy
                    ? "Sending Request..."
                    : user?.requestedSchool === requestSchool
                    ? `Resend Request for ${requestSchool}`
                    : `Request ${requestSchool} Access from Admin`}
                </button>
                <button
                  type="button"
                  onClick={loadMe}
                  className="inline-flex items-center justify-center px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-semibold transition"
                >
                  <RefreshCw className="w-3.5 h-3.5 mr-1.5" />
                  Check Status
                </button>
              </div>
            </div>
          </div>
        ) : (
          <Outlet />
        )}
      </main>
    </div>
  );
}
