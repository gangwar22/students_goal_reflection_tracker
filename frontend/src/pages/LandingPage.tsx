import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Sparkles,
  CheckCircle2,
  Calendar,
  BarChart3,
  BrainCircuit,
  ArrowRight,
  Flame,
  ShieldCheck,
  GraduationCap,
} from "lucide-react";
import { apiFetch, parseApiJson, setAuthToken } from "@/lib/api";

export default function LandingPage() {
  const navigate = useNavigate();
  const [loadingUser, setLoadingUser] = useState<string | null>(null);
  const [demoError, setDemoError] = useState<string | null>(null);

  const demoLogin = async (email: string, pass: string, role: string) => {
    setLoadingUser(email);
    setDemoError(null);
    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password: pass,
          school: role === "student" ? "SOP" : undefined,
        }),
      });
      const data = await parseApiJson(res);
      if (res.ok) {
        if (data.token) setAuthToken(data.token);
        navigate(role === "admin" || role === "mentor" ? "/admin" : "/app");
      } else {
        setDemoError(data.error || "Demo login failed, please sign in manually.");
      }
    } catch {
      setDemoError("Could not reach backend API. Make sure backend server is running.");
    } finally {
      setLoadingUser(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col justify-between relative overflow-hidden">
      {/* Subtle Background Depth */}
      <div className="pointer-events-none fixed inset-0 bg-grid-pattern opacity-40" />
      <div className="pointer-events-none fixed -top-40 left-1/2 -translate-x-1/2 w-[780px] h-[420px] rounded-full bg-gradient-to-tr from-blue-200/35 via-indigo-200/25 to-emerald-100/30 blur-3xl" />

      {/* Top Navigation */}
      <header className="relative z-40 border-b border-slate-200/70 bg-white/80 backdrop-blur-lg sticky top-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-2.5 group">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-600 flex items-center justify-center font-bold text-white shadow-sm group-hover:scale-105 transition">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <div>
              <span className="font-bold text-lg text-slate-900 tracking-tight">ReflectAI</span>
            </div>
          </Link>

          <div className="flex items-center space-x-2.5 sm:space-x-3">
            <Link
              to="/login"
              className="text-sm font-semibold text-slate-600 hover:text-slate-900 px-3.5 py-2 rounded-xl hover:bg-slate-100/80 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm font-semibold bg-slate-900 hover:bg-slate-800 text-white px-4 py-2 rounded-xl transition shadow-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 flex-1 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-20 w-full space-y-16">
        {/* Hero Split */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 text-center lg:text-left space-y-6">
            <div className="inline-flex items-center space-x-2 bg-white border border-slate-200/90 text-slate-700 px-3.5 py-1.5 rounded-full text-xs font-semibold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              <span>SOP &bull; SOF &bull; SOB Learning Ecosystem</span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-[3.35rem] font-extrabold tracking-tight text-slate-950 leading-[1.1]">
              Plan your week.{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-blue-600 to-indigo-600">
                Reflect daily.
              </span>{" "}
              Grow consistently.
            </h1>

            <p className="text-base sm:text-lg text-slate-600 max-w-xl mx-auto lg:mx-0 leading-relaxed">
              A focused workspace for students and mentors to set weekly goals, capture daily progress, and unlock deep AI coaching across Programming, Finance, and Business tracks.
            </p>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-1">
              <Link
                to="/login"
                className="inline-flex items-center px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm shadow-blue-600/20 transition"
              >
                Continue to Portal
                <ArrowRight className="w-4 h-4 ml-2" />
              </Link>
              <Link
                to="/register"
                className="inline-flex items-center px-6 py-3.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-300/90 text-sm font-semibold rounded-xl shadow-sm transition"
              >
                Create Student Account
              </Link>
            </div>

            <div className="flex flex-wrap items-center justify-center lg:justify-start gap-5 pt-2 text-xs font-medium text-slate-500">
              <span className="inline-flex items-center">
                <ShieldCheck className="w-4 h-4 text-emerald-600 mr-1.5" />
                Direct Google Sign-In
              </span>
              <span className="inline-flex items-center">
                <Sparkles className="w-4 h-4 text-blue-600 mr-1.5" />
                Deep AI Reflection Coach
              </span>
              <span className="inline-flex items-center">
                <GraduationCap className="w-4 h-4 text-indigo-600 mr-1.5" />
                Role &amp; School Access
              </span>
            </div>
          </div>

          {/* Crisp Product Preview Card */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-3xl border border-slate-200/90 shadow-card p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                  <span className="text-xs font-bold text-slate-800">Weekly Habit Snapshot</span>
                </div>
                <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                  SOP &bull; Active
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200/70">
                  <div className="text-[11px] font-medium text-slate-500">Weekly Score</div>
                  <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">88%</div>
                </div>
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200/70">
                  <div className="text-[11px] font-medium text-amber-800 flex items-center">
                    <Flame className="w-3.5 h-3.5 mr-1 text-amber-500" />
                    Active Streak
                  </div>
                  <div className="text-2xl font-extrabold text-slate-900 tabular-nums mt-0.5">12 days</div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="p-3 rounded-xl border border-emerald-200/80 bg-emerald-50/40 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Build REST API Auth &amp; Tests</span>
                  <span className="font-bold text-emerald-700">Done ✓</span>
                </div>
                <div className="p-3 rounded-xl border border-slate-200 bg-slate-50/60 flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-800">Evening Reflection &amp; Notes</span>
                  <span className="font-semibold text-blue-600">2 min check-in</span>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-gradient-to-br from-indigo-50/80 to-blue-50/70 border border-indigo-200/70 text-xs space-y-1">
                <div className="font-bold text-indigo-950 flex items-center">
                  <Sparkles className="w-3.5 h-3.5 mr-1.5 text-indigo-600" />
                  AI Coach Insight
                </div>
                <p className="text-[11px] text-slate-600 leading-relaxed">
                  Great quantitative benchmark today! Next step: add one automated edge-case test before closing the sprint.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* 3 Clear Workflow Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-card hover:-translate-y-0.5 transition">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mb-4">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">1. Set Weekly Goals</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Plan 3 to 10 focused goals every Monday so you always know what matters most for your track.
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-card hover:-translate-y-0.5 transition">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-4">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">2. Log Daily Reflections</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Spend 2 minutes each evening capturing what you finished, blockers you hit, and key takeaways.
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-card hover:-translate-y-0.5 transition">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">3. Unlock Growth &amp; Tracks</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Get honest AI feedback, collaborate with your school mentor, and progress cleanly across courses.
            </p>
          </div>
        </div>

        {/* Compact Quick Demo Bar */}
        <div className="bg-white border border-slate-200/80 rounded-2xl px-5 py-4 shadow-sm space-y-3">
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3">
            <span className="text-xs font-semibold text-slate-600">
              Preview instantly with 1-click demo accounts:
            </span>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                onClick={() => demoLogin("alex@student.com", "student123", "student")}
                disabled={loadingUser !== null}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition disabled:opacity-50"
              >
                {loadingUser === "alex@student.com" ? "Signing in..." : "Student Demo (SOP)"}
              </button>
              <button
                onClick={() => demoLogin("mentor@tracker.com", "mentor123", "mentor")}
                disabled={loadingUser !== null}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition disabled:opacity-50"
              >
                {loadingUser === "mentor@tracker.com" ? "Signing in..." : "Mentor Demo"}
              </button>
              <button
                onClick={() => demoLogin("admin@tracker.com", "admin123", "admin")}
                disabled={loadingUser !== null}
                className="px-3.5 py-1.5 text-xs font-semibold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition disabled:opacity-50"
              >
                {loadingUser === "admin@tracker.com" ? "Signing in..." : "Admin Demo"}
              </button>
            </div>
          </div>

          {demoError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs">
              {demoError}
            </div>
          )}
        </div>
      </main>

      <footer className="relative z-10 border-t border-slate-200/80 bg-white/80 py-5 text-center text-xs text-slate-500">
        ReflectAI &bull; Goal &amp; Reflection Platform
      </footer>
    </div>
  );
}
