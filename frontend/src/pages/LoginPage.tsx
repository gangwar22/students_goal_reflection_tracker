import { useState, useEffect } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { BrainCircuit, Lock, Mail, ArrowRight, AlertCircle } from "lucide-react";
import { apiFetch, setAuthToken } from "@/lib/api";
import { SCHOOLS, SchoolCode } from "@/lib/schools";

export default function LoginPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const [selectedSchool, setSelectedSchool] = useState<SchoolCode | "">("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  const [showGoogleModal, setShowGoogleModal] = useState(false);
  const [googleInputEmail, setGoogleInputEmail] = useState("");

  useEffect(() => {
    const errParam = searchParams.get("error");
    const emailParam = searchParams.get("email");

    if (errParam === "not_registered") {
      setError(
        emailParam
          ? `No account found with Google email "${emailParam}". Per program policy, you must sign up first before logging in.`
          : "This Google account is not registered. Please sign up first."
      );
    } else if (errParam === "account_deactivated") {
      setError("Your account is deactivated. Please contact program administration.");
    } else if (errParam === "google_code_missing" || errParam === "google_token_failed") {
      setError("Google authentication was cancelled or failed. Please try again.");
    }
  }, [searchParams]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const lowerEmail = email.trim().toLowerCase();
    const isStaffPreset = lowerEmail === "admin@tracker.com" || lowerEmail === "mentor@tracker.com";
    if (!selectedSchool && !isStaffPreset) {
      setError("Please select your school (SOP, SOF, or SOB) above before signing in.");
      return;
    }

    setLoading(true);

    try {
      const res = await apiFetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email,
          password,
          school: selectedSchool || undefined,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Login failed");
      }

      if (data.token) setAuthToken(data.token);

      if (data.user.role === "admin" || data.user.role === "mentor") {
        navigate("/admin");
      } else {
        navigate("/app");
      }
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleLogin = async (overrideEmail?: string) => {
    setError(null);
    if (!selectedSchool) {
      setError("Please select your school (SOP, SOF, or SOB) before signing in with Google.");
      return;
    }

    setGoogleLoading(true);

    try {
      if (!overrideEmail) {
        const checkRes = await apiFetch(
          `/api/auth/google?mode=login&school=${encodeURIComponent(selectedSchool)}&format=json`
        );
        const checkData = await checkRes.json();
        if (checkData.configured && checkData.url) {
          window.location.href = checkData.url;
          return;
        }
        if (checkData.configured === false) {
          setShowGoogleModal(true);
          setGoogleLoading(false);
          return;
        }
      }

      const targetEmail = overrideEmail || googleInputEmail;
      const res = await apiFetch("/api/auth/google", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          directEmail: targetEmail,
          mode: "login",
          school: selectedSchool,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "Google login failed.");
      }

      if (data.token) setAuthToken(data.token);
      setShowGoogleModal(false);
      navigate(data.redirect || "/app");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col justify-center py-12 px-4 sm:px-6 lg:px-8 text-slate-800">
      <div className="sm:mx-auto sm:w-full sm:max-w-md text-center">
        <Link to="/" className="inline-flex items-center space-x-2.5">
          <div className="w-10 h-10 rounded-2xl bg-blue-600 flex items-center justify-center font-bold text-white shadow-md shadow-blue-500/20">
            <BrainCircuit className="w-5 h-5" />
          </div>
          <span className="font-bold text-xl text-slate-900 tracking-tight">ReflectAI</span>
        </Link>
        <h2 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">
          Sign in to your account
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Or{" "}
          <Link to="/register" className="text-blue-600 hover:text-blue-700 font-semibold">
            create a new student account
          </Link>
        </p>
      </div>

      <div className="mt-7 sm:mx-auto sm:w-full sm:max-w-md">
        <div className="bg-white py-8 px-6 sm:px-10 shadow-sm border border-slate-200 rounded-3xl">
          {error && (
            <div className="mb-5 bg-rose-50 border border-rose-200 text-rose-800 px-4 py-3 rounded-xl text-sm flex items-start space-x-2">
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0 text-rose-600" />
              <div className="flex-1 text-xs sm:text-sm">
                <span>{error}</span>
                {error.includes("sign up first") && (
                  <div className="mt-2">
                    <Link
                      to="/register"
                      className="inline-flex items-center text-xs font-bold text-blue-700 hover:underline"
                    >
                      Go to Sign Up Page &rarr;
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* School Selector (SOP / SOF / SOB) */}
          <div className="mb-5">
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-2">
              Select Your School *
            </label>
            <div className="grid grid-cols-3 gap-2">
              {SCHOOLS.map((sch) => {
                const active = selectedSchool === sch.code;
                return (
                  <button
                    key={sch.code}
                    type="button"
                    onClick={() => {
                      setSelectedSchool(sch.code);
                      if (error?.includes("select your school")) setError(null);
                    }}
                    className={`p-2.5 rounded-xl border text-left transition ${
                      active
                        ? "border-blue-600 bg-blue-50 ring-2 ring-blue-500/20"
                        : "border-slate-200 bg-slate-50/70 hover:bg-slate-100"
                    }`}
                  >
                    <div
                      className={`text-sm font-bold ${
                        active ? "text-blue-700" : "text-slate-800"
                      }`}
                    >
                      {sch.code}
                    </div>
                    <div className="text-[10px] text-slate-500 leading-tight mt-0.5 truncate">
                      {sch.shortDesc}
                    </div>
                  </button>
                );
              })}
            </div>
            <span className="text-[11px] text-slate-400 mt-1.5 block">
              Students must choose SOP, SOF, or SOB to unlock their school courses.
            </span>
          </div>

          {/* Google Sign-in Button */}
          <div className="space-y-3 mb-6">
            <button
              type="button"
              onClick={() => handleGoogleLogin()}
              disabled={googleLoading}
              className="w-full flex items-center justify-center space-x-3 py-2.5 px-4 bg-white hover:bg-slate-50 border border-slate-300 hover:border-slate-400 rounded-xl text-sm font-semibold text-slate-700 shadow-sm transition"
            >
              <svg className="w-4 h-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z" />
                <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.24v3.15C3.26 21.43 7.34 24 12 24z" />
                <path fill="#FBBC05" d="M5.28 14.27a7.2 7.2 0 0 1 0-4.54V6.58H1.24a11.97 11.97 0 0 0 0 10.84l4.04-3.15z" />
                <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.57 1.24 6.58l4.04 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
              </svg>
              <span>{googleLoading ? "Connecting to Google..." : "Continue with Google"}</span>
            </button>

            <div className="relative flex py-1 items-center">
              <div className="flex-grow border-t border-slate-200"></div>
              <span className="flex-shrink mx-3 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                Or password login
              </span>
              <div className="flex-grow border-t border-slate-200"></div>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
                Email Address
              </label>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Mail className="w-4 h-4" />
                </div>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider">
                  Password
                </label>
                <Link to="/forgot-password" className="text-xs text-blue-600 hover:text-blue-700 font-medium">
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                  <Lock className="w-4 h-4" />
                </div>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="block w-full pl-10 pr-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-slate-900 placeholder-slate-400 text-sm focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full mt-2 flex justify-center items-center py-2.5 px-4 rounded-xl shadow-sm text-sm font-semibold text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 disabled:opacity-50 transition"
            >
              {loading ? "Authenticating..." : "Sign In"}
              <ArrowRight className="w-4 h-4 ml-2" />
            </button>
          </form>

          {/* Preset Demo Credentials */}
          <div className="mt-6 pt-5 border-t border-slate-100 text-xs text-slate-500">
            <span className="font-semibold text-slate-700 block mb-2">Preset Demo Credentials:</span>
            <div className="grid grid-cols-3 gap-2 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  setEmail("admin@tracker.com");
                  setPassword("admin123");
                }}
                className="text-left bg-slate-50 hover:bg-blue-50 hover:border-blue-200 p-2 rounded-lg border border-slate-200 transition"
              >
                <div className="font-bold text-slate-800">Admin</div>
                <div className="text-slate-400 truncate">admin@tracker.com</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setEmail("mentor@tracker.com");
                  setPassword("mentor123");
                }}
                className="text-left bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 p-2 rounded-lg border border-slate-200 transition"
              >
                <div className="font-bold text-slate-800">Mentor</div>
                <div className="text-slate-400 truncate">mentor@tracker.com</div>
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedSchool("SOP");
                  setEmail("alex@student.com");
                  setPassword("student123");
                }}
                className="text-left bg-slate-50 hover:bg-emerald-50 hover:border-emerald-200 p-2 rounded-lg border border-slate-200 transition"
              >
                <div className="font-bold text-slate-800">Alex (Student)</div>
                <div className="text-slate-400 truncate">alex@student.com</div>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Google Login Modal */}
      {showGoogleModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-6 shadow-2xl border border-slate-200 space-y-4">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <div className="flex items-center space-x-2">
                <svg className="w-5 h-5" viewBox="0 0 24 24">
                  <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.8-2.4 3.66v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.15z" />
                  <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.24v3.15C3.26 21.43 7.34 24 12 24z" />
                  <path fill="#FBBC05" d="M5.28 14.27a7.2 7.2 0 0 1 0-4.54V6.58H1.24a11.97 11.97 0 0 0 0 10.84l4.04-3.15z" />
                  <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.34 0 3.26 2.57 1.24 6.58l4.04 3.15c.95-2.83 3.6-4.98 6.72-4.98z" />
                </svg>
                <h3 className="text-base font-bold text-slate-900">Sign in with Google Account</h3>
              </div>
              <button onClick={() => setShowGoogleModal(false)} className="text-slate-400 hover:text-slate-600">
                ✕
              </button>
            </div>

            <div className="p-3 bg-blue-50 border border-blue-200 text-blue-900 text-xs rounded-xl leading-relaxed">
              <span className="font-bold">Direct Google Sign-In:</span> Enter your Google email to sign in. New users automatically get a student account.
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleGoogleLogin(googleInputEmail);
              }}
              className="space-y-3"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
                  Google Account Email
                </label>
                <input
                  type="email"
                  required
                  value={googleInputEmail}
                  onChange={(e) => setGoogleInputEmail(e.target.value)}
                  placeholder="your.email@gmail.com"
                  className="w-full px-3.5 py-2.5 border border-slate-300 rounded-xl text-sm text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowGoogleModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={googleLoading}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl transition"
                >
                  {googleLoading ? "Verifying..." : "Verify & Sign In"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
