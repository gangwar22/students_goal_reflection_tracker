import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { User, CheckCircle2, AlertCircle, KeyRound, Shield, Send, Clock, RefreshCw, MessageSquare } from "lucide-react";
import { apiFetch, parseApiJson } from "@/lib/api";
import { SCHOOLS, SchoolCode } from "@/lib/schools";

const TIMEZONES = [
  { value: "Asia/Kolkata", label: "Asia/Kolkata (IST - UTC+5:30)" },
  { value: "UTC", label: "UTC (Coordinated Universal Time)" },
  { value: "Asia/Singapore", label: "Asia/Singapore (SGT - UTC+8)" },
  { value: "Europe/London", label: "Europe/London (GMT/BST)" },
  { value: "America/New_York", label: "America/New_York (EST/EDT)" },
  { value: "America/Los_Angeles", label: "America/Los_Angeles (PST/PDT)" },
];

export default function ProfilePage() {
  const navigate = useNavigate();
  const [user, setUser] = useState<any>(null);
  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [discordUsername, setDiscordUsername] = useState("");
  const [discordUserId, setDiscordUserId] = useState("");

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [mentorSchool, setMentorSchool] = useState<SchoolCode>("SOP");
  const [mentorReqBusy, setMentorReqBusy] = useState(false);
  const [mentorReqMsg, setMentorReqMsg] = useState<string | null>(null);

  useEffect(() => {
    apiFetch("/api/auth/me")
      .then((res) => parseApiJson(res))
      .then((data) => {
        if (data.user) {
          setUser((prev: any) => ({ ...prev, ...data.user }));
          setName(data.user.name || "");
          setTimezone(data.user.timezone || "Asia/Kolkata");
          setRemindersEnabled(data.user.remindersEnabled ?? true);
          setDiscordUsername(data.user.discordUsername || "");
          setDiscordUserId(data.user.discordUserId || "");
          const initSchool = (data.user.requestedSchool || data.user.selectedSchool || "SOP") as SchoolCode;
          setMentorSchool(initSchool);
        }
      })
      .catch(() => {});
  }, []);

  const handleRequestMentorAccess = async () => {
    setMentorReqBusy(true);
    setMentorReqMsg(null);
    setErrorMsg(null);
    try {
      const res = await apiFetch("/api/mentor/request-access", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ school: mentorSchool }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Request failed");
      setUser((prev: any) =>
        prev
          ? {
              ...prev,
              requestedRole: data.requestedRole,
              requestedSchool: data.requestedSchool,
            }
          : prev
      );
      setMentorReqMsg(data.message);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setMentorReqBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg(null);
    setErrorMsg(null);

    try {
      const payload: any = {
        name,
        timezone,
        remindersEnabled,
        discordUsername: discordUsername.trim(),
        discordUserId: discordUserId.trim(),
      };
      if (newPassword.trim()) {
        payload.currentPassword = currentPassword;
        payload.newPassword = newPassword.trim();
      }

      const res = await apiFetch("/api/auth/me", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await parseApiJson(res);
      if (!res.ok) throw new Error(data.error || "Failed to update profile");

      setUser((prev: any) => ({ ...prev, ...data.user }));
      setDiscordUsername(data.user?.discordUsername || "");
      setDiscordUserId(data.user?.discordUserId || "");
      setCurrentPassword("");
      setNewPassword("");
      setSavedMsg("Profile and preferences saved to database!");
      setTimeout(() => setSavedMsg(null), 3000);
    } catch (err: any) {
      setErrorMsg(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm">
        <div className="flex items-center space-x-2 text-xs font-semibold text-blue-600 uppercase tracking-wider mb-1">
          <User className="w-3.5 h-3.5" />
          <span>Account &amp; Preferences</span>
        </div>
        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Student Profile</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Manage your profile, timezone, password, and daily reflection reminder preferences.
        </p>
      </div>

      {savedMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {savedMsg}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center">
          <AlertCircle className="w-4 h-4 mr-2 text-rose-600" />
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">Personal Information</h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">Full Name</label>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">Email Address</label>
              <input
                type="email"
                disabled
                value={user?.email || ""}
                className="w-full px-3 py-2 border rounded-xl bg-slate-50 text-slate-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">Assigned Cohort Batch</label>
              <input
                type="text"
                disabled
                value={user?.batchName || "General"}
                className="w-full px-3 py-2 border rounded-xl bg-slate-50 text-slate-500"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1 flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-indigo-600" />
                <span>Discord Username</span>
              </label>
              <input
                type="text"
                maxLength={64}
                value={discordUsername}
                onChange={(e) => setDiscordUsername(e.target.value)}
                placeholder="e.g. rahul_g"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                Your Discord handle so mentors and alerts identify you easily.
              </span>
            </div>

            <div className="sm:col-span-2">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1 mb-1">
                <label className="block font-semibold text-slate-700 uppercase">
                  Discord User ID (for @Tag Mentions in Reminders)
                </label>
                {/^\d{17,20}$/.test(discordUserId.trim()) && (
                  <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-semibold">
                    Tag Ready: &lt;@{discordUserId.trim()}&gt;
                  </span>
                )}
              </div>
              <input
                type="text"
                inputMode="numeric"
                value={discordUserId}
                onChange={(e) => setDiscordUserId(e.target.value)}
                placeholder="e.g. 123456789012345678 (17-20 digit numeric ID)"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-900 font-mono"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                In Discord: User Settings &rarr; Advanced &rarr; Enable <strong>Developer Mode</strong> &rarr; Right-click your profile &rarr; <strong>Copy User ID</strong>. We tag &lt;@YourID&gt; whenever you miss goals or reflections.
              </span>
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900">Schedule &amp; Reminder Preferences</h3>

          <div className="space-y-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Timezone (Default: India IST)
              </label>
              <select
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="w-full sm:w-80 px-3 py-2 border border-slate-300 rounded-xl bg-white text-slate-800 font-medium"
              >
                {TIMEZONES.map((tz) => (
                  <option key={tz.value} value={tz.value}>
                    {tz.label}
                  </option>
                ))}
              </select>
              <span className="text-[11px] text-slate-400 block mt-1">
                All week boundaries (Monday to Sunday) and lock deadlines are anchored to this timezone.
              </span>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
              <div>
                <span className="font-semibold text-slate-800 block">
                  Goal &amp; Reflection Reminders (10:00 AM &amp; 9:30 PM IST)
                </span>
                <span className="text-slate-500 text-[11px]">
                  Receive alerts if Monday weekly goals or daily goals aren&apos;t set by 10:00 AM, or daily reflection isn&apos;t submitted by 9:30 PM IST.
                </span>
              </div>
              <input
                type="checkbox"
                checked={remindersEnabled}
                onChange={(e) => setRemindersEnabled(e.target.checked)}
                className="w-4 h-4 text-blue-600 rounded border-slate-300"
              />
            </div>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-base font-bold text-slate-900 flex items-center">
            <KeyRound className="w-4 h-4 mr-2 text-slate-500" />
            Change Password (Optional)
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">Current Password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Required only if changing password"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
              />
            </div>
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">New Password</label>
              <input
                type="password"
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Min 6 characters"
                className="w-full px-3 py-2 border border-slate-300 rounded-xl text-slate-900"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 text-right">
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-blue-500/20 disabled:opacity-50"
            >
              {saving ? "Saving..." : "Save Profile & Preferences"}
            </button>
          </div>
        </div>
      </form>

      {/* Request Mentor Access Card */}
      <div className="bg-white rounded-2xl border border-indigo-200/80 p-6 shadow-sm space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900 flex items-center">
              <Shield className="w-4 h-4 mr-2 text-indigo-600" />
              Mentor Access Request
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              If you are a Mentor, select your school (SOP, SOF, or SOB) and request Mentor access
              from Admin. You will get full Mentor access once Admin approves.
            </p>
          </div>
          {user?.requestedRole === "mentor" && user?.requestedSchool && (
            <div className="flex items-center gap-2 shrink-0">
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                <Clock className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                Pending for {user.requestedSchool}
              </span>
              <button
                type="button"
                onClick={async () => {
                  const res = await apiFetch("/api/auth/me");
                  if (res.ok) {
                    const data = await res.json();
                    if (data.user?.role === "mentor" || data.user?.role === "admin") {
                      navigate("/admin");
                    } else if (data.user) {
                      setUser(data.user);
                    }
                  }
                }}
                className="inline-flex items-center px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold transition"
              >
                <RefreshCw className="w-3 h-3 mr-1" />
                Check Status
              </button>
            </div>
          )}
        </div>

        {mentorReqMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
            <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 shrink-0" />
            <span>{mentorReqMsg}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {SCHOOLS.map((sch) => {
            const active = mentorSchool === sch.code;
            return (
              <button
                key={sch.code}
                type="button"
                onClick={() => setMentorSchool(sch.code)}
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

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleRequestMentorAccess}
            disabled={mentorReqBusy}
            className="inline-flex items-center px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl text-xs font-semibold shadow-sm transition disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5 mr-1.5" />
            {mentorReqBusy
              ? "Sending Request..."
              : user?.requestedRole === "mentor" && user?.requestedSchool === mentorSchool
              ? `Resend Mentor Request (${mentorSchool})`
              : `Request Mentor Access (${mentorSchool})`}
          </button>
        </div>
      </div>
    </div>
  );
}
