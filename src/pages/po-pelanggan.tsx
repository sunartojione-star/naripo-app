"use client";

import React, { useEffect, useMemo, useState } from "react";
import Head from "next/head";
import { useRouter } from "next/router";
import Layout from "@/components/Layout";
import {
  FiArrowLeft,
  FiCalendar,
  FiClipboard,
  FiClock,
  FiEye,
  FiFilter,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiTrash2,
  FiTruck,
  FiUser,
  FiX,
  FiAlertCircle,
  FiSave,
  FiShoppingBag,
} from "react-icons/fi";

interface PoNoteItem {
  no_tran: number | string;
  tgl: string;
  kd_cus: string;
  jam?: string | null;
  status?: string | null;
  total_po?: number | string | null;
  jenis?: string | null;
  ket?: string | null;
  nama_adm?: string | null;
  kpb?: string | null;
  nama_cus?: string | null;
  nama_pelanggan?: string | null;
}

interface DetailPoItem {
  no_tran: number | string;
  NO_URUT: number;
  KD_BR: string;
  RASA?: string | null;
  QTY?: number | null;
  SAT?: string | null;
  harga?: number | null;
  subtotal?: number | null;
  kd?: string | null;
  nama_br?: string | null;
}

const DEFAULT_STATUS_OPTIONS = [
  "PROSES ORDER",
  "PROSES PENGAMBILAN",
  "PROSES INPUT",
  "PROSES KIRIM",
];

