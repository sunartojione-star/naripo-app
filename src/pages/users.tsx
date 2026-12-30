"use client";

import { useDeferredValue, useMemo, useState } from "react";
import Head from "next/head";
import Layout from "@/components/Layout";
import {
  FiUsers,
  FiEdit2,
  FiSave,
  FiX,
  FiCheckCircle,
  FiAlertCircle,
  FiMail,
} from "react-icons/fi";
import {
  AccessCheck,
  Chips,
  EmptyBox,
  ReportBody,
  ReportHeader,
  SearchBox,
  StickyPanel,
  StickyTable,
} from "@/components/ReportParts";
import { useReport, useStaffAccess } from "@/hooks/useReport";

interface UserItem {
  id: number | string;
  name?: string;
  nama?: string;
  email?: string;
  username?: string;
  kd_cus?: string;
  role?: string | null;
  Hak?: string | null;
  level_user?: string | null;
}

const VALID_ROLES = [
  "customer",
  "karyawan",
  "kasir",
  "pengurus",
  "admin",
] as const;

const ROLE_LABEL: Record<string, string> = {
  customer: "Customer",
  karyawan: "Karyawan",
  kasir: "Kasir",
  pengurus: "Pengurus",
  admin: "Admin",
};

const normalizeRole = (u: UserItem): string => {
  const raw = String(u.role || u.Hak || u.level_user || "")
    .trim()
    .toLowerCase();
  if (raw === "super admin" || raw === "superadmin") return "admin";
  return raw in ROLE_LABEL ? raw : "customer";
};

