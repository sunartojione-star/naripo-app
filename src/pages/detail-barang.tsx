"use client";

import { useDeferredValue, useState, useEffect, useMemo, useRef } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Layout from "@/components/Layout";
import {
  FiSearch,
  FiPackage,
  FiLock,
  FiArrowLeft,
  FiX,
  FiRefreshCw,
  FiAlertCircle,
  FiChevronDown,
  FiCheck,
  FiDollarSign,
  FiBox,
  FiLayers,
} from "react-icons/fi";
import { ErrorBox, ListSkeleton, Notice, useGoBack } from "@/components/ReportParts";
import { BarangAktif, isRecordActive, useBarangAktif } from "@/hooks/useBarangAktif";
import { useReport } from "@/hooks/useReport";

const BATCH_SIZE = 20;
const PAGE_JUMP_STEP = 8;

function formatRupiah(val: string | number | undefined | null): string {
  const num = Number(val ?? 0);
  if (!Number.isFinite(num)) return "Rp 0";
  return `Rp ${Math.round(num).toLocaleString("id-ID")}`;
}

function formatDateDDMMYYYY(val: string | undefined | null): string {
  if (!val) return "-";
  const str = String(val).trim();
  if (!str) return "-";
  const datePart = str.split(" ")[0].split("T")[0];
  const parts = datePart.split("-");
  if (parts.length === 3 && parts[0].length === 4) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  const d = new Date(str);
  if (Number.isNaN(d.getTime())) return str;
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

// Murni mengambil field hpp (bukan hpp_akhir / hpp_terakhir / hpp_beli)
function getBarangHpp(item: BarangAktif): number {
  const raw = item.hpp ?? 0;
  const num = typeof raw === "string" ? parseFloat(raw) : Number(raw);
  return Number.isFinite(num) ? num : 0;
}

// Sama persis dengan query VB: (hpp * stok_akhir) dengan stok_akhir <> 0
function getStockValueRp(item: BarangAktif): number {
  const stok = Number(item.stok_akhir ?? 0);
  const hpp = getBarangHpp(item);
  if (!Number.isFinite(stok) || !Number.isFinite(hpp) || stok === 0) {
    return 0;
  }
  return stok * hpp;
}

function getKetBadgeClass(ketRaw: string): string {
  const k = ketRaw.trim().toUpperCase();
  if (k.includes("NAIK")) {
    return "bg-amber-100 text-amber-800 border border-amber-200";
  }
  if (k.includes("TURUN")) {
    return "bg-emerald-100 text-emerald-700 border border-emerald-200";
  }
  return "bg-slate-100 text-slate-700 border border-slate-200";
}

export default function DetailBarangPage() {
  const router = useRouter();
  const [authChecked, setAuthChecked] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  const { items, complete, busy, error, failedPages, reload } =
    useBarangAktif(isAdmin);
  const suppliers = useReport(isAdmin ? "/lap-hutang" : null);
  const supplierNames = useMemo(() => {
    const map: Record<string, string> = {};
    for (const row of suppliers.data || []) {
      if (!isRecordActive(row || {})) continue;
      const kd = String(row?.kd_sp ?? "").trim().toUpperCase();
      const nm = String(row?.nama ?? "").trim();
      if (kd && nm) map[kd] = nm;
    }
    return map;
  }, [suppliers.data]);
  const goBack = useGoBack();
  const routerRef = useRef(router);
  routerRef.current = router;

  const [search, setSearch] = useState("");
  const [selectedSupplier, setSelectedSupplier] = useState("");
  const [supplierQuery, setSupplierQuery] = useState("");
  const [supplierOpen, setSupplierOpen] = useState(false);
  const [supplierHighlight, setSupplierHighlight] = useState(0);

  const [filterMode, setFilterMode] = useState<
    "ALL" | "STOK_ADA" | "STOK_MENIPIS" | "STOK_HABIS" | "NAIK"
  >("ALL");
  const [visibleCount, setVisibleCount] = useState(BATCH_SIZE);
  const [selectedItem, setSelectedItem] = useState<BarangAktif | null>(null);

  // HP memakai gulir halaman, PC memakai gulir di dalam kotak tabel.
  const loadMoreRef = useRef<HTMLDivElement | null>(null);
  const tableBoxRef = useRef<HTMLDivElement | null>(null);
  const tableEndRef = useRef<HTMLTableRowElement | null>(null);
  const supplierBoxRef = useRef<HTMLDivElement | null>(null);
  const supplierOptionRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");
  const baseHost = apiUrl.replace(/\/api$/, "");

  const getImageUrl = (gambar: string | null | undefined): string | null => {
    if (!gambar) return null;
    const clean = String(gambar).trim();
    if (!clean || clean === "default.png" || clean === "-") return null;
    if (
      clean.startsWith("http://") ||
      clean.startsWith("https://") ||
      clean.startsWith("data:")
    ) {
      return clean;
    }
    if (clean.startsWith("/")) return `${baseHost}${clean}`;
    return `${baseHost}/uploads/${encodeURIComponent(clean)}`;
  };

  const getSupplierNameOnly = (kdSp?: string): string => {
    const code = String(kdSp ?? "").trim().toUpperCase();
    if (!code || code === "-") return "-";
    return supplierNames[code] || code;
  };

  useEffect(() => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      routerRef.current.replace("/login");
      return;
    }

    let adminAllowed = false;
    try {
      const savedUserStr = localStorage.getItem("user");
      if (savedUserStr) {
        const savedUser = JSON.parse(savedUserStr);
        const roleRaw = String(
          savedUser?.role || savedUser?.Hak || savedUser?.level_user || ""
        )
          .trim()
          .toLowerCase();

        if (roleRaw === "karyawan") {
          routerRef.current.replace("/opname");
          return;
        }

        adminAllowed =
          roleRaw === "admin" ||
          roleRaw === "pengurus" ||
          roleRaw === "super admin" ||
          roleRaw === "superadmin" ||
          roleRaw === "kasir" ||
          Number(savedUser?.level_user) === 1 ||
          savedUser?.is_admin === true ||
          savedUser?.is_admin === 1;
      }
    } catch (err) {
      console.error("Gagal membaca data user:", err);
    }

    setIsAdmin(adminAllowed);
    setAuthChecked(true);
  }, []);

  // Tutup dropdown supplier saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        supplierBoxRef.current &&
        !supplierBoxRef.current.contains(e.target as Node)
      ) {
        setSupplierOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const supplierOptions = useMemo(() => {
    const hasActiveSupplierMap = Object.keys(supplierNames).length > 0;
    const counts = new Map<string, number>();

    for (const item of items) {
      const sup = String(item.kd_sp ?? "").trim().toUpperCase();
      if (!sup || sup === "-") continue;
      if (hasActiveSupplierMap && !supplierNames[sup]) continue;
      counts.set(sup, (counts.get(sup) ?? 0) + 1);
    }

    return Array.from(counts.entries())
      .map(([code, count]) => ({
        code,
        name: supplierNames[code] || code,
        count,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [items, supplierNames]);

  const comboboxSuppliers = useMemo(() => {
    const q = supplierQuery.trim().toUpperCase();
    const matched = supplierOptions
      .filter(
        ({ code, name }) =>
          !q || code.includes(q) || name.toUpperCase().includes(q)
      )
      .map(({ code, name, count }) => ({
        value: code,
        label: name,
        count,
      }));

    if (!q) {
      return [
        {
          value: "",
          label: `Semua Supplier (${supplierOptions.length})`,
          count: items.length,
        },
        ...matched,
      ];
    }

    return matched;
  }, [supplierOptions, supplierQuery, items.length]);

  useEffect(() => {
    setSupplierHighlight(0);
  }, [supplierQuery, supplierOpen]);

  useEffect(() => {
    if (!supplierOpen) return;
    const el = supplierOptionRefs.current[supplierHighlight];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [supplierHighlight, supplierOpen]);

  const handleSelectSupplier = (supValue: string) => {
    setSelectedSupplier(supValue);
    if (!supValue) {
      setSupplierQuery("");
    } else {
      setSupplierQuery(supplierNames[supValue] || supValue);
    }
    setSupplierOpen(false);
  };

  const handleClearSupplier = () => {
    setSelectedSupplier("");
    setSupplierQuery("");
    setSupplierOpen(false);
  };

  const handleSupplierKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!supplierOpen) {
      if (
        e.key === "ArrowDown" ||
        e.key === "ArrowUp" ||
        e.key === "PageDown" ||
        e.key === "PageUp"
      ) {
        e.preventDefault();
        setSupplierOpen(true);
      }
      return;
    }

    const total = comboboxSuppliers.length;
    if (total === 0) {
      if (e.key === "Escape") setSupplierOpen(false);
      return;
    }

    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSupplierHighlight((prev) => Math.min(total - 1, prev + 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSupplierHighlight((prev) => Math.max(0, prev - 1));
    } else if (e.key === "PageDown") {
      e.preventDefault();
      setSupplierHighlight((prev) => Math.min(total - 1, prev + PAGE_JUMP_STEP));
    } else if (e.key === "PageUp") {
      e.preventDefault();
      setSupplierHighlight((prev) => Math.max(0, prev - PAGE_JUMP_STEP));
    } else if (e.key === "Home") {
      e.preventDefault();
      setSupplierHighlight(0);
    } else if (e.key === "End") {
      e.preventDefault();
      setSupplierHighlight(total - 1);
    } else if (e.key === "Enter") {
      e.preventDefault();
      const chosen = comboboxSuppliers[supplierHighlight];
      if (chosen) {
        handleSelectSupplier(chosen.value);
      }
    } else if (e.key === "Escape") {
      e.preventDefault();
      setSupplierOpen(false);
    }
  };

  // Teks pencarian disiapkan sekali agar mengetik tetap lancar.
  const searchable = useMemo(
    () =>
      items.map((item) => {
        const sup = String(item.kd_sp ?? "").trim().toUpperCase();
        const ket = String(item.Ket ?? item.ket ?? "").toUpperCase();
        return {
          item,
          sup,
          ket,
          stok: Number(item.stok_akhir ?? 0),
          text: [
            item.nama,
            item.Barcode ?? item.barcode,
            sup,
            supplierNames[sup],
            item.kd_br ?? item.kd,
            ket,
          ]
            .map((v) => String(v ?? "").toLowerCase())
            .join("\n"),
        };
      }),
    [items, supplierNames]
  );
  const query = useDeferredValue(search.trim().toLowerCase());

  const filteredItems = useMemo(
    () =>
      searchable
        .filter(({ sup, ket, stok, text }) => {
          if (selectedSupplier && sup !== selectedSupplier) return false;
          if (filterMode === "STOK_ADA" && stok <= 0) return false;
          if (filterMode === "STOK_MENIPIS" && stok > 5) return false;
          if (filterMode === "STOK_HABIS" && stok > 0) return false;
          if (filterMode === "NAIK" && !ket.includes("NAIK")) return false;
          return !query || text.includes(query);
        })
        .map(({ item }) => item),
    [searchable, query, selectedSupplier, filterMode]
  );

  const stockSummary = useMemo(() => {
    let totalQtyStok = 0;
    let totalNilaiHpp = 0;
    let totalStokHabis = 0;

    for (const item of filteredItems) {
      const stok = Number(item.stok_akhir ?? 0);
      if (Number.isFinite(stok)) totalQtyStok += stok;
      if (!(stok > 0)) totalStokHabis += 1;
      totalNilaiHpp += getStockValueRp(item);
    }

    return {
      totalBarang: filteredItems.length,
      totalQtyStok,
      totalNilaiHpp,
      totalStokHabis,
    };
  }, [filteredItems]);

  useEffect(() => {
    setVisibleCount(BATCH_SIZE);
  }, [query, selectedSupplier, filterMode]);

  const visibleItems = useMemo(
    () => filteredItems.slice(0, visibleCount),
    [filteredItems, visibleCount]
  );

  const hasMore = visibleCount < filteredItems.length;

  const total = filteredItems.length;
  useEffect(() => {
    if (!hasMore) return;
    const more = (entries: IntersectionObserverEntry[]) => {
      if (entries.some((e) => e.isIntersecting)) {
        setVisibleCount((prev) => Math.min(prev + BATCH_SIZE, total));
      }
    };
    // visibleCount ikut di deps: pengamat dipasang ulang tiap penambahan, jadi
    // tetap berlanjut walau penandanya tidak sempat keluar dari layar.
    const page = new IntersectionObserver(more, { rootMargin: "300px" });
    const table = new IntersectionObserver(more, {
      root: tableBoxRef.current,
      rootMargin: "300px",
    });
    if (loadMoreRef.current) page.observe(loadMoreRef.current);
    if (tableEndRef.current) table.observe(tableEndRef.current);
    return () => {
      page.disconnect();
      table.disconnect();
    };
  }, [hasMore, total, visibleCount]);

  const summaryText = (text: string) =>
    complete ? text : busy ? "Menghitung..." : "-";

  if (!authChecked) {
    return (
      <Layout>
        <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
          Memeriksa hak akses...
        </div>
      </Layout>
    );
  }

  if (!isAdmin) {
    return (
      <Layout>
        <Head>
          <title>Akses Ditolak - Detail Barang</title>
        </Head>
        <div className="max-w-md mx-auto mt-16 px-4">
          <div className="bg-white rounded-2xl border border-red-200 shadow-sm p-6 text-center space-y-4">
            <div className="w-14 h-14 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
              <FiLock className="w-7 h-7" />
            </div>
            <h1 className="text-lg font-bold text-slate-800">
              Akses Khusus Admin &amp; Pengurus
            </h1>
            <p className="text-xs text-slate-600 leading-relaxed">
              Halaman Detail Barang berisi informasi HPP dan stok internal yang hanya dapat diakses oleh akun Admin atau Pengurus.
            </p>
            <Link
              href="/products"
              className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition"
            >
              <FiArrowLeft className="w-4 h-4" /> Kembali ke Daftar Produk
            </Link>
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Detail Barang (Admin) - Naripo</title>
      </Head>

      <div className="w-full max-w-none bg-slate-50/70 px-2.5 sm:px-4 py-3 sm:py-5 min-h-screen pb-24 text-xs space-y-3">
        {/* Header Gradien Biru + Pencarian */}
        <div className="overflow-hidden bg-white border border-slate-100 rounded-2xl shadow-md">
          <div className="flex items-start justify-between gap-2 bg-gradient-to-r from-blue-600 via-blue-700 to-indigo-800 px-3.5 py-3.5 text-white sm:items-center sm:px-5 sm:py-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl border border-white/20 bg-white/15 flex items-center justify-center shrink-0">
                <FiPackage className="w-5 h-5 text-white" />
              </div>
              <div className="min-w-0">
                <h1 className="font-extrabold text-sm sm:text-lg leading-tight">
                  Detail Barang Aktif
                </h1>
                <p className="text-[11px] text-blue-100 truncate">
                  {complete
                    ? `${items.length.toLocaleString("id-ID")} barang${busy ? " • memperbarui..." : ""}`
                    : busy
                    ? items.length
                      ? `${items.length.toLocaleString("id-ID")} barang termuat, mengambil sisanya...`
                      : "Memuat barang..."
                    : "Data belum lengkap"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={reload}
                disabled={busy}
                aria-label="Muat ulang"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-white font-semibold text-[11px] transition active:scale-95 disabled:opacity-50"
              >
                <FiRefreshCw
                  className={`w-3.5 h-3.5 ${
                    busy ? "animate-spin" : ""
                  }`}
                />
                <span className="hidden sm:inline">Muat Ulang</span>
              </button>
              <button
                type="button"
                onClick={goBack}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-white/15 hover:bg-white/25 text-blue-50 hover:text-white font-semibold text-[11px] transition active:scale-95"
              >
                <FiArrowLeft className="w-3.5 h-3.5" />
                <span>Kembali</span>
              </button>
            </div>
          </div>

          <div className="p-3 sm:p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row gap-2">
              {/* Pencarian Barang */}
              <div className="relative flex-1">
                <FiSearch className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                  }}
                  placeholder="Cari nama barang, barcode, atau supplier"
                  className="w-full pl-9 pr-3 py-2 text-xs text-slate-800 bg-slate-50 border border-slate-300 rounded-xl focus:bg-white focus:border-blue-500 focus:outline-none"
                />
              </div>

              {/* Combobox Pencarian Supplier (ketik + PgUp/PgDn/Panah) */}
              <div ref={supplierBoxRef} className="relative sm:w-80">
                <div className="relative flex items-center">
                  <FiSearch className="w-3.5 h-3.5 text-blue-600 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={supplierQuery}
                    onFocus={() => setSupplierOpen(true)}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase();
                      setSupplierQuery(val);
                      if (!val) setSelectedSupplier("");
                      setSupplierOpen(true);
                    }}
                    onKeyDown={handleSupplierKeyDown}
                    placeholder={`Pilih / ketik nama supplier (${supplierOptions.length})`}
                    aria-label="Cari Supplier"
                    className={`w-full pl-8 pr-14 py-2 text-xs rounded-xl border focus:outline-none font-semibold transition ${
                      selectedSupplier
                        ? "bg-blue-50/70 border-blue-400 text-blue-900"
                        : "bg-slate-50 border-slate-300 text-slate-800 focus:bg-white focus:border-blue-500"
                    }`}
                  />
                  <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
                    {(supplierQuery || selectedSupplier) && (
                      <button
                        type="button"
                        onClick={handleClearSupplier}
                        title="Reset Supplier"
                        className="p-1 text-slate-400 hover:text-red-600 rounded"
                      >
                        <FiX className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSupplierOpen((prev) => !prev)}
                      title="Buka daftar supplier"
                      className="p-1 text-slate-500 hover:text-slate-800 rounded"
                    >
                      <FiChevronDown
                        className={`w-3.5 h-3.5 transition-transform ${
                          supplierOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </div>
                </div>

                {supplierOpen && (
                  <div className="absolute left-0 right-0 mt-1.5 bg-white border border-slate-200 rounded-xl shadow-xl z-40 overflow-hidden">
                    <div className="px-3 py-1.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-[10px] text-slate-500">
                      <span>{comboboxSuppliers.length} pilihan</span>
                      <span className="hidden sm:inline font-mono">
                        ↑↓ / PgUp PgDn / Enter
                      </span>
                    </div>

                    <div className="max-h-64 overflow-y-auto divide-y divide-slate-100">
                      {comboboxSuppliers.length === 0 ? (
                        <div className="px-3 py-4 text-center text-slate-400 text-xs">
                          Supplier &quot;{supplierQuery}&quot; tidak ditemukan
                        </div>
                      ) : (
                        comboboxSuppliers.map((opt, idx) => {
                          const isHighlighted = idx === supplierHighlight;
                          const isSelected = selectedSupplier === opt.value;
                          return (
                            <button
                              key={opt.value || "__ALL__"}
                              ref={(el) => {
                                supplierOptionRefs.current[idx] = el;
                              }}
                              type="button"
                              onMouseEnter={() => setSupplierHighlight(idx)}
                              onClick={() => handleSelectSupplier(opt.value)}
                              className={`w-full px-3 py-2 text-left flex items-center justify-between gap-2 text-xs transition ${
                                isHighlighted
                                  ? "bg-blue-600 text-white"
                                  : isSelected
                                  ? "bg-blue-50 text-blue-800 font-bold"
                                  : "text-slate-700 hover:bg-slate-50"
                              }`}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <FiCheck
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isSelected ? "opacity-100" : "opacity-0"
                                  }`}
                                />
                                <span className="truncate font-semibold">
                                  {opt.label}
                                </span>
                              </div>
                              <span
                                className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono shrink-0 ${
                                  isHighlighted
                                    ? "bg-blue-500 text-white"
                                    : "bg-slate-100 text-slate-600"
                                }`}
                              >
                                {opt.count}
                              </span>
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Filter Tab Status */}
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: "ALL", label: "Semua" },
                  { id: "STOK_ADA", label: "Stok ada" },
                  { id: "STOK_MENIPIS", label: "Stok 5 ke bawah" },
                  { id: "STOK_HABIS", label: "Stok habis" },
                  { id: "NAIK", label: "Harga naik" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => {
                    setFilterMode(tab.id);
                  }}
                  className={`h-9 px-3 rounded-full font-bold text-[11px] whitespace-nowrap border transition ${
                    filterMode === tab.id
                      ? "bg-blue-600 text-white border-blue-600"
                      : "bg-slate-100 text-slate-700 border-slate-200 hover:bg-slate-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              {selectedSupplier && (
                <button
                  type="button"
                  onClick={handleClearSupplier}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold text-[11px] whitespace-nowrap bg-blue-50 text-blue-700 border border-blue-200 hover:bg-blue-100 max-w-[220px]"
                >
                  <span className="truncate">
                    {getSupplierNameOnly(selectedSupplier)}
                  </span>
                  <FiX className="w-3 h-3 shrink-0" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* 4 Kartu KPI Ringkasan Stok & Nilai Rupiah */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2 sm:gap-3">
          <div className="bg-white rounded-2xl border border-blue-100 p-3 shadow-xs flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                Jumlah Barang
              </div>
              <div className="font-mono text-base sm:text-lg font-extrabold text-blue-700 mt-0.5">
                {summaryText(stockSummary.totalBarang.toLocaleString("id-ID"))}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center shrink-0">
              <FiBox className="w-4 h-4" />
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-indigo-100 p-3 shadow-xs flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                Total Stok
              </div>
              <div className="font-mono text-base sm:text-lg font-extrabold text-indigo-700 mt-0.5">
                {summaryText(stockSummary.totalQtyStok.toLocaleString("id-ID"))}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
              <FiLayers className="w-4 h-4" />
            </div>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-emerald-50/80 rounded-2xl border border-emerald-200 p-3 shadow-xs flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[11px] font-bold text-emerald-700">
                Nilai Stok (stok × HPP)
              </div>
              <div className="font-mono text-base sm:text-lg font-extrabold text-emerald-700 mt-0.5 truncate">
                {summaryText(formatRupiah(stockSummary.totalNilaiHpp))}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <FiDollarSign className="w-4 h-4" />
            </div>
          </div>

          <div className="col-span-2 lg:col-span-1 bg-white rounded-2xl border border-rose-100 p-3 shadow-xs flex items-center justify-between gap-2">
            <div>
              <div className="text-[11px] font-semibold text-slate-500">
                Barang Stok Habis
              </div>
              <div className="font-mono text-base sm:text-lg font-extrabold text-rose-600 mt-0.5">
                {summaryText(stockSummary.totalStokHabis.toLocaleString("id-ID"))}
              </div>
            </div>
            <div className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <FiAlertCircle className="w-4 h-4" />
            </div>
          </div>
        </div>

        {error && items.length > 0 && (
          <Notice onRetry={reload}>{error}</Notice>
        )}
        {failedPages > 0 && (
          <Notice onRetry={reload}>
            Sebagian barang gagal dimuat, jadi daftar dan total belum lengkap.
          </Notice>
        )}

        {items.length === 0 && error ? (
          <ErrorBox message={error} onRetry={reload} />
        ) : items.length === 0 && busy ? (
          <ListSkeleton />
        ) : visibleItems.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-slate-500 shadow-xs">
            {complete || !busy
              ? "Tidak ada barang yang cocok."
              : "Belum ketemu, masih mengambil sisa barang..."}
          </div>
        ) : (
          <>
            {/* Tampilan Tabel untuk PC / Tablet dengan Header Sticky */}
            <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
              <div ref={tableBoxRef} className="overflow-auto max-h-[70vh]">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 z-10 bg-slate-100 text-slate-700 shadow-xs">
                    <tr className="border-b border-slate-300 font-bold">
                      <th className="p-2.5 w-12 text-center bg-slate-100">
                        Foto
                      </th>
                      <th className="p-2.5 min-w-[210px] bg-slate-100">
                        Nama Barang &amp; Barcode
                      </th>
                      <th className="p-2.5 min-w-[150px] bg-slate-100">
                        Supplier
                      </th>
                      <th className="p-2.5 text-center bg-slate-100">Sat</th>
                      <th className="p-2.5 text-center bg-slate-100">Stok</th>
                      <th className="p-2.5 text-right bg-slate-100">HPP</th>
                      <th className="p-2.5 text-right bg-slate-100">
                        HPP Beli
                      </th>
                      <th className="p-2.5 text-right bg-slate-100">
                        Harga Anggota
                      </th>
                      <th className="p-2.5 text-right bg-slate-100">
                        Harga Boman
                      </th>
                      <th className="p-2.5 text-right bg-emerald-50 text-emerald-800 whitespace-nowrap">
                        Nilai Stok
                      </th>
                      <th className="p-2.5 text-center bg-slate-100">Ket</th>
                      <th className="p-2.5 text-center bg-slate-100 whitespace-nowrap">
                        Tgl Beli
                      </th>
                      <th className="p-2.5 text-center bg-slate-100 whitespace-nowrap">
                        Tgl Jual
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {visibleItems.map((item, idx) => {
                      const imgUrl = getImageUrl(item.gambar);
                      const stok = Number(item.stok_akhir ?? 0);
                      const hppDipakai = getBarangHpp(item);
                      const nilaiStok = getStockValueRp(item);
                      const ket = String(item.Ket ?? item.ket ?? "-").trim();
                      const barcode = String(
                        item.Barcode ?? item.barcode ?? "-"
                      ).trim();
                      const supDisplay = getSupplierNameOnly(item.kd_sp);
                      return (
                        <tr
                          key={`${item.kd_br || item.nama}-${idx}`}
                          onClick={() => setSelectedItem(item)}
                          className="hover:bg-blue-50/60 cursor-pointer transition"
                        >
                          <td className="p-2 text-center">
                            {imgUrl ? (
                              <img
                                src={imgUrl}
                                alt={item.nama}
                                loading="lazy"
                                className="w-10 h-10 object-cover rounded-lg border border-slate-200 mx-auto"
                                onError={(e) => {
                                  (
                                    e.currentTarget as HTMLImageElement
                                  ).style.display = "none";
                                }}
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center mx-auto">
                                <FiPackage className="w-4 h-4" />
                              </div>
                            )}
                          </td>
                          <td className="p-2.5">
                            <div className="font-bold text-slate-800">
                              {item.nama}
                            </div>
                            <div className="text-[11px] text-slate-500 font-mono">
                              Barcode: {barcode || "-"}
                            </div>
                          </td>
                          <td
                            className="p-2.5 font-semibold text-slate-700 max-w-[190px] truncate"
                            title={supDisplay}
                          >
                            {supDisplay}
                          </td>
                          <td className="p-2.5 text-center uppercase text-slate-600">
                            {item.satuan || "-"}
                          </td>
                          <td className="p-2.5 text-center">
                            <span
                              className={`px-2 py-0.5 rounded-full font-bold font-mono text-[11px] ${
                                stok > 5
                                  ? "bg-emerald-100 text-emerald-700"
                                  : stok > 0
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-red-100 text-red-700"
                              }`}
                            >
                              {stok}
                            </span>
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-slate-800 whitespace-nowrap">
                            {formatRupiah(hppDipakai)}
                          </td>
                          <td className="p-2.5 text-right font-mono text-slate-600 whitespace-nowrap">
                            {formatRupiah(item.hpp_beli)}
                          </td>
                          <td className="p-2.5 text-right font-mono font-bold text-blue-700 whitespace-nowrap">
                            {formatRupiah(item.h_anggota)}
                          </td>
                          <td className="p-2.5 text-right font-mono text-slate-700 whitespace-nowrap">
                            {formatRupiah(item.h_boman)}
                          </td>
                          <td className="p-2.5 text-right font-mono font-extrabold text-emerald-700 bg-emerald-50/40 whitespace-nowrap">
                            {formatRupiah(nilaiStok)}
                          </td>
                          <td className="p-2.5 text-center">
                            {ket && ket !== "-" ? (
                              <span
                                className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${getKetBadgeClass(
                                  ket
                                )}`}
                              >
                                {ket}
                              </span>
                            ) : (
                              "-"
                            )}
                          </td>
                          <td className="p-2.5 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {formatDateDDMMYYYY(item.tgl_beli)}
                          </td>
                          <td className="p-2.5 text-center font-mono text-[11px] text-slate-600 whitespace-nowrap">
                            {formatDateDDMMYYYY(item.tgl_jual)}
                          </td>
                        </tr>
                      );
                    })}
                    {hasMore && (
                      <tr ref={tableEndRef}>
                        <td
                          colSpan={13}
                          className="p-3 text-center text-slate-500"
                        >
                          Memuat barang berikutnya...
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Tampilan Kartu Ringkas untuk HP */}
            <div className="md:hidden space-y-2">
              {visibleItems.map((item, idx) => {
                const imgUrl = getImageUrl(item.gambar);
                const stok = Number(item.stok_akhir ?? 0);
                const hppDipakai = getBarangHpp(item);
                const nilaiStok = getStockValueRp(item);
                const ket = String(item.Ket ?? item.ket ?? "").trim();
                const barcode = String(
                  item.Barcode ?? item.barcode ?? "-"
                ).trim();

                return (
                  <button
                    key={`${item.kd_br || item.nama}-m-${idx}`}
                    type="button"
                    onClick={() => setSelectedItem(item)}
                    className="w-full text-left bg-white rounded-xl border border-slate-200 p-3 shadow-xs flex items-start gap-3 active:scale-[0.99] transition"
                  >
                    {imgUrl ? (
                      <img
                        src={imgUrl}
                        alt={item.nama}
                        loading="lazy"
                        className="w-14 h-14 object-cover rounded-lg border border-slate-200 shrink-0"
                        onError={(e) => {
                          (e.currentTarget as HTMLImageElement).style.display =
                            "none";
                        }}
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-lg bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                        <FiPackage className="w-6 h-6" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-bold text-slate-800 text-xs leading-snug line-clamp-2">
                          {item.nama}
                        </h3>
                        {ket && ket !== "-" && (
                          <span
                            className={`px-1.5 py-0.5 rounded font-bold text-[10px] shrink-0 ${getKetBadgeClass(
                              ket
                            )}`}
                          >
                            {ket}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 font-mono">
                        <span>{getSupplierNameOnly(item.kd_sp)}</span>
                        <span>{item.satuan || "-"}</span>
                        <span>{barcode || "-"}</span>
                      </div>

                      <div className="flex items-center justify-between pt-1">
                        <div className="text-[11px]">
                          <span className="text-slate-500">HPP: </span>
                          <span className="font-mono font-bold text-slate-700">
                            {formatRupiah(hppDipakai)}
                          </span>
                          <span className="text-slate-500 ml-2">Anggota: </span>
                          <span className="font-mono font-bold text-blue-700">
                            {formatRupiah(item.h_anggota)}
                          </span>
                        </div>
                        <span
                          className={`px-2 py-0.5 rounded-full font-bold font-mono text-[10px] ${
                            stok > 5
                              ? "bg-emerald-100 text-emerald-700"
                              : stok > 0
                              ? "bg-amber-100 text-amber-800"
                              : "bg-red-100 text-red-700"
                          }`}
                        >
                          Stok: {stok}
                        </span>
                      </div>

                      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px]">
                        <span className="text-slate-500 font-medium">
                          Nilai Stok
                        </span>
                        <span className="font-mono font-extrabold text-emerald-700">
                          {formatRupiah(nilaiStok)}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div
              ref={loadMoreRef}
              className="py-4 text-center text-[11px] text-slate-500 md:hidden"
            >
              {hasMore && "Memuat barang berikutnya..."}
            </div>
            <p className="text-center text-[11px] text-slate-500">
              Tampil {visibleItems.length.toLocaleString("id-ID")} dari{" "}
              {filteredItems.length.toLocaleString("id-ID")} barang
            </p>
          </>
        )}
      </div>

      {/* Modal Detail Lengkap Saat Barang Diklik */}
      {selectedItem && (
        <div
          className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4 overflow-y-auto"
          onClick={() => setSelectedItem(null)}
        >
          <div
            className="bg-white rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl my-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-3.5 bg-gradient-to-r from-slate-800 to-slate-700 text-white flex items-center justify-between">
              <span className="font-bold text-sm truncate pr-2">
                Rincian Barang
              </span>
              <button
                type="button"
                onClick={() => setSelectedItem(null)}
                className="text-slate-300 hover:text-white p-1"
              >
                <FiX className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 space-y-3 text-xs max-h-[80vh] overflow-y-auto">
              {/* Header Section */}
              <div className="flex items-start gap-3 pb-3 border-b border-slate-200">
                {getImageUrl(selectedItem.gambar) ? (
                  <img
                    src={getImageUrl(selectedItem.gambar) || ""}
                    alt={selectedItem.nama}
                    className="w-20 h-20 object-cover rounded-xl border border-slate-200 shrink-0"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-xl bg-slate-100 text-slate-400 flex items-center justify-center shrink-0">
                    <FiPackage className="w-8 h-8" />
                  </div>
                )}
                <div className="flex-1">
                  <div className="flex items-start justify-between gap-2 mb-1">
                    <h2 className="font-bold text-slate-800 text-sm leading-snug flex-1">
                      {selectedItem.nama}
                    </h2>
                    <span className="px-2 py-1 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px] shrink-0 whitespace-nowrap">
                      Aktif
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 mb-1">
                    Barcode: {selectedItem.Barcode ?? selectedItem.barcode ?? "-"}
                  </p>
                  <p className="text-[11px] text-slate-600 font-semibold">
                    Supplier: {getSupplierNameOnly(selectedItem.kd_sp)}
                  </p>
                </div>
              </div>

              {/* Status & Stok Utama + Nilai Rupiah Stok */}
              <div className="grid grid-cols-3 gap-2 p-3 bg-gradient-to-br from-emerald-50 to-emerald-100/50 rounded-xl border border-emerald-200">
                <div>
                  <div className="text-[10px] text-emerald-700 font-semibold uppercase">
                    Stok Akhir
                  </div>
                  <div className="font-bold text-emerald-900 text-lg mt-1">
                    {selectedItem.stok_akhir ?? 0}
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    {selectedItem.satuan || "pcs"}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-emerald-700 font-semibold uppercase">
                    QTY
                  </div>
                  <div className="font-bold text-emerald-900 text-lg mt-1">
                    {selectedItem.qty ?? selectedItem.Qty ?? 0}
                  </div>
                  <div className="text-[11px] text-emerald-700 mt-0.5">
                    Unit
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-emerald-700 font-semibold uppercase">
                    Nilai Stok
                  </div>
                  <div className="font-mono font-extrabold text-emerald-900 text-xs sm:text-sm mt-1.5 break-words">
                    {formatRupiah(getStockValueRp(selectedItem))}
                  </div>
                  <div className="text-[10px] text-emerald-700 mt-0.5">
                    Stok × HPP
                  </div>
                </div>
              </div>

              {/* Harga Section */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                  <div className="text-[11px] text-emerald-700 font-semibold">
                    HPP
                  </div>
                  <div className="font-bold font-mono text-emerald-800 mt-0.5">
                    {formatRupiah(getBarangHpp(selectedItem))}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">HPP Beli</div>
                  <div className="font-bold font-mono text-slate-800 mt-0.5">
                    {formatRupiah(selectedItem.hpp_beli)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] text-blue-700 font-semibold">
                    Harga Anggota
                  </div>
                  <div className="font-bold font-mono text-blue-800 mt-0.5 text-sm">
                    {formatRupiah(selectedItem.h_anggota)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="text-[11px] text-blue-700 font-semibold">
                    Harga Boman
                  </div>
                  <div className="font-bold font-mono text-blue-800 mt-0.5 text-sm">
                    {formatRupiah(selectedItem.h_boman)}
                  </div>
                </div>
              </div>

              {/* Tanggal Section */}
              <div className="grid grid-cols-2 gap-2">
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Tanggal Beli</div>
                  <div className="font-bold font-mono text-slate-800 mt-0.5">
                    {formatDateDDMMYYYY(selectedItem.tgl_beli)}
                  </div>
                </div>
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] text-slate-500">Tanggal Jual</div>
                  <div className="font-bold font-mono text-slate-800 mt-0.5">
                    {formatDateDDMMYYYY(selectedItem.tgl_jual)}
                  </div>
                </div>
              </div>

              {/* Keterangan */}
              <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between">
                <span className="text-amber-800 font-semibold">Keterangan</span>
                <span className="font-bold text-amber-900">
                  {selectedItem.Ket ?? selectedItem.ket ?? "-"}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}
    </Layout>
  );
}