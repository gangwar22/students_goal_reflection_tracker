import { useEffect, useState } from "react";
import {
  UserCog,
  Plus,
  KeyRound,
  UserCheck,
  UserX,
  Search,
  CheckCircle2,
} from "lucide-react";
import { apiFetch } from "@/lib/api";
import { SCHOOLS, SchoolCode } from "@/lib/schools";

export default function AdminUsersPage() {
  const [users, setUsers] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [mentors, setMentors] = useState<any[]>([]);
  const [search, setSearch] = useState("");

  // Add User modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState("student");
  const [school, setSchool] = useState<SchoolCode | "">("SOP");
  const [batchId, setBatchId] = useState("");
  const [mentorId, setMentorId] = useState("");

  // Password reset modal
  const [resetUserId, setResetUserId] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const fetchUsers = async () => {
    try {
      const [uRes, bRes] = await Promise.all([
        apiFetch("/api/admin/users"),
        apiFetch("/api/admin/batches"),
      ]);
      const json = await uRes.json();
      setUsers(json.users || []);
      setMentors(json.mentors || []);

      const bJson = await bRes.json();
      setBatches(bJson.batches || []);
    } catch {}
  };

  useEffect(() => {
    fetchUsers();
  }, []);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await apiFetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          email,
          password,
          role,
          school: (role === "student" || role === "mentor") && school ? school : undefined,
          allowedSchools:
            role === "student"
              ? [school || "SOP"]
              : role === "mentor"
              ? school
                ? [school]
                : []
              : [],
          batchId: role === "student" ? batchId || null : null,
          mentorId: role === "student" ? mentorId || null : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Create failed");

      setShowAddModal(false);
      setName("");
      setEmail("");
      setPassword("");
      setMentorId("");
      setStatusMsg("User created successfully!");
      fetchUsers();
    } catch (err: any) {
      alert(err.message);
    }
  };

  const handlePatchUser = async (payload: Record<string, any>, msg: string) => {
    try {
      const res = await apiFetch("/api/admin/users", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        setStatusMsg(msg);
        fetchUsers();
        setTimeout(() => setStatusMsg(null), 2500);
      }
    } catch {}
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetUserId) return;
    await handlePatchUser({ userId: resetUserId, newPassword }, "Password updated successfully!");
    setResetUserId(null);
    setNewPassword("");
  };

  const pendingMentorRequests = users.filter((u) => u.requestedRole === "mentor");

  const filtered = users.filter(
    (u) =>
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto w-full space-y-6">
      {/* Header */}
      <div className="bg-white p-6 rounded-2xl border border-slate-200/80 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2 text-xs font-semibold text-indigo-600 uppercase tracking-wider mb-1">
            <UserCog className="w-3.5 h-3.5" />
            <span>Role-Based Access Control</span>
          </div>
          <h1 className="text-2xl font-bold text-slate-900 tracking-tight">User Administration</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Manage students, academic mentors, batch assignments, and administrative accounts.
          </p>
        </div>

        <button
          onClick={() => setShowAddModal(true)}
          className="inline-flex items-center px-4 py-2 bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl text-xs font-semibold shadow-md shadow-indigo-500/20 transition self-start sm:self-auto"
        >
          <Plus className="w-4 h-4 mr-1.5" />
          Add New User
        </button>
      </div>

      {statusMsg && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs flex items-center">
          <CheckCircle2 className="w-4 h-4 mr-2 text-emerald-600" />
          {statusMsg}
        </div>
      )}

      {/* Pending Mentor Access Requests */}
      {pendingMentorRequests.length > 0 && (
        <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-amber-900">
              Pending Mentor Access Requests ({pendingMentorRequests.length})
            </h2>
            <span className="text-[11px] text-amber-700 font-medium">
              Approve to grant full Mentor access for the requested school
            </span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingMentorRequests.map((u) => {
              const reqSchool = (u.requestedSchool || u.selectedSchool || "SOP") as SchoolCode;
              return (
                <div
                  key={u.id}
                  className="bg-white border border-amber-200 rounded-xl p-3.5 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-bold text-slate-900 truncate">{u.name}</div>
                    <div className="text-[11px] text-slate-500 truncate">{u.email}</div>
                    <div className="mt-1 inline-flex items-center px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold">
                      Requested Mentor &bull; {reqSchool}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchUser(
                          {
                            userId: u.id,
                            role: "mentor",
                            allowedSchools: [reqSchool],
                            selectedSchool: reqSchool,
                          },
                          `Approved ${u.name} as Mentor for ${reqSchool}!`
                        )
                      }
                      className="px-3 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg font-semibold transition"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchUser(
                          {
                            userId: u.id,
                            requestedRole: null,
                            requestedSchool: null,
                          },
                          `Declined Mentor request for ${u.name}.`
                        )
                      }
                      className="px-2.5 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg font-semibold transition"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Search Bar */}
      <div className="bg-white p-4 rounded-2xl border border-slate-200/80 shadow-sm flex items-center justify-between">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 absolute left-3 top-2.5 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name or email..."
            className="w-full pl-9 pr-3 py-2 border rounded-xl text-xs bg-slate-50 text-slate-900"
          />
        </div>
      </div>

      {/* Mobile User Cards */}
      <div className="md:hidden space-y-3">
        {filtered.map((u) => {
          const allowed: string[] = Array.isArray(u.allowedSchools) ? u.allowedSchools : [];
          return (
            <div
              key={u.id}
              className="bg-white rounded-2xl border border-slate-200/80 p-4 shadow-sm space-y-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-900 text-sm truncate">{u.name}</div>
                  <div className="text-[11px] text-slate-400 truncate">{u.email}</div>
                </div>
                <span
                  className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                    u.isActive
                      ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                      : "bg-rose-50 text-rose-700 border border-rose-200"
                  }`}
                >
                  {u.isActive ? "Active" : "Deactivated"}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">Role</span>
                  <select
                    value={u.role}
                    onChange={(e) =>
                      handlePatchUser({ userId: u.id, role: e.target.value }, "User role updated!")
                    }
                    className="w-full font-semibold px-2 py-1.5 rounded-lg text-[11px] uppercase border bg-slate-50 text-slate-800"
                  >
                    <option value="student">STUDENT</option>
                    <option value="mentor">MENTOR</option>
                    <option value="admin">ADMIN</option>
                  </select>
                </div>

                <div>
                  <span className="text-[10px] font-semibold uppercase text-slate-400 block mb-1">Batch</span>
                  <select
                    value={u.batchId || ""}
                    onChange={(e) =>
                      handlePatchUser({ userId: u.id, batchId: e.target.value || null }, "Batch assigned!")
                    }
                    className="w-full px-2 py-1.5 border border-slate-200 rounded-lg text-[11px] bg-white text-slate-700"
                  >
                    <option value="">Unassigned</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        [{b.school || "SOP"}] {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(u.role === "student" || u.role === "mentor") && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="text-[10px] font-semibold uppercase text-slate-400 block">
                    School Access (SOP / SOF / SOB)
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {SCHOOLS.map((sch) => {
                      const hasSingle = allowed.length === 1 && allowed[0] === sch.code;
                      const has = allowed.includes(sch.code);
                      return (
                        <button
                          key={sch.code}
                          type="button"
                          onClick={() =>
                            handlePatchUser(
                              {
                                userId: u.id,
                                role: u.requestedRole === "mentor" ? "mentor" : u.role,
                                allowedSchools: [sch.code],
                                selectedSchool: sch.code,
                              },
                              u.requestedRole === "mentor"
                                ? `Approved ${u.name} as Mentor for ${sch.code}!`
                                : `${u.name} (${u.role}) granted access to ${sch.code} only!`
                            )
                          }
                          className={`px-2.5 py-1 rounded-md text-[11px] font-bold border transition ${
                            hasSingle
                              ? "bg-blue-600 text-white border-blue-600"
                              : has
                              ? "bg-blue-50 text-blue-700 border-blue-300"
                              : "bg-slate-50 text-slate-500 border-slate-200"
                          }`}
                        >
                          {sch.code}
                        </button>
                      );
                    })}
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchUser(
                          { userId: u.id, allowedSchools: ["SOP", "SOF", "SOB"] },
                          `${u.name} (${u.role}) granted access to all schools!`
                        )
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                        allowed.length === 3
                          ? "bg-emerald-600 text-white border-emerald-600"
                          : "bg-slate-50 text-slate-500 border-slate-200"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handlePatchUser(
                          { userId: u.id, allowedSchools: [] },
                          `Revoked school access for ${u.name}.`
                        )
                      }
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold border ${
                        allowed.length === 0
                          ? "bg-rose-600 text-white border-rose-600"
                          : "bg-slate-50 text-slate-400 border-slate-200"
                      }`}
                    >
                      None
                    </button>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 gap-2">
                {u.role === "student" ? (
                  <select
                    value={u.mentorId || ""}
                    onChange={(e) =>
                      handlePatchUser({ userId: u.id, mentorId: e.target.value || null }, "Mentor assigned!")
                    }
                    className="flex-1 px-2 py-1.5 border border-slate-200 rounded-lg text-[11px] bg-white text-slate-700"
                  >
                    <option value="">No Mentor</option>
                    {mentors.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[11px] text-slate-400">Staff Account</span>
                )}

                <div className="flex items-center space-x-1 shrink-0">
                  <button
                    onClick={() => setResetUserId(u.id)}
                    className="p-2 text-slate-500 hover:text-indigo-600 rounded-lg bg-slate-50 hover:bg-indigo-50 transition"
                    title="Reset Password"
                  >
                    <KeyRound className="w-4 h-4" />
                  </button>
                  <button
                    onClick={() =>
                      handlePatchUser(
                        { userId: u.id, isActive: !u.isActive },
                        u.isActive ? "User deactivated" : "User activated"
                      )
                    }
                    className="p-2 text-slate-500 hover:text-rose-600 rounded-lg bg-slate-50 hover:bg-rose-50 transition"
                    title={u.isActive ? "Deactivate" : "Activate"}
                  >
                    {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Users Table */}
      <div className="hidden md:block bg-white rounded-2xl border border-slate-200/80 shadow-sm overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 font-semibold uppercase tracking-wider border-b border-slate-200">
              <tr>
                <th className="py-3 px-4">User</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">School (SOP / SOF / SOB)</th>
                <th className="py-3 px-4">Assigned Batch</th>
                <th className="py-3 px-4">Assigned Mentor</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((u) => {
                const allowed: string[] = Array.isArray(u.allowedSchools) ? u.allowedSchools : [];
                return (
                  <tr key={u.id} className="hover:bg-slate-50/70 transition">
                    <td className="py-3.5 px-4">
                      <div className="font-bold text-slate-900">{u.name}</div>
                      <div className="text-slate-400 text-[11px]">{u.email}</div>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          handlePatchUser({ userId: u.id, role: e.target.value }, "User role updated!")
                        }
                        className={`font-semibold px-2 py-1 rounded-lg text-[11px] uppercase tracking-wider border cursor-pointer ${
                          u.role === "admin"
                            ? "bg-purple-50 text-purple-700 border-purple-200"
                            : u.role === "mentor"
                            ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                            : "bg-slate-50 text-slate-700 border-slate-200"
                        }`}
                      >
                        <option value="student">STUDENT</option>
                        <option value="mentor">MENTOR</option>
                        <option value="admin">ADMIN</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      {u.role === "student" || u.role === "mentor" ? (
                        <div className="space-y-1.5">
                          <div className="flex flex-wrap items-center gap-1">
                            {SCHOOLS.map((sch) => {
                              const hasSingle = allowed.length === 1 && allowed[0] === sch.code;
                              const has = allowed.includes(sch.code);
                              return (
                                <button
                                  key={sch.code}
                                  type="button"
                                  onClick={() =>
                                    handlePatchUser(
                                      {
                                        userId: u.id,
                                        role: u.requestedRole === "mentor" ? "mentor" : u.role,
                                        allowedSchools: [sch.code],
                                        selectedSchool: sch.code,
                                      },
                                      u.requestedRole === "mentor"
                                        ? `Approved ${u.name} as Mentor for ${sch.code}!`
                                        : `${u.name} (${u.role}) granted access to ${sch.code} only!`
                                    )
                                  }
                                  title={`Grant ${sch.code} (${sch.name}) access only`}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold border transition ${
                                    hasSingle
                                      ? "bg-blue-600 text-white border-blue-600 shadow-sm"
                                      : has
                                      ? "bg-blue-50 text-blue-700 border-blue-300"
                                      : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                                  }`}
                                >
                                  {sch.code}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() =>
                                handlePatchUser(
                                  { userId: u.id, allowedSchools: ["SOP", "SOF", "SOB"] },
                                  `${u.name} (${u.role}) granted access to all schools!`
                                )
                              }
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                                allowed.length === 3
                                  ? "bg-emerald-600 text-white border-emerald-600"
                                  : "bg-slate-50 text-slate-500 border-slate-200 hover:bg-slate-100"
                              }`}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                handlePatchUser(
                                  { userId: u.id, allowedSchools: [] },
                                  `Revoked school access for ${u.name}.`
                                )
                              }
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold border transition ${
                                allowed.length === 0
                                  ? "bg-rose-600 text-white border-rose-600"
                                  : "bg-slate-50 text-slate-400 border-slate-200 hover:text-rose-600"
                              }`}
                              title="Revoke all school access"
                            >
                              None
                            </button>
                          </div>
                          {(u.requestedRole === "mentor" ||
                            (u.requestedSchool && !allowed.includes(u.requestedSchool))) && (
                            <button
                              type="button"
                              onClick={() => {
                                const targetSchool = u.requestedSchool || u.selectedSchool || "SOP";
                                handlePatchUser(
                                  {
                                    userId: u.id,
                                    role: u.requestedRole === "mentor" ? "mentor" : u.role,
                                    allowedSchools: [targetSchool],
                                    selectedSchool: targetSchool,
                                  },
                                  u.requestedRole === "mentor"
                                    ? `Approved ${u.name} as Mentor for ${targetSchool}!`
                                    : `Approved ${targetSchool} access for ${u.name}!`
                                );
                              }}
                              className="inline-flex items-center px-2 py-0.5 rounded bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold border border-amber-300"
                            >
                              {u.requestedRole === "mentor"
                                ? `Requested Mentor (${u.requestedSchool || "SOP"}) • Approve`
                                : `Requested ${u.requestedSchool} • Approve`}
                            </button>
                          )}
                        </div>
                      ) : (
                        <span className="text-[11px] text-slate-400">All Schools (Admin)</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={u.batchId || ""}
                        onChange={(e) =>
                          handlePatchUser({ userId: u.id, batchId: e.target.value || null }, "Batch assigned!")
                        }
                        className="px-2 py-1 border border-slate-200 rounded-lg text-[11px] bg-white text-slate-700 max-w-[160px]"
                      >
                        <option value="">Unassigned</option>
                        {batches.map((b) => (
                          <option key={b.id} value={b.id}>
                            [{b.school || "SOP"}] {b.name}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3.5 px-4">
                      {u.role === "student" ? (
                        <select
                          value={u.mentorId || ""}
                          onChange={(e) =>
                            handlePatchUser({ userId: u.id, mentorId: e.target.value || null }, "Mentor assigned!")
                          }
                          className="px-2 py-1 border border-slate-200 rounded-lg text-[11px] bg-white text-slate-700 max-w-[160px]"
                        >
                          <option value="">No Mentor</option>
                          {mentors.map((m) => (
                            <option key={m.id} value={m.id}>
                              {m.name}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          u.isActive
                            ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                            : "bg-rose-50 text-rose-700 border border-rose-200"
                        }`}
                      >
                        {u.isActive ? "Active" : "Deactivated"}
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right space-x-2">
                      <button
                        onClick={() => setResetUserId(u.id)}
                        className="p-1.5 text-slate-500 hover:text-indigo-600 rounded-lg hover:bg-indigo-50 transition"
                        title="Reset Password"
                      >
                        <KeyRound className="w-4 h-4" />
                      </button>
                      <button
                        onClick={() =>
                          handlePatchUser(
                            { userId: u.id, isActive: !u.isActive },
                            u.isActive ? "User deactivated" : "User activated"
                          )
                        }
                        className="p-1.5 text-slate-500 hover:text-rose-600 rounded-lg hover:bg-rose-50 transition"
                        title={u.isActive ? "Deactivate" : "Activate"}
                      >
                        {u.isActive ? <UserX className="w-4 h-4" /> : <UserCheck className="w-4 h-4" />}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add User Modal */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Add New Account</h3>
              <button onClick={() => setShowAddModal(false)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleCreateUser} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-slate-900"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-slate-900"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">Role</label>
                  <select
                    value={role}
                    onChange={(e) => {
                      const nextRole = e.target.value;
                      setRole(nextRole);
                      if (nextRole === "mentor") setSchool("");
                      else if (!school) setSchool("SOP");
                    }}
                    className="w-full px-3 py-2 border rounded-xl bg-white text-slate-900"
                  >
                    <option value="student">Student</option>
                    <option value="admin">Admin</option>
                    <option value="mentor">Mentor</option>
                  </select>
                </div>

                <div>
                  <label className="block font-semibold text-slate-700 uppercase mb-1">Cohort Batch</label>
                  <select
                    value={batchId}
                    onChange={(e) => setBatchId(e.target.value)}
                    className="w-full px-3 py-2 border rounded-xl bg-white text-slate-900"
                  >
                    <option value="">-- None / General --</option>
                    {batches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {(role === "student" || role === "mentor") && (
                <div className="space-y-3">
                  <div>
                    <label className="block font-semibold text-slate-700 uppercase mb-1">
                      {role === "mentor" ? "Mentor School Access" : "School Course Access"}
                    </label>
                    <select
                      value={school}
                      onChange={(e) => setSchool(e.target.value as SchoolCode | "")}
                      className="w-full px-3 py-2 border rounded-xl bg-white text-slate-900"
                    >
                      {role === "mentor" && (
                        <option value="">No Access Yet (Mentor requests school)</option>
                      )}
                      {SCHOOLS.map((s) => (
                        <option key={s.code} value={s.code}>
                          {s.code} — {s.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {role === "student" && (
                    <div>
                      <label className="block font-semibold text-slate-700 uppercase mb-1">Assign Mentor (Optional)</label>
                      <select
                        value={mentorId}
                        onChange={(e) => setMentorId(e.target.value)}
                        className="w-full px-3 py-2 border rounded-xl bg-white text-slate-900"
                      >
                        <option value="">-- No Mentor Assigned --</option>
                        {mentors.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
              )}

              <div className="flex justify-end space-x-2 pt-3 border-t">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl"
                >
                  Save User
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Password Reset Modal */}
      {resetUserId && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 sm:p-6 shadow-2xl border border-slate-200 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between border-b pb-3 border-slate-100">
              <h3 className="text-base font-bold text-slate-900">Reset User Password</h3>
              <button onClick={() => setResetUserId(null)} className="text-slate-400 hover:text-slate-600">✕</button>
            </div>

            <form onSubmit={handleResetPassword} className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 uppercase mb-1">
                  New Password (min 6 chars)
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full px-3 py-2 border rounded-xl text-slate-900"
                />
              </div>

              <div className="flex justify-end space-x-2 pt-2 border-t">
                <button
                  type="button"
                  onClick={() => setResetUserId(null)}
                  className="px-4 py-2 font-semibold text-slate-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-indigo-600 text-white font-semibold rounded-xl"
                >
                  Reset Password
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
