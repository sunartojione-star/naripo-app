"use client";

import React, { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import Head from "next/head";
import Layout from "@/components/Layout";
import {
  FiAlertCircle,
  FiClipboard,
  FiEye,
  FiPrinter,
  FiSave,
  FiTrash2,
  FiUser,
  FiX,
} from "react-icons/fi";
import {
  AccessCheck,
  Chips,
  DateRangeBar,
  EmptyBox,
  ErrorBox,
  ListSkeleton,
  Notice,
  Pager,
  ReportBody,
  ReportHeader,
  SearchBox,
  StatCard,
} from "@/components/ReportParts";
import {
  getToken,
  pickRows,
  REPORT_API_URL,
  requestJson,
  useReport,
  useStaffAccess,
} from "@/hooks/useReport";
import { DateRange, presetRange, rangeLabel } from "@/utils/reportFormat";

const MAX_ROWS = 500;
const PER_PAGE = 50;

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

const STATUS_LABEL: Record<string, string> = {
  "PROSES ORDER": "Order Baru",
  "PROSES PENGAMBILAN": "Pengambilan",
  "PROSES INPUT": "Input",
  "PROSES KIRIM": "Kirim",
};

const statusOf = (status?: string | null) =>
  String(status || "").trim().toUpperCase() || "PROSES ORDER";

/** Server lama tidak punya daftar per periode; pakai 100 PO terakhir. */
async function fetchOrdersByPeriod(range: DateRange, signal: AbortSignal) {
  try {
    const json = await requestJson(
      `/po-note/periode?start_date=${range.dari}&end_date=${range.sampai}&limit=${MAX_ROWS}`,
      { signal }
    );
    return { rows: pickRows(json), cut: MAX_ROWS };
  } catch (err: any) {
    if (err?.status !== 404) throw err;
    const json = await requestJson("/po-note?limit=100", { signal });
    return { rows: pickRows(json), cut: 100 };
  }
}

async function fetchDetails(noTran: string, signal: AbortSignal) {
  const id = encodeURIComponent(noTran);
  try {
    return pickRows(await requestJson(`/po-note/${id}/details`, { signal }));
  } catch (err: any) {
    if (err?.status !== 404) throw err;
    return pickRows(
      await requestJson(`/detail-po-plg?no_tran=${id}`, { signal })
    );
  }
}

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
  const allowed = useStaffAccess(false);
  const [range, setRange] = useState<DateRange>(() => presetRange("hari"));
  const orderReport = useReport<{ rows: PoNoteItem[]; cut: number }>(
    allowed ? `po:${range.dari}:${range.sampai}` : null,
    { load: (signal) => fetchOrdersByPeriod(range, signal) }
  );
  const debts = useReport(allowed ? "/lap-piutang" : null);
  const users = useReport(allowed ? "/users" : null);

  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("SEMUA");
  const [jenisFilter, setJenisFilter] = useState<string>("SEMUA");
  const [page, setPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<PoNoteItem | null>(null);
  const [orderDetails, setOrderDetails] = useState<DetailPoItem[]>([]);
  const [loadingDetail, setLoadingDetail] = useState<boolean>(false);
  const [detailError, setDetailError] = useState<string>("");
  const [actionError, setActionError] = useState<string>("");
  // PO yang sedang dibuka; jawaban server untuk PO lain diabaikan.
  const openRef = useRef<{ id: string; abort: AbortController } | null>(null);
  const isOpen = (order: PoNoteItem) =>
    openRef.current?.id === String(order.no_tran);

  const [editStatus, setEditStatus] = useState<string>("PROSES ORDER");
  const [editKet, setEditKet] = useState<string>("");
  const [isUpdating, setIsUpdating] = useState<boolean>(false);
  const [isDeleting, setIsDeleting] = useState<boolean>(false);
  const [actionMsg, setActionMsg] = useState<string>("");
  const baseUrl = REPORT_API_URL;

  const customerMap = useMemo(() => {
    const map: Record<string, string> = {};
    const add = (rawCode: unknown, rawName: unknown, overwrite: boolean) => {
      const code = normalizeCode(rawCode);
      const name = String(rawName || "").trim();
      if (!code || !name) return;
      for (const key of [code, stripLeadingZeros(code)]) {
        if (overwrite || !map[key]) map[key] = name;
      }
    };
    // Nama dari laporan piutang diutamakan, sisanya dilengkapi data user.
    for (const row of debts.data || []) {
      add(
        row?.kd_cus ?? row?.KD_CUS,
        row?.nama ?? row?.NAMA ?? row?.nama_cus ?? row?.nama_pelanggan,
        true
      );
    }
    for (const u of users.data || []) {
      add(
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
    }
    return map;
  }, [debts.data, users.data]);

  const getCustomerName = useCallback(
    (order: PoNoteItem) => {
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
    },
    [customerMap]
  );

  const closeDetail = useCallback(() => {
    openRef.current?.abort.abort();
    openRef.current = null;
    setSelectedOrder(null);
    setOrderDetails([]);
  }, []);

  const loadDetails = async (order: PoNoteItem) => {
    openRef.current?.abort.abort();
    const current = {
      id: String(order.no_tran),
      abort: new AbortController(),
    };
    openRef.current = current;
    setOrderDetails([]);
    setDetailError("");
    setLoadingDetail(true);
    try {
      const rows = await fetchDetails(current.id, current.abort.signal);
      if (openRef.current === current) setOrderDetails(rows);
    } catch (err: any) {
      if (openRef.current === current) {
        setDetailError(err?.message || "Daftar barang gagal dimuat.");
      }
    } finally {
      if (openRef.current === current) setLoadingDetail(false);
    }
  };

  const openOrderDetail = (order: PoNoteItem) => {
    setSelectedOrder(order);
    setActionMsg("");
    setActionError("");
    setEditStatus(statusOf(order.status));
    setEditKet(String(order.ket || ""));
    void loadDetails(order);
  };

  useEffect(() => {
    if (!selectedOrder) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && closeDetail();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = overflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [selectedOrder, closeDetail]);

  const handleUpdateOrder = async () => {
    if (!selectedOrder || isUpdating || isDeleting) return;
    const token = getToken();
    setIsUpdating(true);
    setActionError("");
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

      orderReport.mutate((prev) => ({
        ...prev,
        rows: prev.rows.map((item) =>
          String(item.no_tran) === String(updated.no_tran) ? updated : item
        ),
      }));
      if (isOpen(updated)) {
        setSelectedOrder(updated);
        setActionMsg("Tersimpan.");
      }
    } catch (err) {
      console.error("Gagal update PO:", err);
      if (isOpen(selectedOrder)) setActionError(
        err instanceof Error ? err.message : "Gagal memperbarui PO"
      );
    } finally {
      setIsUpdating(false);
    }
  };

  const handleAbortOrder = async () => {
    if (!selectedOrder || isUpdating || isDeleting) return;
    const customerName = getCustomerName(selectedOrder);
    const confirmed = window.confirm(
      `Yakin ingin menghapus / membatalkan PO #${selectedOrder.no_tran} (${customerName}) beserta semua detail barangnya?`
    );
    if (!confirmed) return;

    const token = getToken();
    setIsDeleting(true);
    setActionError("");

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

      orderReport.mutate((prev) => ({
        ...prev,
        rows: prev.rows.filter(
          (item) => String(item.no_tran) !== String(selectedOrder.no_tran)
        ),
      }));
      if (isOpen(selectedOrder)) closeDetail();
    } catch (err) {
      console.error("Gagal hapus PO:", err);
      if (isOpen(selectedOrder)) setActionError(
        err instanceof Error ? err.message : "Gagal menghapus PO"
      );
    } finally {
      setIsDeleting(false);
    }
  };

  // Status lain dari server tetap ada di pilihan supaya tidak tertimpa.
  const statusOptions = DEFAULT_STATUS_OPTIONS.includes(
    statusOf(selectedOrder?.status)
  )
    ? DEFAULT_STATUS_OPTIONS
    : [statusOf(selectedOrder?.status), ...DEFAULT_STATUS_OPTIONS];

  const orders = useMemo(
    () =>
      (orderReport.data?.rows || []).filter((item) => {
        const tgl = String(item.tgl || "").slice(0, 10);
        return !tgl || (tgl >= range.dari && tgl <= range.sampai);
      }),
    [orderReport.data, range]
  );

  const jenisOptions = useMemo(() => {
    const set = new Set<string>(["ADMIN", "MEMBER", "ANGGOTA"]);
    orders.forEach((o) => {
      const j = String(o.jenis || "").trim().toUpperCase();
      if (j) set.add(j);
    });
    return Array.from(set);
  }, [orders]);

  const query = useDeferredValue(searchQuery.trim().toLowerCase());
  // Sebelum disaring status, supaya jumlah di tiap tombol status tetap benar.
  const foundOrders = useMemo(
    () =>
      orders.filter((item) => {
        if (
          jenisFilter !== "SEMUA" &&
          String(item.jenis || "").trim().toUpperCase() !== jenisFilter
        ) {
          return false;
        }
        return (
          !query ||
          [
            item.no_tran,
            item.kd_cus,
            getCustomerName(item),
            item.nama_adm,
            item.ket,
            item.status,
            item.jenis,
          ].some((v) => String(v || "").toLowerCase().includes(query))
        );
      }),
    [orders, jenisFilter, query, getCustomerName]
  );

  const statusChips = useMemo(() => {
    const counts = new Map<string, number>(
      DEFAULT_STATUS_OPTIONS.map((s) => [s, 0])
    );
    for (const o of foundOrders) {
      const s = statusOf(o.status);
      counts.set(s, (counts.get(s) || 0) + 1);
    }
    return [
      { id: "SEMUA", label: "Semua", count: foundOrders.length },
      ...Array.from(counts, ([id, count]) => ({
        id,
        label: STATUS_LABEL[id] || id,
        count,
      })),
    ];
  }, [foundOrders]);

  const filteredOrders = useMemo(
    () =>
      foundOrders.filter(
        (o) => statusFilter === "SEMUA" || statusOf(o.status) === statusFilter
      ),
    [foundOrders, statusFilter]
  );

  const totalNilai = useMemo(
    () =>
      filteredOrders.reduce((sum, o) => {
        const val = Number(o.total_po);
        return sum + (Number.isFinite(val) ? val : 0);
      }, 0),
    [filteredOrders]
  );

  useEffect(() => setPage(1), [query, statusFilter, jenisFilter, range]);
  const totalPages = Math.ceil(filteredOrders.length / PER_PAGE) || 1;
  const currentPage = Math.min(page, totalPages);
  const shownOrders = filteredOrders.slice(
    (currentPage - 1) * PER_PAGE,
    currentPage * PER_PAGE
  );
  const ready = orderReport.data !== null;

  const calculatedDetailTotal = useMemo(() => {
    return orderDetails.reduce((sum, row) => {
      const sub = Number(row.subtotal);
      return sum + (Number.isFinite(sub) ? sub : 0);
    }, 0);
  }, [orderDetails]);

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
        <title>PO Pelanggan - Naripo</title>
      </Head>

      {/* Saat rincian terbuka, yang dicetak hanya PO itu */}
      {selectedOrder && (
        <style jsx global>{`
          @media print {
            body {
              overflow: visible !important;
              background: #fff !important;
            }
            header,
            nav,
            footer {
              display: none !important;
            }
          }
        `}</style>
      )}
      <div
        className={`min-h-screen bg-slate-50/70 px-2.5 pt-2.5 pb-24 sm:px-4 sm:py-6 ${
          selectedOrder ? "print:hidden" : ""
        }`}
      >
        <div className="w-full max-w-none space-y-3 sm:space-y-4">
          <div className="overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-md">
            <ReportHeader
              icon={<FiClipboard className="h-5 w-5" />}
              title="PO Pelanggan"
              subtitle={`Pesanan masuk ${rangeLabel(range)}`}
              busy={orderReport.busy}
              onReload={orderReport.reload}
            />
            <div className="space-y-3 p-3 sm:p-5">
              <DateRangeBar
                range={range}
                onApply={setRange}
                onReload={orderReport.reload}
                busy={orderReport.busy}
              />
              <div className="grid grid-cols-2 gap-2 sm:gap-3">
                <StatCard
                  label="Jumlah PO"
                  value={ready ? filteredOrders.length : "-"}
                  tone="blue"
                />
                <StatCard
                  label="Total Nilai PO"
                  value={ready ? formatRupiah(totalNilai) : "-"}
                />
              </div>
              <div className="flex gap-2">
                <SearchBox
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Cari no. PO, pelanggan, atau admin"
                />
                <select
                  value={jenisFilter}
                  onChange={(e) => setJenisFilter(e.target.value)}
                  aria-label="Jenis pelanggan"
                  className="w-32 shrink-0 rounded-xl border border-slate-300 bg-slate-50 px-2 text-xs font-semibold text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="SEMUA">Semua jenis</option>
                  {jenisOptions.map((jn) => (
                    <option key={jn} value={jn}>
                      {jn}
                    </option>
                  ))}
                </select>
              </div>
              {ready && (
                <Chips
                  options={statusChips}
                  value={statusFilter}
                  onChange={setStatusFilter}
                />
              )}
            </div>
          </div>

          <ReportBody report={orderReport}>
            {() => (
            <>
              {(orderReport.data?.rows.length || 0) >=
                (orderReport.data?.cut || MAX_ROWS) && (
                <Notice>
                  Hanya {orderReport.data?.cut} PO yang bisa ditampilkan
                  sekaligus. Persempit tanggal supaya semua PO terlihat.
                </Notice>
              )}
              {filteredOrders.length === 0 ? (
                <EmptyBox>
                  {orders.length === 0
                    ? `Belum ada PO pada ${rangeLabel(range)}.`
                    : "Tidak ada PO yang cocok dengan pilihan ini."}
                </EmptyBox>
              ) : (
              <>
              {/* Tampilan HP */}
              <div className="space-y-2.5 md:hidden">
                {shownOrders.map((order) => (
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
                        {STATUS_LABEL[statusOf(order.status)] || order.status}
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
                      {shownOrders.map((order) => (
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
                              {STATUS_LABEL[statusOf(order.status)] || order.status}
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
              <Pager
                page={currentPage}
                totalPages={totalPages}
                onPage={setPage}
                info={`${filteredOrders.length} PO`}
              />
              </>
              )}
            </>
            )}
          </ReportBody>
        </div>
      </div>

      {/* Modal Detail & Kelola PO */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4 print:static print:block print:bg-transparent print:p-0"
          onClick={closeDetail}
        >
          <div
            className="bg-white w-full sm:max-w-3xl rounded-t-3xl sm:rounded-2xl shadow-2xl overflow-hidden max-h-[92dvh] flex flex-col print:block print:max-h-none print:max-w-none print:overflow-visible print:shadow-none"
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
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                  title="Cetak PO"
                >
                  <FiPrinter className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={closeDetail}
                  className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 hover:bg-white/20 text-white transition"
                  title="Tutup"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Body Modal */}
            <div className="p-4 overflow-y-auto flex-1 space-y-4 print:overflow-visible">
              {actionError && (
                <div className="p-2.5 rounded-xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-1.5">
                  <FiAlertCircle className="w-4 h-4 shrink-0" />
                  <span>{actionError}</span>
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
                    Daftar Barang{loadingDetail || detailError ? "" : ` (${orderDetails.length})`}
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
                  <ListSkeleton rows={3} />
                ) : detailError ? (
                  <ErrorBox
                    message={detailError}
                    onRetry={() => void loadDetails(selectedOrder)}
                  />
                ) : orderDetails.length === 0 ? (
                  <div className="py-6 text-center rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-500">
                    PO ini tidak punya daftar barang.
                  </div>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full text-xs border-collapse">
                      <thead className="bg-slate-100 text-slate-700">
                        <tr>
                          <th className="hidden sm:table-cell px-2.5 py-2 text-center font-bold">
                            #
                          </th>
                          <th className="px-2.5 py-2 text-left font-bold">
                            Barang
                          </th>
                          <th className="hidden sm:table-cell px-2.5 py-2 text-left font-bold">
                            Rasa/Varian
                          </th>
                          <th className="px-2.5 py-2 text-center font-bold">
                            Qty
                          </th>
                          <th className="hidden sm:table-cell px-2.5 py-2 text-right font-bold">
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
                            <td className="hidden sm:table-cell px-2.5 py-2 text-center text-slate-500">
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
                              <p className="text-[11px] text-slate-600 sm:hidden">
                                {row.RASA ? `${row.RASA} • ` : ""}@{" "}
                                {formatRupiah(row.harga)}
                              </p>
                            </td>
                            <td className="hidden sm:table-cell px-2.5 py-2 text-slate-600">
                              {row.RASA || "-"}
                            </td>
                            <td className="px-2.5 py-2 text-center font-mono font-bold whitespace-nowrap">
                              {row.QTY ?? 0} {row.SAT || ""}
                            </td>
                            <td className="hidden sm:table-cell px-2.5 py-2 text-right font-mono whitespace-nowrap">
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
                      Status PO
                    </label>
                    <select
                      value={editStatus}
                      onChange={(e) => setEditStatus(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-blue-500 focus:outline-none"
                    >
                      {statusOptions.map((st) => (
                        <option key={st} value={st}>
                          {STATUS_LABEL[st] || st}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-[11px] font-bold text-slate-700 mb-1">
                      Catatan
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
                      {isUpdating ? "Menyimpan..." : "Simpan"}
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