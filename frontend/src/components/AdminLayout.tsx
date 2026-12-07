import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Shield,
  LayoutDashboard,
  Users,
  AlertTriangle,
  Trophy,
  Layers,
  FileSpreadsheet,
  MessageSquareWarning,
  Sliders,
  UserCog,
  LogOut,
  Download,
  Menu,
  X,
  Target,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { apiFetch, clearAuthToken } from "@/lib/api";

export default function AdminLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    apiFetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (data.user?.role !== "admin" && data.user?.role !== "mentor") {
          navigate("/app", { replace: true });
        } else {
          setUser(data.user);
        }
      })
      .catch(() => navigate("/login", { replace: true }));
  }, [navigate]);

  const handleLogout = async () => {
    await apiFetch("/api/auth/me", { method: "POST" }).catch(() => {});
    clearAuthToken();
    navigate("/login");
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

  const isMentor = user?.role === "mentor";
  const canAccessSobMonthly = !isMentor || (Array.isArray(user?.allowedSchools) && user.allowedSchools.includes("SOB"));

  const navItems = [
    { label: "Overview", href: "/admin", icon: LayoutDashboard },
    { label: "Students", href: "/admin/students", icon: Users },
    { label: "At-Risk Tracking", href: "/admin/at-risk", icon: AlertTriangle },
    { label: "Leaderboard", href: "/admin/leaderboard", icon: Trophy },
    { label: "Batches", href: "/admin/batches", icon: Layers },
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
      <aside className="hidden md:flex flex-col w-64 bg-slate-950 border-r border-slate-800/80 text-slate-300 select-none">
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <Link to="/admin" className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-indigo-600 to-violet-600 flex items-center justify-center font-bold text-white shadow-sm">
              <Shield className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base text-white tracking-tight">ReflectAI</span>
              <span className="text-[10px] block text-indigo-400 font-bold uppercase tracking-wider">
                {isMentor
                  ? `Mentor${user?.allowedSchools?.length ? ` • ${user.allowedSchools.join("/")}` : ""}`
                  : "Admin Console"}
              </span>
            </div>
          </Link>
          <NotificationBell isDarkSidebar align="left" />
        </div>

        <div className="p-3">
          <button
            onClick={handleExportCsv}
            className="w-full flex items-center justify-center py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-xl text-xs font-semibold text-slate-200 transition shadow-sm"
          >
            <Download className="w-3.5 h-3.5 mr-2 text-indigo-400" />
            Export Cohort CSV
          </button>
        </div>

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
          <span className="font-bold text-base">Admin Console</span>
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

      <main className="flex-1 flex flex-col min-w-0 overflow-y-auto">
        {isMentor && (!user?.allowedSchools || user.allowedSchools.length === 0) && (
          <div className="mx-4 mt-4 sm:mx-6 lg:mx-8 bg-amber-50 border border-amber-200 text-amber-900 px-4 py-3 rounded-xl text-xs font-medium">
            No school assigned yet. Please ask Admin to grant you <strong>SOP</strong>, <strong>SOF</strong>, or <strong>SOB</strong> access to view your students and batches.
          </div>
        )}
        <Outlet />
      </main>
    </div>
  );
}
