import { useEffect, useState } from "react";
import {
  FileSpreadsheet,
  RotateCcw,
  CheckCircle2,
  Download,
  Search,
  Play,
  Eye,
  AlertTriangle,
} from "lucide-react";
import { apiFetch, downloadCohortCsv } from "@/lib/api";

export default function AdminReportsPage() {
  const [reports, setReports] = useState<any[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [query, setQuery] = useState<string>("");
  const [rerunningId, setRerunningId] = useState<string | null>(null);
  const [runningJob, setRunningJob] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [inspectReport, setInspectReport] = useState<any>(null);

  const fetchReports = async () => {
    try {
      const params = new URLSearchParams();
      if (statusFilter !== "all") params.append("status", statusFilter);
      if (query.trim()) params.append("q", query.trim());

      const res = await apiFetch(`/api/admin/reports?${params.toString()}`);
      const json = await res.json();
      setReports(json.reports || []);
    } catch {}
  };

  useEffect(() => {
    fetchReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusFilter, query]);

  const handleRerun = async (reportId: string) => {
    setRerunningId(reportId);
    setStatusMsg(null);
    try {
      const res = await apiFetch(`/api/admin/reports/${reportId}/rerun`, {
        method: "POST",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Rerun failed");

      setStatusMsg(`Successfully re-analyzed week. Recalculated score: ${data.report.overallPercent}%`);
      fetchReports();
    } catch (err: any) {
      alert(err.message || "Error running analysis");
    } finally {
      setRerunningId(null);
    }
  };

  const handleBatchJob = async (job: "weekly_analysis" | "retry_failed" | "monthly_reports") => {
    setRunningJob(job);
    setStatusMsg(null);
    try {
      const res = await apiFetch("/api/admin/reports", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ job }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Job failed");
      setStatusMsg(`Job "${job}" completed: ${JSON.stringify(data.results)}`);
      fetchReports();
    } catch (err: any) {
      alert(err.message);
    } finally {
      setRunningJob(null);
    }
  };

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>AI Audit Jobs &amp; Runs</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">Weekly Analysis Reports</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Audit all analysis runs, view failed jobs, inspect payloads, or trigger batch/rerun jobs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => handleBatchJob("weekly_analysis")}
            disabled={runningJob !== null}
            className="inline-flex items-center px-3.5 py-2 bg-slate-900 hover:bg-slate-800 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5 mr-1.5" />
            {runningJob === "weekly_analysis" ? "Running..." : "Analyse Open Weeks"}
          </button>

          <button
            onClick={() => handleBatchJob("retry_failed")}
            disabled={runningJob !== null}
            className="inline-flex items-center px-3.5 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-semibold transition disabled:opacity-50"
          >
            <RotateCcw className="w-3.5 h-3.5 mr-1.5" />
            {runningJob === "retry_failed" ? "Retrying..." : "Retry Failed"}
          </button>

          <button
            onClick={() => downloadCohortCsv()}
            className="inline-flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-500/20 transition"
          >
            <Download className="w-3.5 h-3.5 mr-1.5" />
            Export CSV
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600 flex-shrink-0" />
          <span className="break-all">{statusMsg}</span>
        </div>
      )}

      {/* Filter Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-1 bg-slate-100 p-1 rounded-xl font-semibold text-slate-600 w-full sm:w-auto">
          {["all", "done", "failed", "pending"].map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg capitalize transition ${
                statusFilter === st ? "bg-white text-indigo-700 shadow-sm" : "hover:text-slate-900"
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by student or week..."
            className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl bg-slate-50 text-slate-900"
          />
        </div>
      </div>

      {/* Mobile Report Cards */}
      <div className="md:hidden space-y-3">
        {reports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-xs text-slate-400">
            No reports matching current filter.
          </div>
        ) : (
          reports.map((r) => (
            <div
              key={r.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm truncate">{r.user?.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{r.user?.email}</div>
                  <div className="text-[11px] text-slate-600 mt-1">
                    {r.week?.weekStart} &rarr; {r.week?.weekEnd}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="font-black text-slate-900 text-base">
                    {Math.round(r.overallPercent)}%
                  </div>
                  {r.status === "failed" ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold text-[10px] bg-rose-50 text-rose-700 border border-rose-200">
                      failed ({r.retryCount || 0}/3)
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                      {r.status}
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                <span className="font-mono text-[10px] text-slate-400 truncate">
                  {r.model} • {r.promptVersion}
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    onClick={() => setInspectReport(r)}
                    className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold transition"
                  >
                    <Eye className="w-3.5 h-3.5 mr-1" />
                    Inspect
                  </button>
                  <button
                    onClick={() => handleRerun(r.id)}
                    disabled={rerunningId === r.id}
                    className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold transition disabled:opacity-50"
                  >
                    <RotateCcw className={`w-3.5 h-3.5 mr-1 ${rerunningId === r.id ? "animate-spin" : ""}`} />
                    {rerunningId === r.id ? "Auditing..." : "Re-Run"}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Reports Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">Student</th>
                <th className="py-3 px-4">Week Start &rarr; End</th>
                <th className="py-3 px-4">Calculated Score</th>
                <th className="py-3 px-4">Model &amp; Prompt</th>
                <th className="py-3 px-4">Audit Hash</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {reports.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-slate-400">
                    No reports matching current filter.
                  </td>
                </tr>
              ) : (
                reports.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{r.user?.name}</div>
                      <div className="text-slate-400 text-[11px]">{r.user?.email}</div>
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-700">
                      {r.week?.weekStart} &rarr; {r.week?.weekEnd}
                    </td>
                    <td className="py-3.5 px-4 font-black text-slate-900 text-sm">
                      {Math.round(r.overallPercent)}%
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      <span className="font-mono text-[11px] block">{r.model}</span>
                      <span className="text-[10px] text-slate-400">Prompt: {r.promptVersion}</span>
                    </td>
                    <td className="py-3.5 px-4 font-mono text-[11px] text-slate-400">
                      {r.inputHash}
                    </td>
                    <td className="py-3.5 px-4">
                      {r.status === "failed" ? (
                        <span
                          title={r.errorMessage || "Failed"}
                          className="inline-flex items-center px-2 py-0.5 rounded-full font-bold text-[10px] bg-rose-50 text-rose-700 border border-rose-200"
                        >
                          <AlertTriangle className="w-3 h-3 mr-1" />
                          failed ({r.retryCount || 0}/3)
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full font-bold text-[10px] bg-emerald-50 text-emerald-700 border border-emerald-200">
                          {r.status}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-1.5">
                      <button
                        onClick={() => setInspectReport(r)}
                        className="inline-flex items-center px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition"
                        title="Inspect JSON"
                      >
                        <Eye className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => handleRerun(r.id)}
                        disabled={rerunningId === r.id}
                        className="inline-flex items-center px-3 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-semibold text-xs transition disabled:opacity-50"
                      >
                        <RotateCcw className={`w-3.5 h-3.5 mr-1 ${rerunningId === r.id ? "animate-spin" : ""}`} />
                        {rerunningId === r.id ? "Auditing..." : "Re-Run"}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Inspect Report Modal */}
      {inspectReport && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900">
                Report Audit Details — {inspectReport.user?.name} ({inspectReport.week?.weekStart})
              </h3>
              <button onClick={() => setInspectReport(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>
            {inspectReport.errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 text-rose-800 text-xs rounded-xl">
                <b>Failure Reason:</b> {inspectReport.errorMessage}
              </div>
            )}
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl text-[11px] font-mono overflow-auto max-h-96">
              {(() => {
                try {
                  return JSON.stringify(JSON.parse(inspectReport.reportJson), null, 2);
                } catch {
                  return inspectReport.reportJson;
                }
              })()}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