const formatLocalYMD = (date: Date) => {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatDDMMYYYY = (val?: string | null) => {
  if (!val) return "-";
  const clean = String(val).slice(0, 10);
  const [y, m, d] = clean.split("-");
  if (!y || !m || !d) return clean;
  return `${d}/${m}/${y}`;
};

const formatRupiah = (val: unknown) => {
  const num = Number(val);
  return Number.isFinite(num) ? `Rp ${num.toLocaleString("id-ID")}` : "Rp 0";
};

const normalizeCode = (val: unknown) =>
  String(val || "").trim().toUpperCase();

const stripLeadingZeros = (val: string) =>
  val.replace(/^0+/, "") || val;

const getStatusBadgeClass = (statusRaw?: string | null) => {
  const s = String(statusRaw || "").trim().toUpperCase();
  if (s === "PROSES KIRIM") {
    return "bg-emerald-100 text-emerald-700 border-emerald-300";
  }
  if (s === "PROSES INPUT") {
    return "bg-orange-100 text-orange-700 border-orange-300";
  }
  if (s === "PROSES PENGAMBILAN") {
    return "bg-purple-100 text-purple-700 border-purple-300";
  }
  return "bg-red-100 text-red-700 border-red-300";
};

const getStatusRowClass = (statusRaw?: string | null) => {
  const s = String(statusRaw || "").trim().toUpperCase();
  if (s === "PROSES KIRIM") {
    return "bg-emerald-50/75 hover:bg-emerald-100/80 border-l-4 border-l-emerald-500";
  }
  if (s === "PROSES INPUT") {
    return "bg-orange-50/75 hover:bg-orange-100/80 border-l-4 border-l-orange-500";
  }
  if (s === "PROSES PENGAMBILAN") {
    return "bg-purple-50/75 hover:bg-purple-100/80 border-l-4 border-l-purple-500";
  }
  return "bg-red-50/75 hover:bg-red-100/80 border-l-4 border-l-red-500";
};

const getStatusCardClass = (statusRaw?: string | null) => {
  const s = String(statusRaw || "").trim().toUpperCase();
  if (s === "PROSES KIRIM") {
    return "bg-emerald-50/75 border-emerald-200 border-l-4 border-l-emerald-500";
  }
  if (s === "PROSES INPUT") {
    return "bg-orange-50/75 border-orange-200 border-l-4 border-l-orange-500";
  }
  if (s === "PROSES PENGAMBILAN") {
    return "bg-purple-50/75 border-purple-200 border-l-4 border-l-purple-500";
  }
  return "bg-red-50/75 border-red-200 border-l-4 border-l-red-500";
};

export default function PoPelangganPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<PoNoteItem[]>([]);
  const [customerMap, setCustomerMap] = useState<Record<string, string>>({});

  const [startDate, setStartDate] = useState<string>(() => {
    const now = new Date();
    return formatLocalYMD(new Date(now.getFullYear(), now.getMonth(), 1));
  });
  const [endDate, setEndDate] = useState<string>(() =>
    formatLocalYMD(new Date())
  );
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("SEMUA");
  const [jenisFilter, setJenisFilter] = useState<string>("SEMUA");

  const [selectedOrder, setSelectedOrder] = useState<PoNoteItem | null>(null);
  const [orderDetails, setOrderDetails] = useState<DetailPoItem[]>([]);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string>("");

  const [editStatus, setEditStatus] = useState<string>("PROSES ORDER");
  const [editKet, setEditKet] = useState<string>("");
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [actionMsg, setActionMsg] = useState<string>("");

  const baseUrl = (
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api"
  ).replace(/\/$/, "");

  const getToken = () =>
    localStorage.getItem("token") || localStorage.getItem("auth_token") || "";

  const getCustomerName = (order: PoNoteItem) => {
    const direct = String(
      order.nama_pelanggan || order.nama_cus || ""
    ).trim();
    if (direct) return direct;

    const code = normalizeCode(order.kd_cus);
    if (!code) return "-";
    return (
      customerMap[code] ||
      customerMap[stripLeadingZeros(code)] ||
      String(order.kd_cus)
    );
  };

  useEffect(() => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const storedUser = localStorage.getItem("user");
      if (storedUser) {
        const u = JSON.parse(storedUser);
        const role = String(u.role || u.Hak || u.level_user || "")
          .trim()
          .toLowerCase();

        if (role === "karyawan") {
          router.replace("/opname");
          return;
        }

        const isAllowed =
          role === "admin" ||
          role === "pengurus" ||
          role === "super admin" ||
          role === "superadmin" ||
          Number(u.level_user) === 1 ||
          u.is_admin === true ||
          u.is_admin === 1;

        if (!isAllowed) {
          router.replace("/");
          return;
        }
      }
    } catch (e) {
      console.error("Gagal membaca data user:", e);
    }

    setAuthChecked(true);
    fetchCustomerNames();
    fetchOrders();
  }, [router]);

  const fetchCustomerNames = async () => {
    const token = getToken();
    if (!token) return;

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        Accept: "application/json",
      };

      const [piutangRes, usersRes] = await Promise.allSettled([
        fetch(`${baseUrl}/lap-piutang`, { method: "GET", headers }),
        fetch(`${baseUrl}/users`, { method: "GET", headers }),
      ]);

      const extractRows = async (
        settled: PromiseSettledResult<Response>
      ): Promise<any[]> => {
        if (settled.status !== "fulfilled" || !settled.value.ok) return [];
        const json = await settled.value.json().catch(() => null);
        if (!json || json?.success === false) return [];
        if (Array.isArray(json)) return json;
        if (Array.isArray(json?.data)) return json.data;
        if (Array.isArray(json?.data?.data)) return json.data.data;
        return [];
      };

      const [piutangRows, userRows] = await Promise.all([
        extractRows(piutangRes),
        extractRows(usersRes),
      ]);

      const map: Record<string, string> = {};

      const addToMap = (
        rawCode: unknown,
        rawName: unknown,
        overwrite = false
      ) => {
        const code = normalizeCode(rawCode);
        const name = String(rawName || "").trim();
        if (!code || !name) return;
        const stripped = stripLeadingZeros(code);
        if (overwrite || !map[code]) map[code] = name;
        if (overwrite || !map[stripped]) map[stripped] = name;
      };

      // 1. Prioritas utama dari /lap-piutang (sama seperti halaman Piutang Aktif)
      piutangRows.forEach((row: any) => {
        addToMap(
          row?.kd_cus ?? row?.KD_CUS,
          row?.nama ?? row?.NAMA ?? row?.nama_cus ?? row?.nama_pelanggan,
          true
        );
      });

      // 2. Lengkapi dari /users jika kode belum ada di /lap-piutang
      userRows.forEach((u: any) => {
        addToMap(
          u?.kd_cus ?? u?.KD_CUS ?? u?.kode_cus ?? u?.kd_plg ?? u?.kode,
          u?.nama_pelanggan ||
            u?.nama_cus ||
            u?.nm_cus ||
            u?.nama_plg ||
            u?.nm_plg ||
            u?.name ||
            u?.nama ||
            u?.NAMA ||
            u?.full_name ||
            u?.username,
          false
        );
      });

      setCustomerMap(map);
    } catch (err) {
      console.warn("Gagal mengambil daftar nama pelanggan:", err);
    }
  };

  const fetchOrders = async () => {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        start_date: startDate,
        end_date: endDate,
        limit: "500",
      });

      let res = await fetch(`${baseUrl}/po-note/periode?${params.toString()}`, {
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: "application/json",
        },
      });

      if (res.status === 404) {
        res = await fetch(`${baseUrl}/po-note?limit=100`, {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        });
      }

      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Gagal mengambil data PO Pelanggan");
      }

      const rows = Array.isArray(json?.data) ? json.data : [];
      setOrders(rows);
    } catch (err) {
      console.error("Gagal mengambil PO Pelanggan:", err);
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengambil data PO Pelanggan"
      );
    } finally {
      setLoading(false);
    }
  };

  const openOrderDetail = async (order: PoNoteItem) => {
    setSelectedOrder(order);
    setOrderDetails([]);
    setDetailError("");
    setActionMsg("");
    setEditStatus(
      String(order.status || "PROSES ORDER").trim().toUpperCase()
    );
    setEditKet(String(order.ket || ""));
    setLoadingDetail(true);

    const token = getToken();
    try {
      let res = await fetch(
        `${baseUrl}/po-note/${encodeURIComponent(String(order.no_tran))}/details`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      if (res.status === 404) {
        res = await fetch(
          `${baseUrl}/detail-po-plg?no_tran=${encodeURIComponent(
            String(order.no_tran)
          )}`,
          {
            headers: {
              Authorization: `Bearer ${token}`,
              Accept: "application/json",
            },
          }
        );
      }

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Gagal mengambil detail barang PO");
      }

      setOrderDetails(Array.isArray(json?.data) ? json.data : []);
    } catch (err) {
      console.error("Gagal mengambil detail PO:", err);
      setDetailError(
        err instanceof Error ? err.message : "Gagal memuat detail barang"
      );
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleUpdateOrder = async () => {
    if (!selectedOrder) return;
    const token = getToken();
    setIsUpdating(true);
    setDetailError("");
    setActionMsg("");

    try {
      const payload = {
        tgl: String(selectedOrder.tgl || "").slice(0, 10),
        kd_cus: String(selectedOrder.kd_cus || ""),
        jam: selectedOrder.jam ?? null,
        nama_adm: selectedOrder.nama_adm ?? null,
        kpb: selectedOrder.kpb ?? null,
        ket: editKet.trim() || null,
        status: editStatus,
        total_po:
          selectedOrder.total_po !== null &&
          selectedOrder.total_po !== undefined
            ? Number(selectedOrder.total_po)
            : null,
        jenis: selectedOrder.jenis ?? null,
      };

      const res = await fetch(
        `${baseUrl}/po-note/${encodeURIComponent(
          String(selectedOrder.no_tran)
        )}`,
        {
          method: "PUT",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
            "Content-Type": "application/json",
          },
          body: JSON.stringify(payload),
        }
      );

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Gagal memperbarui status PO");
      }

      const updated: PoNoteItem = {
        ...selectedOrder,
        status: editStatus,
        ket: editKet.trim() || null,
      };

      setSelectedOrder(updated);
      setOrders((prev) =>
        prev.map((item) =>
          String(item.no_tran) === String(updated.no_tran) ? updated : item
        )
      );
      setActionMsg("Status PO berhasil diperbarui!");
    } catch (err) {
      console.error("Gagal update PO:", err);
      setDetailError(
        err instanceof Error ? err.message : "Gagal memperbarui PO"
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAbortOrder = async () => {
    if (!selectedOrder) return;
    const customerName = getCustomerName(selectedOrder);
    const confirmed = window.confirm(
      `Yakin ingin menghapus / membatalkan PO #${selectedOrder.no_tran} (${customerName}) beserta semua detail barangnya?`
    );
    if (!confirmed) return;

    const token = getToken();
    setIsDeleting(true);
    setDetailError("");

    try {
      const res = await fetch(
        `${baseUrl}/po-note/${encodeURIComponent(
          String(selectedOrder.no_tran)
        )}/abort`,
        {
          method: "POST",
          headers: {
            Authorization: `Bearer ${token}`,
            Accept: "application/json",
          },
        }
      );

      const json = await res.json().catch(() => null);
      if (!res.ok || json?.success === false) {
        throw new Error(json?.message || "Gagal membatalkan PO");
      }

      setOrders((prev) =>
        prev.filter(
          (item) => String(item.no_tran) !== String(selectedOrder.no_tran)
        )
      );
      setSelectedOrder(null);
      setOrderDetails([]);
    } catch (err) {
      console.error("Gagal hapus PO:", err);
      setDetailError(
        err instanceof Error ? err.message : "Gagal menghapus PO"
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const statusOptions = useMemo(() => DEFAULT_STATUS_OPTIONS, []);

  const jenisOptions = useMemo(() => {
    const set = new Set<string>(["ADMIN", "MEMBER", "ANGGOTA"]);
    orders.forEach((o) => {
      const j = String(o.jenis || "").trim().toUpperCase();
      if (j) set.add(j);
    });
    return Array.from(set);
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return orders.filter((item) => {
      const itemDate = String(item.tgl || "").slice(0, 10);
      if (startDate && itemDate && itemDate < startDate) return false;
      if (endDate && itemDate && itemDate > endDate) return false;

      if (statusFilter !== "SEMUA") {
        const s = String(item.status || "").trim().toUpperCase();
        if (s !== statusFilter) return false;
      }

      if (jenisFilter !== "SEMUA") {
        const j = String(item.jenis || "").trim().toUpperCase();
        if (j !== jenisFilter) return false;
      }

      if (q) {
        const hay = [
          item.no_tran,
          item.kd_cus,
          getCustomerName(item),
          item.nama_adm,
          item.ket,
          item.status,
          item.jenis,
        ]
          .map((x) => String(x || "").toLowerCase())
          .join(" ");
        if (!hay.includes(q)) return false;
      }

      return true;
    });
  }, [
    orders,
    customerMap,
    startDate,
    endDate,
    statusFilter,
    jenisFilter,
    searchQuery,
  ]);

  const summary = useMemo(() => {
    let totalNilai = 0;
    let dalamProses = 0;
    let prosesKirim = 0;
    filteredOrders.forEach((o) => {
      const val = Number(o.total_po);
      if (Number.isFinite(val)) totalNilai += val;
      const s = String(o.status || "").trim().toUpperCase();
      if (s === "PROSES KIRIM") prosesKirim += 1;
      else dalamProses += 1;
    });
    return {
      totalPo: filteredOrders.length,
      totalNilai,
      dalamProses,
      prosesKirim,
    };
  }, [filteredOrders]);

  const calculatedDetailTotal = useMemo(() => {
    return orderDetails.reduce((sum, row) => {
      const sub = Number(row.subtotal);
      return sum + (Number.isFinite(sub) ? sub : 0);
    }, 0);
  }, [orderDetails]);

  if (!authChecked) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Memeriksa hak akses...
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>PO Pelanggan - Naripo</title>
      </Head>

      <div className="min-h-screen bg-slate-50/70 px-2.5 pt-2.5 pb-24 sm:px-4 sm:py-6">
        <div className="w-full max-w-none space-y-3 sm:space-y-4">
          {/* Header & Filter */}
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-md">
            <div className="flex items-start justify-between gap-2 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 px-3.5 py-3.5 text-white sm:items-center sm:p-5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/20 bg-white/15 sm:h-10 sm:w-10">
                  <FiClipboard className="h-5 w-5 text-white" />
                </div>
                <div className="min-w-0">
                  <h1 className="text-sm font-extrabold leading-tight sm:text-lg">
                    PO Pelanggan
                  </h1>
                  <p className="text-[11px] text-blue-100 leading-snug">
                    Daftar pesanan PO masuk, detail barang &amp; kelola status
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.back()}
                className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold text-blue-100 transition hover:bg-white/25 hover:text-white"
              >
                <FiArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali</span>
              </button>
            </div>

            <div className="p-3 sm:p-5 space-y-3">
              <div className="flex items-center justify-between text-xs font-bold text-slate-700">
                <span className="flex items-center gap-1.5">
                  <FiFilter className="h-3.5 w-3.5 text-blue-600" />
                  Filter PO Pelanggan
                </span>
                <span className="text-[11px] font-medium text-slate-400">
                  {filteredOrders.length} PO • Klik baris untuk detail
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 items-end">
                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Dari Tanggal
                  </label>
                  <div className="relative">
                    <div className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                      <span className="truncate">
                        {formatDDMMYYYY(startDate)}
                      </span>
                      <FiCalendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    </div>
                    <input
                      type="date"
                      value={startDate}
                      onChange={(e) => setStartDate(e.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Sampai Tanggal
                  </label>
                  <div className="relative">
                    <div className="flex w-full items-center justify-between rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800">
                      <span className="truncate">{formatDDMMYYYY(endDate)}</span>
                      <FiCalendar className="h-3.5 w-3.5 shrink-0 text-blue-600" />
                    </div>
                    <input
                      type="date"
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Status
                  </label>
                  <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    <option value="SEMUA">Semua Status</option>
                    {statusOptions.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-[11px] font-bold text-slate-700">
                    Jenis
                  </label>
                  <select
                    value={jenisFilter}
                    onChange={(e) => setJenisFilter(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-2.5 py-2 text-xs font-semibold text-slate-800 focus:border-blue-500 focus:bg-white focus:outline-none"
                  >
                    <option value="SEMUA">Semua Jenis</option>
                    {jenisOptions.map((jn) => (
                      <option key={jn} value={jn}>
                        {jn}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-2 sm:col-span-1">
                  <button
                    type="button"
                    onClick={fetchOrders}
                    disabled={loading}
                    className="w-full rounded-xl bg-blue-600 hover:bg-blue-700 text-white py-2 px-3 text-xs font-bold flex items-center justify-center gap-1.5 transition active:scale-95 disabled:opacity-60"
                  >
                    <FiRefreshCw
                      className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                    />
                    <span>{loading ? "Memuat..." : "Muat Data"}</span>
                  </button>
                </div>
              </div>

              <div className="relative">
                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari No. PO, nama pelanggan, admin, atau catatan..."
                  className="w-full pl-9 pr-9 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs sm:text-sm text-slate-800 focus:bg-white focus:border-blue-500 focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <FiX className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* 4 Kartu KPI */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
            <div className="rounded-xl border border-blue-100 bg-white p-3 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Total PO</span>
                <FiClipboard className="w-4 h-4 text-blue-500" />
              </div>
              <p className="font-mono text-lg font-extrabold text-blue-700 mt-1">
                {summary.totalPo}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Total Nilai</span>
                <FiShoppingBag className="w-4 h-4 text-slate-500" />
              </div>
              <p className="font-mono text-sm sm:text-base font-extrabold text-slate-800 mt-1.5 truncate">
                {formatRupiah(summary.totalNilai)}
              </p>
            </div>

            <div className="rounded-xl border border-orange-200 bg-white p-3 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Order / Ambil / Input</span>
                <FiClock className="w-4 h-4 text-orange-500" />
              </div>
              <p className="font-mono text-lg font-extrabold text-orange-600 mt-1">
                {summary.dalamProses}
              </p>
            </div>

            <div className="rounded-xl border border-emerald-200 bg-white p-3 shadow-xs">
              <div className="flex items-center justify-between text-slate-500 text-[11px] font-semibold">
                <span>Proses Kirim</span>
                <FiTruck className="w-4 h-4 text-emerald-500" />
              </div>
              <p className="font-mono text-lg font-extrabold text-emerald-600 mt-1">
                {summary.prosesKirim}
              </p>
            </div>
          </div>

          {/* Daftar PO */}
          {loading ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm">
              <div className="mx-auto mb-2 h-8 w-8 animate-spin rounded-full border-b-2 border-blue-600" />
              <p className="text-xs sm:text-sm text-slate-500">
                Memuat daftar PO Pelanggan...
              </p>
            </div>
          ) : error ? (
            <div className="rounded-2xl border border-red-100 bg-red-50 p-6 text-center text-red-600">
              <p className="mb-3 text-xs sm:text-sm">{error}</p>
              <button
                type="button"
                onClick={fetchOrders}
                className="rounded-lg bg-red-600 px-4 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
              >
                Coba Lagi
              </button>
            </div>
          ) : filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-slate-100 bg-white p-8 text-center shadow-sm text-slate-500 text-xs sm:text-sm">
              Tidak ada data PO Pelanggan pada filter ini.
            </div>
          ) : (
            <>
              {/* Tampilan HP */}
              <div className="space-y-2.5 md:hidden">
                {filteredOrders.map((order) => (
                  <div
                    key={String(order.no_tran)}
                    onClick={() => openOrderDetail(order)}
                    className={`rounded-xl border p-3 shadow-xs active:scale-[0.99] transition cursor-pointer space-y-2 ${getStatusCardClass(
                      order.status
                    )}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-slate-900 font-mono">
                          PO #{order.no_tran}
                        </p>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          {formatDDMMYYYY(order.tgl)}
                          {order.jam ? ` • ${order.jam}` : ""}
                        </p>
                      </div>
                      <span
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${getStatusBadgeClass(
                          order.status
                        )}`}
                      >
                        {order.status || "PROSES ORDER"}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 text-xs pt-1 border-t border-black/5">
                      <div className="flex items-center gap-1.5 text-slate-800 font-semibold min-w-0">
                        <FiUser className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span className="truncate">{getCustomerName(order)}</span>
                        {order.jenis && (
                          <span className="text-[10px] bg-white/80 text-slate-700 border border-slate-200 px-1.5 py-0.5 rounded shrink-0">
                            {order.jenis}
                          </span>
                        )}
                      </div>
                      <span className="font-mono font-extrabold text-blue-700 shrink-0">
                        {formatRupiah(order.total_po)}
                      </span>
                    </div>

                    {order.ket && (
                      <p className="text-[11px] text-slate-600 line-clamp-1 italic">
                        Catatan: {order.ket}
                      </p>
                    )}

                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span>Admin: {order.nama_adm || "-"}</span>
                      <span className="text-blue-700 font-bold inline-flex items-center gap-1">
                        <FiEye className="w-3.5 h-3.5" /> Detail
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tampilan PC Full Width (blok warna per baris sesuai status) */}
              <div className="hidden md:block overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs">
                    <thead className="bg-slate-100 text-slate-700 border-b border-slate-200">
                      <tr>
                        <th className="px-3 py-3 text-left font-bold">No. PO</th>
                        <th className="px-3 py-3 text-left font-bold">
                          Tanggal / Jam
                        </th>
                        <th className="px-3 py-3 text-left font-bold">
                          Nama Pelanggan
                        </th>
                        <th className="px-3 py-3 text-left font-bold">
                          Catatan
                        </th>
                        <th className="px-3 py-3 text-right font-bold">
                          Total PO
                        </th>
                        <th className="px-3 py-3 text-left font-bold">
                          Status
                        </th>
                        <th className="px-3 py-3 text-left font-bold">Admin</th>
                        <th className="px-3 py-3 text-center font-bold">
                          Jenis
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white">
                      {filteredOrders.map((order) => (
                        <tr
                          key={String(order.no_tran)}
                          onClick={() => openOrderDetail(order)}
                          className={`cursor-pointer transition-colors ${getStatusRowClass(
                            order.status
                          )}`}
                        >
                          <td className="px-3 py-2.5 font-mono font-bold text-slate-900 whitespace-nowrap">
                            #{order.no_tran}
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-700">
                            {formatDDMMYYYY(order.tgl)}
                            {order.jam ? ` ${order.jam}` : ""}
                          </td>
                          <td className="px-3 py-2.5 font-semibold text-slate-900 whitespace-nowrap">
                            {getCustomerName(order)}
                          </td>
                          <td className="px-3 py-2.5 text-slate-600 max-w-[280px] truncate">
                            {order.ket || "-"}
                          </td>
                          <td className="px-3 py-2.5 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                            {formatRupiah(order.total_po)}
                          </td>
                          <td className="px-3 py-2.5 text-left whitespace-nowrap">
                            <span
                              className={`inline-flex text-[10px] font-bold px-2.5 py-1 rounded-full border ${getStatusBadgeClass(
                                order.status
                              )}`}
                            >
                              {order.status || "PROSES ORDER"}
                            </span>
                          </td>
                          <td className="px-3 py-2.5 whitespace-nowrap text-slate-700 font-medium">
                            {order.nama_adm || "-"}
                          </td>
                          <td className="px-3 py-2.5 text-center whitespace-nowrap">
                            <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-white/80 text-slate-700 border border-slate-200/80">
                              {order.jenis || "-"}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Modal Detail & Kelola PO */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header Modal */}
            <div className="bg-slate-900 text-white px-4 py-3 flex items-center justify-between gap-2 print:bg-white print:text-slate-900">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-extrabold font-mono">
                  Detail PO #{selectedOrder.no_tran}
                </h3>
                <p className="text-[11px] text-slate-300 print:text-slate-600">
                  {formatDDMMYYYY(selectedOrder.tgl)}
                  {selectedOrder.jam ? ` • ${selectedOrder.jam}` : ""} | Pelanggan:{" "}
                  <span className="font-bold text-white print:text-slate-900">
                    {getCustomerName(selectedOrder)}
                  </span>{" "}
                  | Admin: {selectedOrder.nama_adm || "-"}
                </p>
              </div>
              <div className="flex items-center gap-1.5 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                  title="Cetak PO"
                >
                  <FiPrinter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedOrder(null)}
                  className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                  title="Tutup"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Modal */}
            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {detailError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                  <FiAlertCircle className="w-4 h-4 shrink-0" />
                  <span>{detailError}</span>
                </div>
              )}

              {actionMsg && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs font-bold text-center">
                  {actionMsg}
                </div>
              )}

              {/* Daftar Barang DETAIL_PO_PLG */}
              <div>
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wide">
                    Daftar Barang ({orderDetails.length} item)
                  </h4>
                  <span className="font-mono text-sm font-extrabold text-blue-700">
                    Total:{" "}
                    {formatRupiah(
                      orderDetails.length > 0
                        ? calculatedDetailTotal
                        : selectedOrder.total_po
                    )}
                  </span>
                </div>

                {loadingDetail ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Memuat detail barang...
                  </div>
                ) : orderDetails.length === 0 ? (
                  <div className="py-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                    Tidak ada baris detail barang untuk PO ini.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="px-2.5 py-2 text-center font-bold">
                            #
                          </th>
                          <th className="px-2.5 py-2 text-left font-bold">
                            Barang
                          </th>
                          <th className="px-2.5 py-2 text-left font-bold">
                            Rasa/Varian
                          </th>
                          <th className="px-2.5 py-2 text-center font-bold">
                            Qty
                          </th>
                          <th className="px-2.5 py-2 text-right font-bold">
                            Harga
                          </th>
                          <th className="px-2.5 py-2 text-right font-bold">
                            Subtotal
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {orderDetails.map((row) => (
                          <tr key={`${row.no_tran}-${row.NO_URUT}`}>
                            <td className="px-2.5 py-2 text-center text-slate-500">
                              {row.NO_URUT}
                            </td>
                            <td className="px-2.5 py-2">
                              <p className="font-bold text-slate-800 leading-tight">
                                {row.nama_br || row.KD_BR}
                              </p>
                              <p className="text-[10px] font-mono text-slate-400">
                                {row.KD_BR}
                                {row.kd ? ` • KD: ${row.kd}` : ""}
                              </p>
                            </td>
                            <td className="px-2.5 py-2 text-slate-600">
                              {row.RASA || "-"}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold whitespace-nowrap">
                              {row.QTY ?? 0} {row.SAT || ""}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono whitespace-nowrap">
                              {formatRupiah(row.harga)}
                            </td>
                            <td className="px-2.5 py-2 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                              {formatRupiah(row.subtotal)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* Form Update Status & Catatan (Sembunyi saat cetak) */}
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 space-y-3 print:hidden">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Ubah Status PO
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
                    >
                      {statusOptions.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Catatan / Keterangan
                    </label>
                    <input
                      type="text"
                      value={editKet}
                      onChange={(e) => setEditKet(e.target.value)}
                      placeholder="Tambahkan catatan admin..."
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-800 focus:border-blue-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleAbortOrder}
                    disabled={isDeleting || isUpdating}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 px-3 py-2 text-xs font-bold transition active:scale-95 disabled:opacity-50"
                  >
                    <FiTrash2 className="w-3.5 h-3.5" />
                    <span>{isDeleting ? "Menghapus..." : "Hapus PO"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleUpdateOrder}
                    disabled={isUpdating || isDeleting}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 text-xs font-bold shadow-sm transition active:scale-95 disabled:opacity-50"
                  >
                    <FiSave className="w-3.5 h-3.5" />
                    <span>
                      {isUpdating ? "Menyimpan..." : "Simpan Status"}
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}