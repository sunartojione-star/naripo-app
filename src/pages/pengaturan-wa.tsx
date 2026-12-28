"use client";

import { useState, useEffect, useRef } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import Layout from "@/components/Layout";
import {
  FiArrowLeft,
  FiPlus,
  FiMessageCircle,
  FiCheckCircle,
  FiAlertCircle,
  FiPhone,
  FiTrash2,
  FiEdit2,
  FiCheck,
  FiUser,
} from "react-icons/fi";
import {
  AdminWAContact,
  getAdminWAList,
  saveAdminWAList,
  normalizePhoneWA,
  buildWhatsAppUrl,
  loadSetting,
  saveSettingTelp,
  SettingData,
} from "@/utils/waHelper";

function normalizeRole(u: any): string {
  const raw = String(
    u?.role || u?.Hak || u?.hak || u?.level_user || u?.level || ""
  )
    .trim()
    .toLowerCase();
  if (raw === "karyawan") return "karyawan";
  if (raw === "pengurus") return "pengurus";
  if (raw === "admin" || raw.includes("admin")) return "admin";
  if (raw === "customer" || raw === "pelanggan") return "customer";
  return raw || "customer";
}

export default function PengaturanWAPage() {
  const router = useRouter();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [contacts, setContacts] = useState<AdminWAContact[]>([]);
  const [settingNama, setSettingNama] = useState("");
  // undefined = data toko belum berhasil dibaca dari server
  const settingRef = useRef<SettingData | null | undefined>(undefined);
  const [syncing, setSyncing] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [labelInput, setLabelInput] = useState("");
  const [phoneInput, setPhoneInput] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");
  const routerRef = useRef(router);
  routerRef.current = router;

  useEffect(() => {
    let active = true;

    const redirectByRole = (role: string) => {
      if (role === "karyawan") {
        routerRef.current.replace("/opname");
        return true;
      }
      if (role !== "admin" && role !== "pengurus") {
        routerRef.current.replace("/");
        return true;
      }
      return false;
    };

    const loadSettings = async (token: string) => {
      // Nomor yang tersimpan di perangkat tampil dulu, lalu dicocokkan
      // dengan nomor aktif di server.
      const localList = getAdminWAList();
      setContacts(localList);
      let setting: SettingData | null;
      try {
        setting = await loadSetting(apiUrl, token);
      } catch {
        if (!active) return;
        setSyncing(false);
        setNotice({
          type: "error",
          text: "Nomor yang aktif di server belum bisa dibaca. Muat ulang halaman ini.",
        });
        return;
      }
      if (!active) return;
      settingRef.current = setting;
      setSyncing(false);
      setSettingNama(setting?.Nama || "");
      if (!setting?.telp) return;

      const telp = setting.telp;
      const known = localList.some((c) => normalizePhoneWA(c.phone) === telp);
      const merged = [
        ...(known
          ? []
          : [{ id: "server", label: "Admin Utama", phone: telp, isActive: true }]),
        ...localList.map((c) => ({
          ...c,
          id: !known && c.id === "server" ? `lama-${c.phone}` : c.id,
          isActive: normalizePhoneWA(c.phone) === telp,
        })),
      ];
      saveAdminWAList(merged);
      setContacts(merged);
    };

    const init = async () => {
      const token =
        localStorage.getItem("token") || localStorage.getItem("auth_token");
      if (!token) {
        routerRef.current.replace("/login");
        return;
      }

      let hasLocalRole = false;
      try {
        const savedUserStr = localStorage.getItem("user");
        if (savedUserStr) {
          const u = JSON.parse(savedUserStr);
          const localRole = normalizeRole(u);
          hasLocalRole = true;
          if (redirectByRole(localRole)) return;
          if (active) setIsAuthorized(true);
          void loadSettings(token);
        }
      } catch {}

      try {
        const meRes = await fetch(`${apiUrl}/me`, {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        });
        if (meRes.status === 401) {
          routerRef.current.replace("/login");
          return;
        }
        if (meRes.ok) {
          const json = await meRes.json();
          const me = json?.user || json?.data || json;
          if (me && typeof me === "object") {
            const serverRole = normalizeRole(me);
            if (redirectByRole(serverRole)) {
              if (active) setIsAuthorized(false);
              return;
            }
            if (active) setIsAuthorized(true);
          }
        } else if (!hasLocalRole) {
          routerRef.current.replace("/");
          return;
        }
      } catch {
        if (!hasLocalRole) {
          routerRef.current.replace("/");
          return;
        }
      }

      if (active && !hasLocalRole) {
        await loadSettings(token);
      }
    };

    init();
    return () => {
      active = false;
    };
  }, [apiUrl]);

  /**
   * Simpan ke server dulu; daftar di perangkat baru berubah bila berhasil.
   * Nomor yang hanya aktif di perangkat akan ditimpa nomor server saat
   * pesanan dikirim, jadi kegagalan harus terlihat oleh pengguna.
   */
  const saveActive = async (
    list: AdminWAContact[],
    contact: AdminWAContact
  ): Promise<boolean> => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    try {
      if (settingRef.current === undefined) {
        // Nama & alamat toko ikut dikirim; jangan sampai terkirim kosong.
        settingRef.current = await loadSetting(apiUrl, token);
      }
      const setting = settingRef.current;
      await saveSettingTelp(
        apiUrl,
        token,
        contact.phone,
        setting?.Nama,
        setting?.Alamat
      );
    } catch (err: any) {
      setNotice({
        type: "error",
        text: `Nomor belum tersimpan, nomor lama masih dipakai. ${
          err?.message || ""
        } Coba lagi.`,
      });
      return false;
    }
    const next = list.map((c) => ({ ...c, isActive: c.id === contact.id }));
    setContacts(next);
    saveAdminWAList(next);
    setNotice({
      type: "success",
      text: `Tersimpan. Pesanan sekarang dikirim ke ${contact.label} (+${contact.phone}).`,
    });
    return true;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || busyId) return;
    setNotice(null);

    const label = labelInput.trim() || "Admin";
    const phone = normalizePhoneWA(phoneInput);
    if (phone.length < 10 || phone.length > 15) {
      setNotice({
        type: "error",
        text: "Nomor WhatsApp tidak valid. Contoh: 081234567890.",
      });
      return;
    }

    const contact: AdminWAContact = {
      id: editingId || String(Date.now()),
      label,
      phone,
      isActive: true,
    };
    // Nomor yang sama tidak dicatat dua kali.
    const others = contacts.filter(
      (c) => c.id !== contact.id && normalizePhoneWA(c.phone) !== phone
    );

    setSaving(true);
    const ok = await saveActive([contact, ...others], contact);
    setSaving(false);
    if (ok) {
      setLabelInput("");
      setPhoneInput("");
      setEditingId(null);
    }
  };

  const handleSetActive = async (id: string) => {
    const contact = contacts.find((c) => c.id === id);
    if (!contact || busyId || saving) return;
    setNotice(null);
    setBusyId(id);
    await saveActive(contacts, contact);
    setBusyId(null);
  };

  const handleEdit = (item: AdminWAContact) => {
    setEditingId(item.id);
    setLabelInput(item.label);
    setPhoneInput(item.phone);
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleDelete = (item: AdminWAContact) => {
    if (item.isActive) {
      setNotice({
        type: "error",
        text: `${item.label} sedang dipakai. Pakai nomor lain dulu, baru nomor ini bisa dihapus.`,
      });
      return;
    }
    if (!window.confirm(`Hapus nomor ${item.label} (+${item.phone})?`)) return;
    const next = contacts.filter((c) => c.id !== item.id);
    setContacts(next);
    saveAdminWAList(next);
    if (editingId === item.id) {
      setEditingId(null);
      setLabelInput("");
      setPhoneInput("");
    }
    setNotice({ type: "success", text: `Nomor ${item.label} sudah dihapus.` });
  };

  const handleTestWA = (phone: string) => {
    const url = buildWhatsAppUrl(
      phone,
      "Halo Admin, ini tes koneksi notifikasi pesanan dari aplikasi Koperasi Niaga Abadi."
    );
    window.open(url, "_blank", "noopener,noreferrer");
  };

  if (!isAuthorized) {
    return (
      <Layout>
        <Head>
          <title>Pengaturan WA Admin - Naripo</title>
        </Head>
        <div className="min-h-screen flex items-center justify-center text-xs text-slate-500">
          Memeriksa akses...
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Pengaturan WA Admin - Naripo</title>
      </Head>

      <div className="w-full max-w-2xl mx-auto px-3 py-4 sm:py-6 min-h-screen text-xs sm:text-sm space-y-4">
        <div className="flex items-center justify-between bg-slate-100 border border-slate-200 rounded-2xl px-4 py-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <FiMessageCircle className="w-4 h-4" />
            </div>
            <div>
              <h1 className="font-bold text-slate-800 text-sm sm:text-base">
                Nomor WA Admin
              </h1>
              <p className="text-[11px] text-slate-500">
                {settingNama ? `${settingNama} • ` : ""}Pesanan pelanggan dikirim ke nomor yang sedang dipakai
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => router.back()}
            className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 text-slate-700 px-3 py-1.5 rounded-xl border border-slate-300 font-semibold text-xs active:scale-95 transition"
          >
            <FiArrowLeft /> Kembali
          </button>
        </div>

        {notice && (
          <div
            className={`p-3 rounded-xl border flex items-start gap-2 text-xs ${
              notice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {notice.type === "success" ? (
              <FiCheckCircle className="w-4 h-4 shrink-0 mt-0.5" />
            ) : (
              <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            )}
            <span>{notice.text}</span>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs"
        >
          <h2 className="font-bold text-slate-800 text-xs sm:text-sm">
            {editingId ? "Ubah Nomor WA" : "Tambah Nomor WA"}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block font-semibold text-slate-600 text-[11px]">
                Nama / Keterangan
              </label>
              <div className="relative">
                <FiUser className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={labelInput}
                  onChange={(e) => setLabelInput(e.target.value)}
                  placeholder="Contoh: Admin PO / Gudang"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="block font-semibold text-slate-600 text-[11px]">
                Nomor WhatsApp
              </label>
              <div className="relative">
                <FiPhone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  inputMode="numeric"
                  value={phoneInput}
                  onChange={(e) => setPhoneInput(e.target.value)}
                  placeholder="Contoh: 081234567890"
                  className="w-full pl-9 pr-3 py-2 border border-slate-300 rounded-xl font-mono font-bold text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-500 text-xs"
                />
              </div>
            </div>
          </div>

          <div className="flex gap-2 pt-1">
            {editingId && (
              <button
                type="button"
                onClick={() => {
                  setEditingId(null);
                  setLabelInput("");
                  setPhoneInput("");
                }}
                className="px-4 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs"
              >
                Batal Edit
              </button>
            )}
            <button
              type="submit"
              disabled={saving || busyId !== null}
              className="flex-1 py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-xs active:scale-95 transition"
            >
              <FiPlus className="w-4 h-4" />
              <span>{saving ? "Menyimpan..." : "Simpan & Pakai Nomor Ini"}</span>
            </button>
          </div>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 shadow-xs">
          <h2 className="font-bold text-slate-800 text-xs sm:text-sm">
            Daftar Nomor ({contacts.length})
          </h2>
          <p className="text-[11px] text-slate-500">
            Nomor yang dipakai tersimpan di server dan berlaku untuk semua
            perangkat. Nomor cadangan hanya tercatat di perangkat ini.
          </p>

          {contacts.length === 0 ? (
            <p className="text-center text-slate-400 text-xs py-6">
              {syncing ? "Memuat nomor WA..." : "Belum ada nomor. Tambahkan nomor di atas."}
            </p>
          ) : (
            <div className="space-y-2">
              {contacts.map((item) => (
                <div
                  key={item.id}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
                    item.isActive
                      ? "bg-emerald-50/70 border-emerald-300"
                      : "bg-slate-50 border-slate-200"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-800 text-xs sm:text-sm truncate">
                        {item.label}
                      </span>
                      {item.isActive && (
                        <span className="text-[10px] font-bold bg-emerald-600 text-white px-2 py-0.5 rounded-full">
                          Sedang dipakai
                        </span>
                      )}
                    </div>
                    <p className="font-mono text-xs text-slate-600 mt-0.5">
                      +{item.phone}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {!item.isActive && (
                      <button
                        type="button"
                        onClick={() => handleSetActive(item.id)}
                        disabled={busyId !== null || saving}
                        className="h-9 px-3 rounded-lg disabled:opacity-60 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] flex items-center gap-1"
                      >
                        <FiCheck className="w-3.5 h-3.5" />{" "}
                        {busyId === item.id ? "Menyimpan..." : "Pakai"}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleTestWA(item.phone)}
                      className="h-9 px-3 rounded-lg bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold text-[11px] flex items-center gap-1"
                    >
                      <FiMessageCircle className="w-3.5 h-3.5" /> Tes
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEdit(item)}
                      aria-label={`Ubah ${item.label}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-white hover:bg-blue-50 text-blue-600 border border-slate-200"
                      title="Ubah"
                    >
                      <FiEdit2 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Hapus ${item.label}`}
                      className="flex h-9 w-9 items-center justify-center rounded-lg bg-white hover:bg-red-50 text-red-600 border border-slate-200"
                      title="Hapus"
                    >
                      <FiTrash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </Layout>
  );
}