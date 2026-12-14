import { useEffect, useState } from "react";
import { Link, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  BrainCircuit,
  Home,
  Target,
  CheckSquare,
  Calendar,
  BookOpen,
  History,
  Trophy,
  User,
  LogOut,
  Menu,
  X,
  Clock,
  Sparkles,
} from "lucide-react";
import NotificationBell from "@/components/NotificationBell";
import { apiFetch, clearAuthToken } from "@/lib/api";

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: string;
  batchName?: string;
  selectedSchool?: string | null;
  allowedSchools?: string[];
  requestedRole?: string | null;
  requestedSchool?: string | null;
  timezone: string;
}

export default function StudentLayout() {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [currentWeekInfo, setCurrentWeekInfo] = useState<{
    weekStart: string;
    weekEnd: string;
    isLocked: boolean;
    hoursUntilLock: number;
  } | null>(null);

  useEffect(() => {
    apiFetch("/api/auth/me")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((data) => {
        if (data.user) {
          if (data.user.role === "admin" || data.user.role === "mentor") {
            navigate("/admin", { replace: true });
          } else {
            setUser(data.user);
          }
        } else {
          navigate("/login", { replace: true });
        }
      })
      .catch(() => navigate("/login", { replace: true }));

    apiFetch("/api/weeks/current")
      .then((res) => res.json())
      .then((data) => {
        if (data.week) {
          setCurrentWeekInfo({
            weekStart: data.week.weekStart,
            weekEnd: data.week.weekEnd,
            isLocked: data.isLocked,
            hoursUntilLock: data.hoursUntilLock,
          });
        }
      })
      .catch(() => {});
  }, [navigate]);

  useEffect(() => {
    if (user?.requestedRole !== "mentor") return;
    const checkApproval = () => {
      apiFetch("/api/auth/me")
        .then((res) => (res.ok ? res.json() : null))
        .then((data) => {
          if (data?.user?.role === "mentor" || data?.user?.role === "admin") {
            navigate("/admin", { replace: true });
          }
        })
        .catch(() => {});
    };
    const interval = setInterval(checkApproval, 10000);
    window.addEventListener("focus", checkApproval);
    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", checkApproval);
    };
  }, [user?.requestedRole, navigate]);

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    await apiFetch("/api/auth/me", { method: "POST" }).catch(() => {});
    clearAuthToken();
    navigate("/login");
  };

  const navGroups = [
    {
      title: "Daily Workflow",
      items: [
        { label: "Dashboard", href: "/app", icon: Home },
        { label: "1. Weekly Goals", href: "/app/weekly-goals", icon: Target },
        { label: "2. Today & Reflect", href: "/app/today", icon: CheckSquare },
        { label: "3. AI Feedback", href: "/app/reports", icon: Sparkles },
      ],
    },
    {
      title: "Progress & Account",
      items: [
        { label: "Calendar", href: "/app/monthly", icon: Calendar },
        { label: "Learning Notes", href: "/app/learnings", icon: BookOpen },
        { label: "Past Weeks", href: "/app/history", icon: History },
        { label: "Leaderboard", href: "/app/leaderboard", icon: Trophy },
        { label: "Profile", href: "/app/profile", icon: User },
      ],
    },
  ];

  const renderNavLinks = (mobile = false) => (
    <div className={mobile ? "space-y-5" : "space-y-5"}>
      {navGroups.map((group) => (
        <div key={group.title}>
          <div className="px-3.5 mb-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-500">
            {group.title}
          </div>
          <div className="space-y-1">
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  to={item.href}
                  onClick={mobile ? () => setMobileMenuOpen(false) : undefined}
                  className={`flex items-center px-3.5 py-2.5 rounded-xl font-medium transition ${
                    mobile ? "text-sm py-2.5" : "text-[13px]"
                  } ${
                    isActive
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-300 hover:text-white hover:bg-slate-800/80"
                  }`}
                >
                  <Icon
                    className={`w-4 h-4 mr-3 shrink-0 ${
                      isActive ? "text-white" : "text-slate-400"
                    }`}
                  />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex flex-col w-64 md:sticky md:top-0 md:h-screen shrink-0 bg-slate-950 border-r border-slate-800/80 text-slate-300 select-none">
        <div className="h-16 flex items-center justify-between px-4 border-b border-slate-800/80">
          <Link to="/app" className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white shadow-sm">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-base text-white tracking-tight">ReflectAI</span>
              <span className="text-[10px] block text-blue-400 font-medium">
                {user?.selectedSchool ? `${user.selectedSchool} STUDENT` : "STUDENT PORTAL"}
              </span>
            </div>
          </Link>
          <NotificationBell isDarkSidebar align="left" />
        </div>

        {currentWeekInfo && (
          <div className="mx-3 mt-3 mb-1 px-3 py-2.5 rounded-xl bg-slate-800/70 border border-slate-700/80 text-xs flex items-center justify-between">
            <div>
              <div className="text-[10px] text-slate-400 font-medium">This Week</div>
              <div className="text-white font-semibold text-xs mt-0.5">
                {currentWeekInfo.weekStart.slice(5)} &rarr; {currentWeekInfo.weekEnd.slice(5)}
              </div>
            </div>
            {currentWeekInfo.isLocked ? (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/30">
                <Clock className="w-3 h-3 mr-1" />
                Locked
              </span>
            ) : (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">
                Open ({currentWeekInfo.hoursUntilLock}h)
              </span>
            )}
          </div>
        )}

        <nav className="flex-1 px-3 py-3 overflow-y-auto">{renderNavLinks(false)}</nav>

        <div className="p-4 border-t border-slate-800 flex items-center justify-between">
          <div className="flex items-center space-x-3 overflow-hidden">
            <div className="w-8 h-8 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center font-bold text-xs border border-blue-500/30 flex-shrink-0">
              {user?.name?.slice(0, 2).toUpperCase() || "ST"}
            </div>
            <div className="truncate text-xs">
              <div className="font-medium text-white truncate">{user?.name || "Loading..."}</div>
              <div className="text-slate-400 truncate text-[11px]">
                {user?.requestedRole === "mentor"
                  ? `Mentor Pending (${user.requestedSchool || ""})`
                  : user?.email}
              </div>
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

      {/* Mobile Header */}
      <header className="md:hidden bg-slate-900 border-b border-slate-800 text-white h-16 px-4 flex items-center justify-between sticky top-0 z-50">
        <Link to="/app" className="flex items-center space-x-2">
          <div className="w-8 h-8 rounded-lg bg-blue-600 flex items-center justify-center font-bold text-white">
            <BrainCircuit className="w-4 h-4" />
          </div>
          <span className="font-bold text-base text-white">ReflectAI</span>
        </Link>

        <div className="flex items-center space-x-2">
          <NotificationBell isDarkSidebar />
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          >
            {mobileMenuOpen ? <X className="w-6 h-6" /> : <Menu className="w-6 h-6" />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 z-40 bg-slate-900 pt-20 px-4 pb-6 overflow-y-auto flex flex-col justify-between">
          <nav>{renderNavLinks(true)}</nav>
          <div className="pt-6 mt-6 border-t border-slate-800">
            <div className="text-sm font-medium text-white mb-1">{user?.name}</div>
            <div className="text-xs text-slate-400 mb-4">{user?.email}</div>
            <button
              onClick={handleLogout}
              className="w-full flex items-center justify-center py-2.5 bg-slate-800 text-rose-400 rounded-xl text-sm font-medium"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Sign Out
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 flex flex-col min-w-0 overflow-x-hidden">
        <Outlet />
      </main>
    </div>
  );
}