export default function DataUsersPage() {
  const allowed = useStaffAccess(false);
  const report = useReport<UserItem[]>(allowed ? "/users" : null);
  const loading = report.busy;
  const fetchUsers = report.reload;
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("semua");
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // State Modal Edit User
  const [editingUser, setEditingUser] = useState<UserItem | null>(null);
  const [initialKdCus, setInitialKdCus] = useState("");
  const [formNama, setFormNama] = useState("");
  const [formEmail, setFormEmail] = useState("");
  const [formKdCus, setFormKdCus] = useState("");
  const [formRole, setFormRole] = useState<string>("customer");
  const [formPassword, setFormPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const getRoleBadgeClass = (role: string): string => {
    if (role === "admin") return "bg-violet-100 text-violet-700";
    if (role === "pengurus") return "bg-blue-100 text-blue-700";
    if (role === "karyawan") return "bg-amber-100 text-amber-800";
    if (role === "kasir") return "bg-teal-100 text-teal-700";
    return "bg-slate-100 text-slate-600";
  };

  const openEditModal = (u: UserItem) => {
    const kdCus = String(u.kd_cus || "").trim();
    setEditingUser(u);
    setInitialKdCus(kdCus);
    setFormNama(u.name || u.nama || "");
    setFormEmail(u.email || u.username || "");
    setFormKdCus(kdCus);
    setFormRole(normalizeRole(u));
    setFormPassword("");
    setModalError(null);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;

    setSaving(true);
    setModalError(null);
    setSuccessMsg(null);

    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");

    try {
      const payload: Record<string, any> = {
        name: formNama.trim(),
        email: formEmail.trim(),
      };

      // Role hanya dikirim jika diubah, agar role lama (kasir, super admin, dll.)
      // tidak ikut tertimpa saat mengedit nama atau password.
      const roleChanged = formRole !== normalizeRole(editingUser);
      if (roleChanged && VALID_ROLES.includes(formRole as any)) {
        payload.role = formRole;
      }

      const cleanKdCus = formKdCus.trim();
      if (cleanKdCus !== initialKdCus) {
        payload.kd_cus = cleanKdCus;
      }

      if (formPassword.trim() !== "") {
        payload.password = formPassword.trim();
      }

      const res = await fetch(
        `${apiUrl}/users/${encodeURIComponent(String(editingUser.id))}`,
        {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify(payload),
        }
      );

      const text = await res.text();
      let json: any = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        throw new Error(`Respon server tidak valid (${res.status}).`);
      }

      if (!res.ok) {
        const msg =
          json?.message ||
          (json?.errors ? Object.values(json.errors).flat().join(", ") : "") ||
          `Gagal menyimpan perubahan (${res.status}).`;
        throw new Error(msg);
      }

      report.mutate((prev) =>
        prev.map((item) =>
          item.id === editingUser.id
            ? {
                ...item,
                name: formNama.trim(),
                nama: formNama.trim(),
                email: formEmail.trim(),
                kd_cus: cleanKdCus,
                role: payload.role ?? item.role,
              }
            : item
        )
      );

      setSuccessMsg(`Data user ${formNama.trim()} berhasil diperbarui.`);
      setEditingUser(null);
      setTimeout(() => setSuccessMsg(null), 3000);
    } catch (err: any) {
      setModalError(err.message || "Gagal menyimpan data user.");
    } finally {
      setSaving(false);
    }
  };

  const query = useDeferredValue(searchQuery.trim().toLowerCase());

  const foundUsers = useMemo(
    () =>
      (report.data || []).filter(
        (u) =>
          !query ||
          [
            u.name || u.nama,
            u.email || u.username,
            u.kd_cus,
            normalizeRole(u),
          ].some((v) => String(v || "").toLowerCase().includes(query))
      ),
    [report.data, query]
  );

  const roleOptions = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const u of foundUsers) {
      const role = normalizeRole(u);
      counts[role] = (counts[role] || 0) + 1;
    }
    return [
      { id: "semua", label: "Semua", count: foundUsers.length },
      ...VALID_ROLES.map((id) => ({
        id: id as string,
        label: ROLE_LABEL[id],
        count: counts[id] || 0,
      })),
    ];
  }, [foundUsers]);

  const filteredUsers = useMemo(
    () =>
      foundUsers.filter(
        (u) => roleFilter === "semua" || normalizeRole(u) === roleFilter
      ),
    [foundUsers, roleFilter]
  );

  if (!allowed) {
    return (
      <Layout>
        <AccessCheck />
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Data Users - Naripo</title>
      </Head>

      <div className="w-full bg-slate-50/70 px-2.5 sm:px-4 py-3 sm:py-6 min-h-screen text-xs space-y-3 pb-24">
        <div className="overflow-hidden rounded-t-2xl border border-b-0 border-slate-100 bg-white">
          <ReportHeader
            icon={<FiUsers className="h-5 w-5" />}
            title="Data Users"
            subtitle="Ubah nama, email, kode, hak akses, dan password"
            busy={loading}
            onReload={fetchUsers}
          />
        </div>

        <StickyPanel
          resetKey={`${query}|${roleFilter}`}
          className="rounded-b-2xl border border-t-0 border-slate-100 bg-white p-3 shadow-md sm:px-5 sm:py-4"
        >
        {/* NOTIFIKASI */}
        {successMsg && (
          <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 flex items-center gap-2">
            <FiCheckCircle className="w-4 h-4 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        <SearchBox
          value={searchQuery}
          onChange={setSearchQuery}
          placeholder="Cari nama, email, kode, atau hak akses"
        />

        {report.data && (
          <Chips
            options={roleOptions}
            value={roleFilter}
            onChange={setRoleFilter}
          />
        )}
        </StickyPanel>

        {/* KONTEN */}
        <ReportBody report={report}>
          {() =>
            filteredUsers.length === 0 ? (
              <EmptyBox>
                {query ? `User "${searchQuery}" tidak ditemukan.` : "Belum ada user pada pilihan ini."}
              </EmptyBox>
            ) : (
          <>
            {/* TAMPILAN HP: KARTU COMPACT */}
            <div className="grid grid-cols-1 gap-2 md:hidden">
              {filteredUsers.map((u, idx) => {
                const roleVal = normalizeRole(u);
                return (
                  <div
                    key={u.id}
                    className="[contain-intrinsic-size:auto_70px] [content-visibility:auto] bg-white rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2 shadow-xs"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-[10px] font-mono text-slate-400">
                          {idx + 1}.
                        </span>
                        <span className="font-bold text-slate-800 text-xs truncate">
                          {u.name || u.nama || "-"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${getRoleBadgeClass(
                            roleVal
                          )}`}
                        >
                          {ROLE_LABEL[roleVal]}
                        </span>
                      </div>

                      <div className="flex items-center gap-2 text-[11px] text-slate-500 flex-wrap">
                        <span className="inline-flex items-center gap-1 truncate max-w-[200px]">
                          <FiMail className="w-3 h-3 shrink-0" />
                          {u.email || u.username || "-"}
                        </span>
                        {u.kd_cus && (
                          <span className="font-mono font-bold text-blue-600 bg-blue-50 px-1.5 py-0.5 rounded text-[10px]">
                            Kode {u.kd_cus}
                          </span>
                        )}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => openEditModal(u)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] shrink-0 active:scale-95 transition"
                    >
                      <FiEdit2 className="w-3 h-3" /> Edit
                    </button>
                  </div>
                );
              })}
            </div>

            {/* TAMPILAN PC: TABEL PENUH */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-xs">
              <StickyTable resetKey={`${query}|${roleFilter}`}>
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-slate-100 text-slate-700 border-b border-slate-200 font-semibold">
                      <th className="p-2.5 w-12 text-center">No</th>
                      <th className="p-2.5">Nama</th>
                      <th className="p-2.5">Email</th>
                      <th className="p-2.5">Kode Pelanggan</th>
                      <th className="p-2.5 text-center">Hak Akses</th>
                      <th className="p-2.5 w-24 text-center">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredUsers.map((u, idx) => {
                      const roleVal = normalizeRole(u);
                      return (
                        <tr key={u.id} className="hover:bg-blue-50/40">
                          <td className="p-2.5 text-center font-mono text-slate-500">
                            {idx + 1}
                          </td>
                          <td className="p-2.5 font-bold text-slate-800">
                            {u.name || u.nama || "-"}
                          </td>
                          <td className="p-2.5 text-slate-600">
                            {u.email || u.username || "-"}
                          </td>
                          <td className="p-2.5 font-mono font-bold text-blue-600">
                            {u.kd_cus || "-"}
                          </td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${getRoleBadgeClass(
                                roleVal
                              )}`}
                            >
                              {ROLE_LABEL[roleVal]}
                            </span>
                          </td>
                          <td className="p-2 text-center">
                            <button
                              type="button"
                              onClick={() => openEditModal(u)}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] active:scale-95 transition"
                            >
                              <FiEdit2 className="w-3 h-3" /> Edit
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </StickyTable>
            </div>
            <p className="pt-1 text-center text-xs text-slate-500">
              Semua {filteredUsers.length} user sudah tampil
            </p>
          </>
            )
          }
        </ReportBody>

        {/* MODAL EDIT USER */}
        {editingUser && (
          <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-2xl w-full max-w-md overflow-hidden shadow-2xl">
              <div className="p-3.5 bg-slate-900 text-white flex items-center justify-between">
                <span className="font-bold text-sm flex items-center gap-1.5">
                  <FiEdit2 className="w-4 h-4 text-blue-400" /> Edit Data User
                </span>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="text-slate-300 hover:text-white p-1"
                >
                  <FiX className="w-5 h-5" />
                </button>
              </div>

              <form onSubmit={handleSaveUser} className="p-4 space-y-3">
                {modalError && (
                  <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                    <FiAlertCircle className="w-4 h-4 shrink-0" />
                    <span>{modalError}</span>
                  </div>
                )}

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 text-xs">
                    Nama Lengkap
                  </label>
                  <input
                    type="text"
                    required
                    value={formNama}
                    onChange={(e) => setFormNama(e.target.value)}
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 text-xs">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={formEmail}
                    onChange={(e) => setFormEmail(e.target.value)}
                    placeholder="contoh@gmail.com"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div className="space-y-1">
                    <label className="block font-bold text-slate-700 text-xs">
                      Kode Pelanggan
                    </label>
                    <input
                      type="text"
                      value={formKdCus}
                      onChange={(e) => setFormKdCus(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs font-mono font-bold text-blue-700 focus:outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="space-y-1">
                    <label className="block font-bold text-slate-700 text-xs">
                      Hak Akses
                    </label>
                    <select
                      value={formRole}
                      onChange={(e) => setFormRole(e.target.value)}
                      className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 bg-white focus:outline-none focus:border-blue-500"
                    >
                      <option value="customer">Customer – belanja saja</option>
                      <option value="karyawan">Karyawan – stok opname</option>
                      <option value="kasir">Kasir</option>
                      <option value="pengurus">Pengurus</option>
                      <option value="admin">Admin</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block font-bold text-slate-700 text-xs">
                    Password Baru
                  </label>
                  <input
                    type="password"
                    autoComplete="new-password"
                    value={formPassword}
                    onChange={(e) => setFormPassword(e.target.value)}
                    placeholder="Kosongkan bila tidak diganti"
                    className="w-full px-3 py-2 border border-slate-300 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setEditingUser(null)}
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
                  >
                    <FiSave className="w-4 h-4" />
                    <span>{saving ? "Menyimpan..." : "Simpan"}</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}