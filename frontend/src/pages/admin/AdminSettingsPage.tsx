import { useEffect, useState } from "react";
import { Sliders, CheckCircle2, Save, Clock, Play, Webhook, Send, AlertCircle } from "lucide-react";
import { apiFetch, getApiBase, parseApiJson } from "@/lib/api";

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<any>({
    minWeeklyGoals: 3,
    maxWeeklyGoals: 10,
    lockTime: "Monday 23:59",
    dailyGoalReminderTime: "10:00",
    reminderTime: "21:30",
    scoreThresholdAchieved: 80,
    scoreThresholdPartial: 40,
    promptVersion: "v1.2",
    aiProvider: "auto",
    leaderboardEnabled: true,
    zapierEnabled: false,
    zapierWebhookUrl: "",
    zapierWebhookSecret: "",
    hasZapierSecret: false,
    envZapierConfigured: false,
  });
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [runningCron, setRunningCron] = useState<string | null>(null);
  const [testingZapier, setTestingZapier] = useState(false);

  const apiBase = getApiBase() || (typeof window !== "undefined" ? window.location.origin : "");

  useEffect(() => {
    apiFetch("/api/admin/settings")
      .then((res) => parseApiJson(res))
      .then((data) => {
        if (data.settings) setSettings((prev: any) => ({ ...prev, ...data.settings }));
      })
      .catch(() => {});
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSavedMsg(null);
    try {
      const res = await apiFetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      const data = await parseApiJson(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Failed to save settings");
        return;
      }
      if (data.settings) setSettings((prev: any) => ({ ...prev, ...data.settings }));
      setSavedMsg("System settings saved and active across all cohort workflows!");
      setTimeout(() => setSavedMsg(null), 4000);
    } catch (err: any) {
      setErrorMsg(err.message || "Failed to save settings");
    }
  };

  const handleTestZapier = async () => {
    setErrorMsg(null);
    setSavedMsg(null);
    setTestingZapier(true);
    try {
      const res = await apiFetch("/api/admin/zapier/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          zapierWebhookUrl: settings.zapierWebhookUrl,
          zapierWebhookSecret: settings.zapierWebhookSecret,
        }),
      });
      const data = await parseApiJson(res);
      if (!res.ok) {
        setErrorMsg(data.error || "Zapier test failed");
        return;
      }
      setSavedMsg(data.message || "Test reminder sent to Zapier!");
      setTimeout(() => setSavedMsg(null), 5000);
    } catch (err: any) {
      setErrorMsg(err.message || "Zapier test failed");
    } finally {
      setTestingZapier(false);
    }
  };

  const handleTriggerCron = async (job: string) => {
    setRunningCron(job);
    try {
      const res = await apiFetch("/api/cron/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job }),
      });
      const data = await res.json();
      if (res.ok) {
        setSavedMsg(`Scheduled job "${job}" executed: ${JSON.stringify(data.results)}`);
        setTimeout(() => setSavedMsg(null), 5000);
      } else {
        alert(data.error || "Failed to run cron job");
      }
    } finally {
      setRunningCron(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-4xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
            <Sliders className="w-3.5 h-3.5" />
            <span>Platform Configuration</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">System Settings</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Configure goal thresholds, lock timings, AI provider modes, and scheduled cron jobs.
          </p>
        </div>
      </div>

      {savedMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 flex-shrink-0" />
          <span className="break-all">{savedMsg}</span>
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center">
          <AlertCircle className="w-4 h-4 mr-2 text-rose-600 flex-shrink-0" />
          <span className="break-all">{errorMsg}</span>
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-6 text-xs">
        {/* Goal Limits & Deadlines */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            Goal Limits &amp; Lock Timing
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Minimum Weekly Goals
              </label>
              <input
                type="number"
                min={1}
                value={settings.minWeeklyGoals}
                onChange={(e) => setSettings({ ...settings, minWeeklyGoals: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Maximum Weekly Goals
              </label>
              <input
                type="number"
                max={20}
                value={settings.maxWeeklyGoals}
                onChange={(e) => setSettings({ ...settings, maxWeeklyGoals: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Goal Lock Deadline (IST)
              </label>
              <input
                type="text"
                value={settings.lockTime}
                onChange={(e) => setSettings({ ...settings, lockTime: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">Default: Monday 23:59</span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Weekly (Mon) &amp; Daily Goals Reminder Time (IST)
              </label>
              <input
                type="text"
                value={settings.dailyGoalReminderTime || "10:00"}
                onChange={(e) =>
                  setSettings({ ...settings, dailyGoalReminderTime: e.target.value })
                }
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                Default: 10:00 (10:00 AM IST — Monday weekly + daily goals cutoff)
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Daily Reflection Reminder Time (IST)
              </label>
              <input
                type="text"
                value={settings.reminderTime}
                onChange={(e) => setSettings({ ...settings, reminderTime: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                Default: 21:30 (9:30 PM IST — daily evening reflection cutoff)
              </span>
            </div>
          </div>
        </div>

        {/* AI Scoring Engine & Thresholds */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider">
            AI Scoring Thresholds &amp; Engine
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Achieved Threshold (%)
              </label>
              <input
                type="number"
                min={50}
                max={100}
                value={settings.scoreThresholdAchieved}
                onChange={(e) => setSettings({ ...settings, scoreThresholdAchieved: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">Default target: 80% or higher</span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Partial Threshold (%)
              </label>
              <input
                type="number"
                min={20}
                max={79}
                value={settings.scoreThresholdPartial}
                onChange={(e) => setSettings({ ...settings, scoreThresholdPartial: Number(e.target.value) })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
              <span className="text-[11px] text-slate-400 block mt-1">Default range: 40% to 79% (Below 40% is Missed)</span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Prompt Version Key
              </label>
              <input
                type="text"
                value={settings.promptVersion}
                onChange={(e) => setSettings({ ...settings, promptVersion: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl text-slate-900 font-mono"
              />
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                AI Provider Mode
              </label>
              <select
                value={settings.aiProvider}
                onChange={(e) => setSettings({ ...settings, aiProvider: e.target.value })}
                className="w-full px-3 py-2 border rounded-xl bg-white text-slate-900"
              >
                <option value="auto">Auto (Claude &rarr; Gemini 3 Flash &rarr; Deterministic Fallback)</option>
                <option value="gemini">Google Gemini (gemini-3-flash-preview)</option>
                <option value="claude">Anthropic Claude 3.5 Sonnet Only</option>
                <option value="mock">Deterministic Reflection Engine Only</option>
              </select>
            </div>
          </div>

          <div className="pt-4 border-t border-slate-100 text-right">
            <button
              type="submit"
              className="inline-flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-md shadow-indigo-500/20"
            >
              <Save className="w-3.5 h-3.5 mr-1.5" />
              Save System Settings
            </button>
          </div>
        </div>

        {/* Zapier Reminder Automation */}
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider flex items-center gap-2">
                <Webhook className="w-4 h-4 text-orange-500" />
                <span>Zapier Reminder Automation</span>
              </h3>
              <p className="text-slate-500 mt-0.5">
                Forward Daily Goals, Monday Weekly Goals, Staff Missing-Goal Summaries, and At-Risk Nudges to Zapier automatically.
              </p>
            </div>
            <label className="inline-flex items-center gap-2 cursor-pointer select-none bg-slate-50 border border-slate-200 px-3 py-2 rounded-xl font-semibold text-slate-700">
              <input
                type="checkbox"
                checked={Boolean(settings.zapierEnabled)}
                onChange={(e) => setSettings({ ...settings, zapierEnabled: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600 focus:ring-indigo-500"
              />
              <span>{settings.zapierEnabled ? "Zapier Enabled" : "Enable Zapier"}</span>
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Zapier Catch Hook URL
              </label>
              <input
                type="url"
                value={settings.zapierWebhookUrl || ""}
                onChange={(e) => setSettings({ ...settings, zapierWebhookUrl: e.target.value })}
                placeholder="https://hooks.zapier.com/hooks/catch/123456/abcdef/"
                className="w-full px-3 py-2 border rounded-xl text-slate-900 font-mono"
              />
              <span className="text-[11px] text-slate-400 block mt-1">
                {settings.envZapierConfigured && !settings.zapierWebhookUrl
                  ? "Using ZAPIER_WEBHOOK_URL from backend environment."
                  : "Paste the Catch Hook URL from Zapier -> Webhooks by Zapier -> Catch Hook."}
              </span>
            </div>

            <div>
              <label className="block font-semibold text-slate-700 uppercase mb-1">
                Optional Webhook Secret Header
              </label>
              <input
                type="password"
                value={settings.zapierWebhookSecret || ""}
                onChange={(e) => setSettings({ ...settings, zapierWebhookSecret: e.target.value })}
                placeholder={settings.hasZapierSecret ? "Configured (leave blank to keep)" : "Optional secret sent in X-ReflectAI-Webhook-Secret"}
                className="w-full px-3 py-2 border rounded-xl text-slate-900"
              />
            </div>

            <div className="flex items-end gap-2">
              <button
                type="button"
                disabled={testingZapier}
                onClick={handleTestZapier}
                className="inline-flex items-center px-4 py-2 rounded-xl border border-orange-200 bg-orange-50 hover:bg-orange-100 text-orange-800 font-semibold transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5 mr-1.5" />
                {testingZapier ? "Sending Test..." : "Send Test Event to Zapier"}
              </button>
              <button
                type="submit"
                className="inline-flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl font-semibold shadow-md shadow-indigo-500/20"
              >
                <Save className="w-3.5 h-3.5 mr-1.5" />
                Save Zapier Config
              </button>
            </div>
          </div>

          <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5 text-[11px] text-slate-600">
            <div className="font-semibold text-slate-800">
              Schedule Trigger URL (for Zapier Schedule by Zapier -&gt; Webhook POST):
            </div>
            <div className="font-mono break-all text-slate-700">
              POST {apiBase}/api/cron/run &nbsp;|&nbsp; Body: {`{"job":"daily_reminders"}`} &nbsp;|&nbsp; Header: Authorization: Bearer &lt;CRON_SECRET&gt;
            </div>
            <div>
              Events sent to Zapier: <code className="font-mono bg-white px-1 py-0.5 rounded border">daily_reminder</code>,{" "}
              <code className="font-mono bg-white px-1 py-0.5 rounded border">weekly_reminder</code>,{" "}
              <code className="font-mono bg-white px-1 py-0.5 rounded border">staff_missing_summary</code>,{" "}
              <code className="font-mono bg-white px-1 py-0.5 rounded border">manual_nudge</code>,{" "}
              <code className="font-mono bg-white px-1 py-0.5 rounded border">zapier_test</code>
            </div>
          </div>
        </div>
      </form>

      {/* Scheduled Automation Jobs */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-sm space-y-4 text-xs">
        <div className="flex items-center space-x-2 text-slate-900 font-bold text-sm">
          <Clock className="w-4 h-4 text-indigo-600" />
          <span>Scheduled Automation Jobs</span>
        </div>
        <p className="text-slate-500">
          Trigger any scheduled IST background job immediately or wire <code className="font-mono bg-slate-100 px-1.5 py-0.5 rounded">POST /api/cron/run</code> to Vercel Cron / external scheduler.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {[
            { id: "daily_reminders", label: "10 AM Goals / 9:30 PM Reflections" },
            { id: "weekly_analysis", label: "Sunday 11 PM Weekly Audit" },
            { id: "monthly_reports", label: "1st of Month Rollups" },
            { id: "retry_failed", label: "15-Min Failed Retries" },
          ].map((j) => (
            <button
              key={j.id}
              type="button"
              disabled={runningCron !== null}
              onClick={() => handleTriggerCron(j.id)}
              className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-indigo-50 hover:border-indigo-200 text-left font-semibold text-slate-800 flex items-center justify-between transition disabled:opacity-50"
            >
              <span>{j.label}</span>
              <Play className="w-3.5 h-3.5 text-indigo-600 flex-shrink-0" />
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
