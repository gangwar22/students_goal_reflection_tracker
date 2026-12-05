import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  Sparkles,
  CheckCircle2,
  Calendar,
  BarChart3,
  BrainCircuit,
  ArrowRight,
} from "lucide-react";
import { apiFetch, setAuthToken } from "@/lib/api";

export default function LandingPage() {
  const navigate = useNavigate();
  const [loadingUser, setLoadingUser] = useState<string | null>(null);

  const demoLogin = async (email: string, pass: string, role: string) => {
    setLoadingUser(email);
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
      const data = await res.json();
      if (res.ok) {
        if (data.token) setAuthToken(data.token);
        navigate(role === "admin" || role === "mentor" ? "/admin" : "/app");
      } else {
        alert(data.error || "Demo login failed, please try signing in manually.");
      }
    } catch {
      alert("Network error connecting to backend API.");
    } finally {
      setLoadingUser(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col justify-between selection:bg-blue-100 selection:text-blue-900">
      {/* Top Header */}
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <Link to="/" className="flex items-center space-x-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-600 flex items-center justify-center font-bold text-white shadow-sm">
              <BrainCircuit className="w-5 h-5" />
            </div>
            <span className="font-bold text-lg text-slate-900 tracking-tight">ReflectAI</span>
          </Link>

          <div className="flex items-center space-x-3">
            <Link
              to="/login"
              className="text-sm font-semibold text-slate-600 hover:text-slate-900 px-3 py-1.5 transition"
            >
              Sign In
            </Link>
            <Link
              to="/register"
              className="text-sm font-semibold bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-xl transition shadow-sm"
            >
              Get Started
            </Link>
          </div>
        </div>
      </header>

      {/* Clean Hero Section */}
      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-20 flex flex-col items-center text-center w-full">
        <div className="inline-flex items-center space-x-2 bg-blue-50 border border-blue-200/70 text-blue-700 px-3.5 py-1.5 rounded-full text-xs font-semibold mb-6">
          <Sparkles className="w-3.5 h-3.5 text-blue-600" />
          <span>Student Reflection &amp; Goal Tracker</span>
        </div>

        <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tight text-slate-900 max-w-3xl leading-[1.15]">
          Set Weekly Goals. Reflect Daily.{" "}
          <span className="text-blue-600">Grow Consistently.</span>
        </h1>

        <p className="mt-5 text-base sm:text-lg text-slate-600 max-w-2xl leading-relaxed">
          A simple workspace to plan your week, log daily study progress, and get clear AI coaching feedback on your learning journey.
        </p>

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          <Link
            to="/login"
            className="inline-flex items-center px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition"
          >
            Continue to Portal
            <ArrowRight className="w-4 h-4 ml-2" />
          </Link>
          <Link
            to="/register"
            className="inline-flex items-center px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 border border-slate-300 text-sm font-semibold rounded-xl transition"
          >
            Create Student Account
          </Link>
        </div>

        {/* 3 Clear Steps */}
        <div className="mt-14 grid grid-cols-1 md:grid-cols-3 gap-5 text-left w-full">
          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-blue-600 mb-4">
              <Calendar className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">1. Plan Your Week</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Pick 3 to 10 clear learning goals every Monday so you always know what matters most.
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center text-emerald-600 mb-4">
              <CheckCircle2 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">2. Reflect Every Day</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Spend 2 minutes each evening logging what you did, blockers you faced, and what you learned.
            </p>
          </div>

          <div className="bg-white border border-slate-200/80 p-6 rounded-2xl shadow-sm">
            <div className="w-10 h-10 rounded-xl bg-indigo-50 border border-indigo-100 flex items-center justify-center text-indigo-600 mb-4">
              <BarChart3 className="w-5 h-5" />
            </div>
            <h3 className="text-base font-bold text-slate-900 mb-1.5">3. Get AI Coaching</h3>
            <p className="text-sm text-slate-500 leading-relaxed">
              Receive actionable weekly insights, track your streak, and unlock new tracks like AI &amp; ML.
            </p>
          </div>
        </div>

        {/* Compact Demo Try-Out Strip */}
        <div className="mt-10 px-5 py-4 bg-white border border-slate-200/80 rounded-2xl w-full flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-500">
            Want to preview first? Quick demo login:
          </span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <button
              onClick={() => demoLogin("alex@student.com", "student123", "student")}
              disabled={loadingUser !== null}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 transition disabled:opacity-50"
            >
              Student Demo
            </button>
            <button
              onClick={() => demoLogin("mentor@tracker.com", "mentor123", "mentor")}
              disabled={loadingUser !== null}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 transition disabled:opacity-50"
            >
              Mentor Demo
            </button>
            <button
              onClick={() => demoLogin("admin@tracker.com", "admin123", "admin")}
              disabled={loadingUser !== null}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 transition disabled:opacity-50"
            >
              Admin Demo
            </button>
          </div>
        </div>
      </main>

      <footer className="border-t border-slate-200 bg-white py-5 text-center text-xs text-slate-500">
        ReflectAI &bull; Student Goal &amp; Reflection Tracker
      </footer>
    </div>
  );
}
