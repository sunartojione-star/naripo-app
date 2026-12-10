"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Layout from "@/components/Layout";
import { useCartStore } from "@/store/cartStore";
import {
  FiAlertCircle,
  FiArrowLeft,
  FiCalendar,
  FiCheck,
  FiCheckCircle,
  FiFilter,
  FiLock,
  FiPackage,
  FiPrinter,
  FiRefreshCw,
  FiSearch,
  FiShoppingCart,
  FiUser,
  FiX,
} from "react-icons/fi";

interface BarangKosongRow {
  kd_cus?: string;
  nama_cus?: string;
  kd_br?: string;
  nama_brg?: string;
  satuan?: string;
  tgl_po_awal?: string | null;
  tgl_po_akhir?: string | null;
  tgl_jual_awal?: string | null;
  tgl_jual_akhir?: string | null;
  total_qty_po?: number | string | null;
  total_qty_jual?: number | string | null;
  h_anggota?: number | string | null;
  harga?: number | string | null;
  h_jual?: number | string | null;
  [key: string]: unknown;
}

interface UserData {
  id?: number | string;
  name?: string;
  nama?: string;
  email?: string;
  role?: string;
  kd_cus?: string;
  kode_cus?: string;
  kd_customer?: string;
  kode_customer?: string;
  customer_code?: string;
}

interface SummaryTotals {
  totalPo: number;
  totalJual: number;
  totalKosong: number;
  totalNilaiKosong: number;
}

interface CartToast {
  type: "success" | "warning";
  message: string;
}

const getTodayLocalDate = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getYesterdayLocalDate = (): string => {
  const now = new Date();
  now.setDate(now.getDate() - 1);
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const formatShortDate = (raw?: string | null): string => {
  const s = String(raw || "").trim();
  if (!s || s.toUpperCase() === "NULL") return "-";
  const datePart = s.split("T")[0].split(" ")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return datePart;
};

const formatDateRange = (
  awal?: string | null,
  akhir?: string | null
): string => {
  const start = formatShortDate(awal);
  const end = formatShortDate(akhir);
  if (start === "-" && end === "-") return "-";
  if (start === end || end === "-") return start;
  if (start === "-") return end;
  return `${start} - ${end}`;
};

const toNumber = (val: unknown): number => {
  const num = Number(val);
  return Number.isFinite(num) ? num : 0;
};

const getQtyKosong = (row: BarangKosongRow): number => {
  const kosongKey = Object.keys(row).find((k) =>
    k.toLowerCase().startsWith("qty_kosong")
  );
  if (kosongKey && row[kosongKey] !== null && row[kosongKey] !== undefined) {
    return toNumber(row[kosongKey]);
  }
  const po = toNumber(row.total_qty_po);
  const jual = toNumber(row.total_qty_jual);
  return Math.max(0, po - jual);
};

const extractProductPrice = (
  obj: Record<string, unknown> | null | undefined
): number => {
  if (!obj) return 0;
  const candidates = [
    obj.h_anggota,
    obj.harga_anggota,
    obj.harga,
    obj.h_jual,
    obj.harga_jual,
    obj.hrg,
    obj.harga_satuan,
  ];
  for (const c of candidates) {
    const n = toNumber(c);
    if (n > 0) return n;
  }
  return 0;
};

const getNilaiKosongRp = (
  row: BarangKosongRow,
  priceMap: Record<string, number>
): number => {
  const explicitTotal = toNumber(
    row.nilai_kosong ?? row.total_nilai_kosong ?? row.total_rp_kosong ?? 0
  );
  if (explicitTotal > 0) return explicitTotal;

  const qtyKosong = getQtyKosong(row);
  if (qtyKosong <= 0) return 0;

  const kdBr = String(row.kd_br || "").trim();
  const unitPrice = extractProductPrice(row) || (kdBr ? priceMap[kdBr] || 0 : 0);
  return qtyKosong * unitPrice;
};

const getStoredToken = (): string | null => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("token") || localStorage.getItem("auth_token");
};

const extractKodeCus = (u: UserData | null | undefined): string => {
  if (!u) return "";
  return String(
    u.kd_cus ||
      u.kode_cus ||
      u.kd_customer ||
      u.kode_customer ||
      u.customer_code ||
      ""
  )
    .trim()
    .toUpperCase();
};

const escapeHtml = (val: unknown): string =>
  String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");

export default function CekBarangKosongPage() {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const productCacheRef = useRef<Record<string, Record<string, unknown>>>({});

  const addToCart = useCartStore((state: any) => state.addToCart);
  const cartItems = useCartStore((state: any) => state.items) || [];

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const API_URL = rawApiUrl.replace(/\/$/, "");

  const [user, setUser] = useState<UserData | null>(null);
  const [myKodeCus, setMyKodeCus] = useState<string>("");
  const [authReady, setAuthReady] = useState(false);

  // Filter API (Default: kemarin s/d hari ini & toleransi 1 hari)
  const [tglAwal, setTglAwal] = useState<string>(getYesterdayLocalDate);
  const [tglAkhir, setTglAkhir] = useState<string>(getTodayLocalDate);
  const [kodeCus, setKodeCus] = useState<string>("");
  const [statusPo, setStatusPo] = useState<string>("PROSES KIRIM");
  const [hariToleransi, setHariToleransi] = useState<string>("1");

  // Data & UI state
  const [rows, setRows] = useState<BarangKosongRow[]>([]);
  const [priceMap, setPriceMap] = useState<Record<string, number>>({});
  const [loadingPrices, setLoadingPrices] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [hasFetched, setHasFetched] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>("");

  // Cart action state
  const [addingKdBr, setAddingKdBr] = useState<string | null>(null);
  const [bulkAdding, setBulkAdding] = useState<boolean>(false);
  const [bulkProgress, setBulkProgress] = useState<string>("");
  const [cartToast, setCartToast] = useState<CartToast | null>(null);

  const cartKdSet = useMemo(() => {
    const set = new Set<string>();
    for (const item of cartItems) {
      const id = String(
        item?.product?.kd_br || item?.kd_br || item?.id || ""
      ).trim();
      if (id) set.add(id);
    }
    return set;
  }, [cartItems]);

  // Cek auth, role, & ambil kd_cus akun yang login
  useEffect(() => {
    if (typeof window === "undefined") return;

    const initAuth = async () => {
      const token = getStoredToken();
      const rawUser = localStorage.getItem("user");

      if (!token || !rawUser) {
        router.replace("/login");
        return;
      }

      try {
        const parsed: UserData = JSON.parse(rawUser);
        const userRole = String(parsed.role || "").toLowerCase();

        if (userRole === "karyawan") {
          router.replace("/opname");
          return;
        }

        if (!["admin", "pengurus", "customer"].includes(userRole)) {
          router.replace("/");
          return;
        }

        let custCode = extractKodeCus(parsed);

        if (!custCode) {
          try {
            const meRes = await fetch(`${API_URL}/user`, {
              headers: {
                Accept: "application/json",
                Authorization: `Bearer ${token}`,
              },
            });
            if (meRes.ok) {
              const meJson = await meRes.json().catch(() => null);
              const meUser: UserData =
                meJson?.data || meJson?.user || meJson || {};
              custCode = extractKodeCus(meUser);
              if (custCode) {
                localStorage.setItem(
                  "user",
                  JSON.stringify({ ...parsed, kd_cus: custCode })
                );
              }
            }
          } catch {
            // Abaikan jika endpoint /user tidak tersedia
          }
        }

        setUser(parsed);
        setMyKodeCus(custCode);
        setKodeCus(custCode);
        setAuthReady(true);
      } catch {
        router.replace("/login");
      }
    };

    initAuth();
  }, [router, API_URL]);

  // Ambil detail produk (termasuk harga h_anggota) dari /barangs
  const resolveProductForCart = async (
    row: BarangKosongRow,
    token: string | null
  ): Promise<Record<string, unknown>> => {
    const kdBr = String(row.kd_br || "").trim();
    if (kdBr && productCacheRef.current[kdBr]) {
      return productCacheRef.current[kdBr];
    }

    const fallbackProduct: Record<string, unknown> = {
      kd_br: kdBr,
      nama: String(row.nama_brg || kdBr),
      satuan: String(row.satuan || "PCS"),
      h_anggota: extractProductPrice(row) || (kdBr ? priceMap[kdBr] || 0 : 0),
      kd: "",
      ket: "",
      gambar: "",
    };

    if (!kdBr || !token) return fallbackProduct;

    try {
      const res = await fetch(
        `${API_URL}/barangs?search=${encodeURIComponent(kdBr)}&limit=15`,
        {
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (res.ok) {
        const json = await res.json().catch(() => null);
        const list: any[] = Array.isArray(json)
          ? json
          : Array.isArray(json?.data)
            ? json.data
            : [];

        const exact = list.find(
          (b) => String(b?.kd_br || "").trim() === kdBr
        );

        if (exact) {
          productCacheRef.current[kdBr] = exact;
          return exact;
        }
      }
    } catch {
      // Gunakan fallback jika gagal fetch detail harga
    }

    return fallbackProduct;
  };

  // Lengkapi harga satuan barang kosong dari /barangs jika belum ada di respons laporan
  const hydratePricesForRows = async (
    dataRows: BarangKosongRow[],
    token: string
  ) => {
    const initialUpdates: Record<string, number> = {};
    const rowsToFetch: BarangKosongRow[] = [];
    const seen = new Set<string>();

    for (const row of dataRows) {
      const kdBr = String(row.kd_br || "").trim();
      if (!kdBr || seen.has(kdBr)) continue;
      seen.add(kdBr);

      const rowPrice = extractProductPrice(row);
      if (rowPrice > 0) {
        initialUpdates[kdBr] = rowPrice;
        continue;
      }

      if (productCacheRef.current[kdBr]) {
        const cachedPrice = extractProductPrice(productCacheRef.current[kdBr]);
        if (cachedPrice > 0) {
          initialUpdates[kdBr] = cachedPrice;
          continue;
        }
      }

      rowsToFetch.push(row);
    }

    if (Object.keys(initialUpdates).length > 0) {
      setPriceMap((prev) => ({ ...prev, ...initialUpdates }));
    }

    if (rowsToFetch.length === 0) return;

    setLoadingPrices(true);
    try {
      const chunkSize = 5;
      for (let i = 0; i < rowsToFetch.length; i += chunkSize) {
        const chunk = rowsToFetch.slice(i, i + chunkSize);
        const resolvedList = await Promise.all(
          chunk.map(async (row) => {
            const kdBr = String(row.kd_br || "").trim();
            const product = await resolveProductForCart(row, token);
            return { kdBr, price: extractProductPrice(product) };
          })
        );

        const batchUpdates: Record<string, number> = {};
        for (const item of resolvedList) {
          if (item.kdBr && item.price > 0) {
            batchUpdates[item.kdBr] = item.price;
          }
        }
        if (Object.keys(batchUpdates).length > 0) {
          setPriceMap((prev) => ({ ...prev, ...batchUpdates }));
        }
      }
    } finally {
      setLoadingPrices(false);
    }
  };

  const fetchBarangKosong = async (overrideKodeCus?: string) => {
    if (typeof window === "undefined") return;
    const token = getStoredToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    const activeKodeCus = (
      overrideKodeCus !== undefined ? overrideKodeCus : kodeCus
    )
      .trim()
      .toUpperCase();

    if (!activeKodeCus) {
      setErrorMsg(
        "Kode customer akun Anda belum terdaftar. Hubungi Admin untuk melengkapi profil."
      );
      setRows([]);
      return;
    }

    if (tglAwal && tglAkhir && tglAkhir < tglAwal) {
      setErrorMsg("Tanggal akhir tidak boleh lebih kecil dari tanggal awal.");
      return;
    }

    setLoading(true);
    setErrorMsg("");

    try {
      const params = new URLSearchParams();
      if (tglAwal) params.set("tgl_awal", tglAwal);
      if (tglAkhir) params.set("tgl_akhir", tglAkhir);
      params.set("kode_cus", activeKodeCus);

      if (statusPo.trim()) {
        params.set("status_po", statusPo.trim());
      }

      const tol = parseInt(hariToleransi || "1", 10);
      params.set(
        "hari_toleransi_faktur",
        String(Number.isFinite(tol) && tol >= 0 ? tol : 1)
      );

      const res = await fetch(
        `${API_URL}/lap-barang-kosong-faktur?${params.toString()}`,
        {
          method: "GET",
          headers: {
            Accept: "application/json",
            Authorization: `Bearer ${token}`,
          },
        }
      );

      const json = await res.json().catch(() => null);

      if (res.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("auth_token");
        router.replace("/login");
        return;
      }

      if (!res.ok || !json?.success) {
        throw new Error(
          json?.message || `Gagal memuat data (HTTP ${res.status})`
        );
      }

      let dataRows: BarangKosongRow[] = Array.isArray(json.data)
        ? json.data
        : [];

      dataRows = dataRows.filter(
        (r) =>
          String(r.kd_cus || "")
            .trim()
            .toUpperCase() === activeKodeCus
      );

      setRows(dataRows);
      setHasFetched(true);
      void hydratePricesForRows(dataRows, token);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat data barang kosong.";
      setErrorMsg(msg);
      setRows([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!authReady || !user) return;
    fetchBarangKosong(myKodeCus);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authReady]);

  const handleAddSingleToCart = async (row: BarangKosongRow) => {
    const kdBr = String(row.kd_br || "").trim();
    const qtyKosong = getQtyKosong(row);
    if (!kdBr || qtyKosong <= 0) return;

    setAddingKdBr(kdBr);
    const token = getStoredToken();

    try {
      const product = await resolveProductForCart(row, token);
      addToCart(product, qtyKosong);
      setCartToast({
        type: "success",
        message: `${row.nama_brg || kdBr} (${qtyKosong} ${row.satuan || ""}) masuk ke keranjang.`,
      });
    } finally {
      setAddingKdBr(null);
    }
  };

  const handleAddAllToCart = async () => {
    const targetRows = filteredRows.filter(
      (r) => String(r.kd_br || "").trim() !== "" && getQtyKosong(r) > 0
    );
    if (targetRows.length === 0) return;

    setBulkAdding(true);
    const token = getStoredToken();
    let addedCount = 0;

    try {
      const chunkSize = 5;
      for (let i = 0; i < targetRows.length; i += chunkSize) {
        const chunk = targetRows.slice(i, i + chunkSize);
        setBulkProgress(
          `${Math.min(i + chunk.length, targetRows.length)}/${targetRows.length}`
        );

        const resolved = await Promise.all(
          chunk.map(async (row) => {
            const product = await resolveProductForCart(row, token);
            return { product, qty: getQtyKosong(row) };
          })
        );

        for (const item of resolved) {
          addToCart(item.product, item.qty);
          addedCount++;
        }
      }

      setCartToast({
        type: "success",
        message: `${addedCount} barang kosong berhasil dimasukkan ke keranjang belanja.`,
      });
    } finally {
      setBulkAdding(false);
      setBulkProgress("");
    }
  };

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => {
      const kdBr = String(r.kd_br || "").toLowerCase();
      const namaBrg = String(r.nama_brg || "").toLowerCase();
      return namaBrg.includes(q) || kdBr.includes(q);
    });
  }, [rows, searchQuery]);

  const summary: SummaryTotals = useMemo(() => {
    return filteredRows.reduce<SummaryTotals>(
      (acc, r) => {
        acc.totalPo += toNumber(r.total_qty_po);
        acc.totalJual += toNumber(r.total_qty_jual);
        acc.totalKosong += getQtyKosong(r);
        acc.totalNilaiKosong += getNilaiKosongRp(r, priceMap);
        return acc;
      },
      { totalPo: 0, totalJual: 0, totalKosong: 0, totalNilaiKosong: 0 }
    );
  }, [filteredRows, priceMap]);

  const customerName = useMemo(() => {
    return (
      String(rows[0]?.nama_cus || user?.nama || user?.name || "").trim() ||
      "-"
    );
  }, [rows, user]);

  const handleTglAwalChange = (val: string) => {
    setTglAwal(val);
    if (val && tglAkhir && val > tglAkhir) {
      setTglAkhir(val);
    }
  };

  const handleFilterSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchBarangKosong();
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    searchInputRef.current?.blur();
  };

  const handleDownloadPdf = () => {
    if (filteredRows.length === 0 || typeof document === "undefined") return;

    const now = new Date();
    const printedAt = `${String(now.getDate()).padStart(2, "0")}/${String(
      now.getMonth() + 1
    ).padStart(2, "0")}/${now.getFullYear()} ${String(now.getHours()).padStart(
      2,
      "0"
    )}:${String(now.getMinutes()).padStart(2, "0")}`;

    const rowsHtml = filteredRows
      .map((row, idx) => {
        const qtyPo = toNumber(row.total_qty_po);
        const qtyJual = toNumber(row.total_qty_jual);
        const qtyKosong = getQtyKosong(row);
        const nilaiKosong = getNilaiKosongRp(row, priceMap);
        const tglPoText = formatDateRange(row.tgl_po_awal, row.tgl_po_akhir);
        const tglFakturText = formatDateRange(
          row.tgl_jual_awal,
          row.tgl_jual_akhir
        );

        return `
          <tr>
            <td class="center">${idx + 1}</td>
            <td>${escapeHtml(row.nama_brg || "-")}</td>
            <td class="center nowrap">${escapeHtml(row.satuan || "-")}</td>
            <td class="center nowrap">${escapeHtml(tglPoText)}</td>
            <td class="center nowrap ${tglFakturText === "-" ? "muted-warn" : ""}">
              ${
                tglFakturText === "-"
                  ? "Belum Faktur"
                  : escapeHtml(tglFakturText)
              }
            </td>
            <td class="right blue nowrap">${qtyPo.toLocaleString("id-ID")}</td>
            <td class="right green nowrap">${qtyJual.toLocaleString("id-ID")}</td>
            <td class="right red bold nowrap">${qtyKosong.toLocaleString("id-ID")}</td>
            <td class="right red bold nowrap">Rp ${nilaiKosong.toLocaleString("id-ID")}</td>
          </tr>
        `;
      })
      .join("");

    const htmlContent = `
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8" />
        <title>Laporan Barang Kosong Faktur - ${escapeHtml(kodeCus)}</title>
        <style>
          @page {
            size: A4 portrait;
            margin: 0;
          }
          * {
            box-sizing: border-box;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          body {
            font-family: Arial, Helvetica, sans-serif;
            color: #1e293b;
            font-size: 9.5px;
            line-height: 1.3;
            margin: 0;
            padding: 0;
          }
          .page-layout {
            width: 100%;
            border-collapse: collapse;
          }
          .page-spacer-top {
            height: 10mm;
          }
          .page-spacer-bottom {
            height: 10mm;
          }
          .page-body-cell {
            padding: 0 10mm;
          }
          .doc-header {
            border-bottom: 2px solid #0f766e;
            padding-bottom: 6px;
            margin-bottom: 8px;
            display: flex;
            justify-content: space-between;
            align-items: flex-end;
          }
          .doc-title {
            font-size: 15px;
            font-weight: 800;
            color: #0f172a;
            margin: 0 0 2px 0;
            letter-spacing: 0.2px;
          }
          .doc-sub {
            font-size: 10px;
            color: #475569;
            margin: 0;
          }
          .print-time {
            font-size: 9px;
            color: #64748b;
            text-align: right;
          }
          .meta-grid {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 8px;
            background: #f8fafc;
            border: 1px solid #cbd5e1;
          }
          .meta-grid td {
            padding: 4px 7px;
            font-size: 9.5px;
            border: 1px solid #cbd5e1;
          }
          .meta-label {
            color: #475569;
            font-weight: 700;
            width: 16%;
            background: #f1f5f9;
          }
          .meta-val {
            color: #0f172a;
            font-weight: 600;
            width: 34%;
          }
          .kpi-row {
            display: flex;
            gap: 6px;
            margin-bottom: 9px;
          }
          .kpi-box {
            flex: 1;
            border: 1px solid #cbd5e1;
            border-radius: 5px;
            padding: 5px 8px;
            background: #ffffff;
          }
          .kpi-box.kosong {
            background: #fff1f2;
            border-color: #fda4af;
          }
          .kpi-label {
            font-size: 8px;
            color: #64748b;
            font-weight: 700;
            text-transform: uppercase;
          }
          .kpi-value {
            font-size: 12px;
            font-weight: 800;
            margin-top: 1px;
          }
          table.data-table {
            width: 100%;
            border-collapse: collapse;
            table-layout: fixed;
          }
          table.data-table thead {
            display: table-header-group;
          }
          table.data-table tr {
            page-break-inside: avoid;
          }
          table.data-table th {
            background: #0f766e;
            color: #ffffff;
            font-size: 8.5px;
            font-weight: 700;
            text-transform: uppercase;
            padding: 5px 4px;
            border: 1px solid #0f766e;
            text-align: left;
          }
          table.data-table td {
            padding: 4px 4px;
            border: 1px solid #cbd5e1;
            vertical-align: middle;
            font-size: 9px;
            word-wrap: break-word;
          }
          table.data-table tbody tr:nth-child(even) {
            background: #f8fafc;
          }
          table.data-table tbody tr.total-row td {
            background: #e2e8f0;
            font-weight: 800;
            font-size: 9.5px;
            padding: 5px 4px;
            border: 1px solid #94a3b8;
            color: #0f172a;
          }
          .center { text-align: center !important; }
          .right { text-align: right !important; }
          .nowrap { white-space: nowrap; }
          .bold { font-weight: 800; }
          .blue { color: #1d4ed8; }
          .green { color: #047857; }
          .red { color: #be123c; }
          .muted-warn { color: #b45309; font-style: italic; font-size: 8.5px; }
        </style>
      </head>
      <body>
        <table class="page-layout">
          <thead>
            <tr><td class="page-spacer-top"></td></tr>
          </thead>
          <tbody>
            <tr>
              <td class="page-body-cell">
                <div class="doc-header">
                  <div>
                    <h1 class="doc-title">LAPORAN BARANG KOSONG SAAT FAKTUR</h1>
                    <p class="doc-sub">Koperasi Niaga Abadi — Selisih Item PO vs Faktur</p>
                  </div>
                  <div class="print-time">
                    Dicetak: ${escapeHtml(printedAt)}
                  </div>
                </div>

                <table class="meta-grid">
                  <tr>
                    <td class="meta-label">Customer</td>
                    <td class="meta-val">${escapeHtml(kodeCus)} - ${escapeHtml(customerName)}</td>
                    <td class="meta-label">Periode PO</td>
                    <td class="meta-val">${escapeHtml(formatShortDate(tglAwal))} s/d ${escapeHtml(formatShortDate(tglAkhir))}</td>
                  </tr>
                  <tr>
                    <td class="meta-label">Status PO</td>
                    <td class="meta-val">${escapeHtml(statusPo || "SEMUA STATUS")}</td>
                    <td class="meta-label">Toleransi Faktur</td>
                    <td class="meta-val">${escapeHtml(hariToleransi || "1")} Hari</td>
                  </tr>
                </table>

                <div class="kpi-row">
                  <div class="kpi-box">
                    <div class="kpi-label">Total Item Kosong</div>
                    <div class="kpi-value">${filteredRows.length.toLocaleString("id-ID")}</div>
                  </div>
                  <div class="kpi-box">
                    <div class="kpi-label">Total Qty PO</div>
                    <div class="kpi-value blue">${summary.totalPo.toLocaleString("id-ID")}</div>
                  </div>
                  <div class="kpi-box">
                    <div class="kpi-label">Total Qty Faktur</div>
                    <div class="kpi-value green">${summary.totalJual.toLocaleString("id-ID")}</div>
                  </div>
                  <div class="kpi-box kosong">
                    <div class="kpi-label" style="color:#be123c;">Total Qty Kosong</div>
                    <div class="kpi-value red">${summary.totalKosong.toLocaleString("id-ID")}</div>
                  </div>
                  <div class="kpi-box kosong">
                    <div class="kpi-label" style="color:#be123c;">Total Nilai Kosong</div>
                    <div class="kpi-value red">Rp ${summary.totalNilaiKosong.toLocaleString("id-ID")}</div>
                  </div>
                </div>

                <table class="data-table">
                  <thead>
                    <tr>
                      <th class="center" style="width:26px;">No</th>
                      <th>Nama Barang</th>
                      <th class="center" style="width:36px;">Sat</th>
                      <th class="center" style="width:66px;">Tgl PO</th>
                      <th class="center" style="width:68px;">Tgl Faktur</th>
                      <th class="right" style="width:36px;">PO</th>
                      <th class="right" style="width:42px;">Faktur</th>
                      <th class="right" style="width:44px;">Kosong</th>
                      <th class="right" style="width:76px;">Nilai (Rp)</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${rowsHtml}
                    <tr class="total-row">
                      <td colspan="5" class="right">TOTAL (${filteredRows.length.toLocaleString("id-ID")} ITEM)</td>
                      <td class="right blue">${summary.totalPo.toLocaleString("id-ID")}</td>
                      <td class="right green">${summary.totalJual.toLocaleString("id-ID")}</td>
                      <td class="right red">${summary.totalKosong.toLocaleString("id-ID")}</td>
                      <td class="right red">Rp ${summary.totalNilaiKosong.toLocaleString("id-ID")}</td>
                    </tr>
                  </tbody>
                </table>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr><td class="page-spacer-bottom"></td></tr>
          </tfoot>
        </table>
      </body>
      </html>
    `;

    const existingFrame = document.getElementById("print-barang-kosong-frame");
    if (existingFrame) existingFrame.remove();

    const iframe = document.createElement("iframe");
    iframe.id = "print-barang-kosong-frame";
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) return;

    doc.open();
    doc.write(htmlContent);
    doc.close();

    setTimeout(() => {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    }, 250);
  };

  if (!authReady) {
    return (
      <Layout>
        <div className="min-h-[60vh] flex items-center justify-center">
          <div className="flex items-center gap-2 text-slate-600 text-sm font-medium">
            <FiRefreshCw className="animate-spin text-teal-600" />
            Memeriksa akses...
          </div>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <Head>
        <title>Cek Barang Kosong Faktur - Koperasi Niaga Abadi</title>
      </Head>

      <div className="min-h-screen bg-slate-50 pb-24 lg:pb-10 overflow-x-hidden">
        <div className="w-full max-w-none mx-auto px-3 sm:px-6 py-4 space-y-4">
          {/* Header */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <Link
                href="/"
                className="shrink-0 w-9 h-9 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors"
                title="Kembali ke Beranda"
              >
                <FiArrowLeft className="w-4 h-4" />
              </Link>
              <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-rose-500 to-orange-500 text-white flex items-center justify-center shrink-0 shadow-sm">
                <FiPackage className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h1 className="text-base sm:text-lg font-bold text-slate-800 truncate">
                  Cek Barang Kosong Faktur
                </h1>
                <p className="text-xs text-slate-500 truncate">
                  {kodeCus
                    ? `Customer: ${kodeCus}${customerName !== "-" ? ` - ${customerName}` : ""}`
                    : "Selisih item PO yang belum terpenuhi saat faktur"}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 self-end sm:self-auto">
              <button
                type="button"
                onClick={handleAddAllToCart}
                disabled={
                  bulkAdding ||
                  filteredRows.filter((r) => getQtyKosong(r) > 0).length === 0
                }
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed transition-colors shadow-sm"
              >
                <FiShoppingCart className="w-3.5 h-3.5" />
                {bulkAdding
                  ? `Menambah (${bulkProgress})...`
                  : "Semua ke Keranjang"}
              </button>
              <button
                type="button"
                onClick={handleDownloadPdf}
                disabled={filteredRows.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200 hover:bg-rose-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
              >
                <FiPrinter className="w-3.5 h-3.5" />
                Download PDF
              </button>
              <button
                type="button"
                onClick={() => fetchBarangKosong()}
                disabled={loading}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold bg-teal-600 text-white hover:bg-teal-700 disabled:opacity-50 transition-colors shadow-sm"
              >
                <FiRefreshCw
                  className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`}
                />
                Muat Ulang
              </button>
            </div>
          </div>

          {/* Toast Notifikasi Keranjang */}
          {cartToast && (
            <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm shadow-xs">
              <div className="flex items-center gap-2 font-medium">
                <FiCheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{cartToast.message}</span>
              </div>
              <div className="flex items-center gap-2 ml-auto">
                <Link
                  href="/cart"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition-colors"
                >
                  <FiShoppingCart className="w-3.5 h-3.5" />
                  Buka Keranjang
                </Link>
                <button
                  type="button"
                  onClick={() => setCartToast(null)}
                  className="p-1 text-emerald-600 hover:text-emerald-800"
                >
                  <FiX className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Filter Panel */}
          <form
            onSubmit={handleFilterSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-500">
              <FiFilter className="w-3.5 h-3.5 text-teal-600" />
              Filter Pencarian
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {/* Tgl Awal */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tgl PO Awal
                </label>
                <div className="relative">
                  <FiCalendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={tglAwal}
                    onChange={(e) => handleTglAwalChange(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Tgl Akhir */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tgl PO Akhir
                </label>
                <div className="relative">
                  <FiCalendar className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="date"
                    value={tglAkhir}
                    onChange={(e) => setTglAkhir(e.target.value)}
                    className="w-full pl-8 pr-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Kode Customer (Terkunci / Read-Only) */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Kode Customer
                </label>
                <div className="relative">
                  <FiUser className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={kodeCus || "-"}
                    readOnly
                    disabled
                    className="w-full pl-8 pr-8 py-2 text-xs sm:text-sm rounded-xl border border-slate-200 bg-slate-100 text-slate-700 font-bold uppercase cursor-not-allowed focus:outline-none"
                  />
                  <FiLock
                    className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    title="Sesuai akun yang login"
                  />
                </div>
              </div>

              {/* Status PO */}
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Status PO
                </label>
                <select
                  value={statusPo}
                  onChange={(e) => setStatusPo(e.target.value)}
                  className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none"
                >
                  <option value="PROSES KIRIM">PROSES KIRIM</option>
                  <option value="SELESAI">SELESAI</option>
                  <option value="">SEMUA STATUS</option>
                </select>
              </div>

              {/* Hari Toleransi + Submit */}
              <div className="flex items-end gap-2">
                <div className="w-24 shrink-0">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Toleransi (Hr)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={365}
                    value={hariToleransi}
                    onChange={(e) => setHariToleransi(e.target.value)}
                    className="w-full px-3 py-2 text-xs sm:text-sm rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:border-teal-500 focus:outline-none text-center"
                  />
                </div>
                <button
                  type="submit"
                  disabled={loading}
                  className="flex-1 py-2 px-4 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs sm:text-sm font-bold shadow-sm disabled:opacity-50 transition-colors"
                >
                  {loading ? "Memuat..." : "Tampilkan"}
                </button>
              </div>
            </div>
          </form>

          {/* Error Banner */}
          {errorMsg && (
            <div className="bg-rose-50 border border-rose-200 text-rose-700 rounded-2xl p-3.5 flex items-start gap-2.5 text-xs sm:text-sm">
              <FiAlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="flex-1">{errorMsg}</div>
              <button
                type="button"
                onClick={() => setErrorMsg("")}
                className="text-rose-500 hover:text-rose-700"
              >
                <FiX className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500">
                Total Item Kosong
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-slate-800 mt-0.5">
                {filteredRows.length.toLocaleString("id-ID")}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500">
                Total Qty PO
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-blue-600 mt-0.5">
                {summary.totalPo.toLocaleString("id-ID")}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-sm">
              <div className="text-[11px] font-semibold text-slate-500">
                Total Qty Faktur
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-emerald-600 mt-0.5">
                {summary.totalJual.toLocaleString("id-ID")}
              </div>
            </div>
            <div className="bg-rose-50 rounded-2xl border border-rose-200 p-3 shadow-sm">
              <div className="text-[11px] font-semibold text-rose-600">
                Total Qty Kosong
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-rose-700 mt-0.5">
                {summary.totalKosong.toLocaleString("id-ID")}
              </div>
            </div>
            <div className="col-span-2 sm:col-span-2 lg:col-span-1 bg-rose-50 rounded-2xl border border-rose-200 p-3 shadow-sm">
              <div className="flex items-center justify-between gap-1 text-[11px] font-semibold text-rose-600">
                <span>Total Nilai Kosong</span>
                {loadingPrices && (
                  <FiRefreshCw className="w-3 h-3 animate-spin text-rose-500" />
                )}
              </div>
              <div className="text-lg sm:text-xl font-extrabold text-rose-700 mt-0.5 truncate">
                Rp {summary.totalNilaiKosong.toLocaleString("id-ID")}
              </div>
            </div>
          </div>

          {/* Search Filter Bar */}
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 flex items-center gap-2"
          >
            <FiSearch className="w-4 h-4 text-slate-400 shrink-0 ml-1" />
            <input
              ref={searchInputRef}
              type="search"
              enterKeyHint="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari nama barang..."
              className="w-full text-xs sm:text-sm bg-transparent focus:outline-none text-slate-700"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="p-1 text-slate-400 hover:text-slate-600"
              >
                <FiX className="w-4 h-4" />
              </button>
            )}
          </form>

          {/* Content: Loading / Empty / Data */}
          {loading ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
              <FiRefreshCw className="w-6 h-6 text-teal-600 animate-spin mx-auto mb-2" />
              <p className="text-sm text-slate-500 font-medium">
                Mengambil data barang kosong dari server...
              </p>
            </div>
          ) : filteredRows.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-2">
              <FiCheckCircle className="w-8 h-8 text-emerald-500 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                {hasFetched
                  ? "Tidak ada data barang kosong pada filter ini."
                  : "Silakan pilih filter dan tekan Tampilkan."}
              </p>
              <p className="text-xs text-slate-500">
                Coba ubah rentang tanggal PO atau kata kunci pencarian.
              </p>
            </div>
          ) : (
            <>
              {/* Mobile View (Cards) */}
              <div className="md:hidden space-y-2.5">
                {filteredRows.map((row, idx) => {
                  const kdBr = String(row.kd_br || "").trim();
                  const qtyPo = toNumber(row.total_qty_po);
                  const qtyJual = toNumber(row.total_qty_jual);
                  const qtyKosong = getQtyKosong(row);
                  const nilaiKosong = getNilaiKosongRp(row, priceMap);
                  const isInCart = cartKdSet.has(kdBr);
                  const isAddingThis = addingKdBr === kdBr;
                  const tglPoText = formatDateRange(
                    row.tgl_po_awal,
                    row.tgl_po_akhir
                  );
                  const tglFakturText = formatDateRange(
                    row.tgl_jual_awal,
                    row.tgl_jual_akhir
                  );

                  return (
                    <div
                      key={`${row.kd_cus}-${kdBr}-${idx}`}
                      className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 text-teal-700">
                              {row.satuan || "-"}
                            </span>
                            {isInCart && (
                              <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 inline-flex items-center gap-1">
                                <FiCheck className="w-3 h-3" />
                                Di Keranjang
                              </span>
                            )}
                          </div>
                          <h3 className="text-xs font-bold text-slate-800 mt-1 leading-snug">
                            {row.nama_brg || "-"}
                          </h3>
                        </div>
                        <span className="text-[11px] font-bold text-slate-400 shrink-0">
                          #{idx + 1}
                        </span>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-500">
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400">
                            Tgl PO
                          </span>
                          <span className="font-medium text-slate-700">
                            {tglPoText}
                          </span>
                        </div>
                        <div>
                          <span className="block text-[10px] uppercase text-slate-400">
                            Tgl Faktur
                          </span>
                          <span
                            className={`font-medium ${
                              tglFakturText === "-"
                                ? "text-amber-600"
                                : "text-slate-700"
                            }`}
                          >
                            {tglFakturText === "-"
                              ? "Belum Ada Faktur"
                              : tglFakturText}
                          </span>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-100 text-center">
                        <div className="bg-blue-50/70 rounded-xl py-1.5">
                          <div className="text-[10px] text-blue-600 font-semibold">
                            Qty PO
                          </div>
                          <div className="text-sm font-extrabold text-blue-700">
                            {qtyPo.toLocaleString("id-ID")}
                          </div>
                        </div>
                        <div className="bg-emerald-50/70 rounded-xl py-1.5">
                          <div className="text-[10px] text-emerald-600 font-semibold">
                            Qty Faktur
                          </div>
                          <div className="text-sm font-extrabold text-emerald-700">
                            {qtyJual.toLocaleString("id-ID")}
                          </div>
                        </div>
                        <div className="bg-rose-50 rounded-xl py-1.5 border border-rose-200">
                          <div className="text-[10px] text-rose-600 font-semibold">
                            Qty Kosong
                          </div>
                          <div className="text-sm font-extrabold text-rose-700">
                            {qtyKosong.toLocaleString("id-ID")}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-rose-50/80 border border-rose-200 text-xs">
                        <span className="font-semibold text-rose-700">
                          Nilai Kosong (Rp)
                        </span>
                        <span className="font-extrabold text-rose-700">
                          Rp {nilaiKosong.toLocaleString("id-ID")}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleAddSingleToCart(row)}
                        disabled={isAddingThis || bulkAdding || qtyKosong <= 0}
                        className="w-full py-2 px-3 rounded-xl bg-blue-600 hover:bg-blue-700 active:scale-[0.99] text-white text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40 transition-all shadow-xs"
                      >
                        {isAddingThis ? (
                          <FiRefreshCw className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <FiShoppingCart className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {isAddingThis
                            ? "Menambahkan..."
                            : `+ Masukkan Keranjang (${qtyKosong} ${row.satuan || ""})`}
                        </span>
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Desktop View (Table) */}
              <div className="hidden md:block bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="overflow-x-auto max-h-[68vh]">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-100 sticky top-0 z-10 text-[11px] uppercase text-slate-600 font-bold border-b border-slate-200">
                      <tr>
                        <th className="py-3 px-3 w-10 text-center">No</th>
                        <th className="py-3 px-3">Nama Barang</th>
                        <th className="py-3 px-3 text-center">Satuan</th>
                        <th className="py-3 px-3">Tgl PO</th>
                        <th className="py-3 px-3">Tgl Faktur</th>
                        <th className="py-3 px-3 text-right">Qty PO</th>
                        <th className="py-3 px-3 text-right">Qty Faktur</th>
                        <th className="py-3 px-3 text-right bg-rose-50 text-rose-700">
                          Qty Kosong
                        </th>
                        <th className="py-3 px-3 text-right bg-rose-50 text-rose-700 whitespace-nowrap">
                          Nilai Kosong (Rp)
                        </th>
                        <th className="py-3 px-3 text-center w-36">Aksi</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
                      {filteredRows.map((row, idx) => {
                        const kdBr = String(row.kd_br || "").trim();
                        const qtyPo = toNumber(row.total_qty_po);
                        const qtyJual = toNumber(row.total_qty_jual);
                        const qtyKosong = getQtyKosong(row);
                        const nilaiKosong = getNilaiKosongRp(row, priceMap);
                        const isInCart = cartKdSet.has(kdBr);
                        const isAddingThis = addingKdBr === kdBr;
                        const tglPoText = formatDateRange(
                          row.tgl_po_awal,
                          row.tgl_po_akhir
                        );
                        const tglFakturText = formatDateRange(
                          row.tgl_jual_awal,
                          row.tgl_jual_akhir
                        );

                        return (
                          <tr
                            key={`${row.kd_cus}-${kdBr}-${idx}`}
                            className="hover:bg-slate-50 transition-colors"
                          >
                            <td className="py-2.5 px-3 text-center text-slate-400 font-semibold">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3 font-medium text-slate-800">
                              <div className="flex items-center gap-2">
                                <span>{row.nama_brg || "-"}</span>
                                {isInCart && (
                                  <span className="shrink-0 text-[10px] font-bold px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    Di Keranjang
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <span className="px-2 py-0.5 rounded-md bg-teal-50 text-teal-700 font-semibold text-[11px]">
                                {row.satuan || "-"}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-slate-600">
                              {tglPoText}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {tglFakturText === "-" ? (
                                <span className="text-amber-600 font-medium">
                                  Belum Ada Faktur
                                </span>
                              ) : (
                                <span className="text-slate-600">
                                  {tglFakturText}
                                </span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-blue-600">
                              {qtyPo.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-emerald-600">
                              {qtyJual.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-rose-600 bg-rose-50/50">
                              {qtyKosong.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-right font-extrabold text-rose-700 bg-rose-50/50 whitespace-nowrap">
                              Rp {nilaiKosong.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              <button
                                type="button"
                                onClick={() => handleAddSingleToCart(row)}
                                disabled={
                                  isAddingThis || bulkAdding || qtyKosong <= 0
                                }
                                className="inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[11px] font-bold disabled:opacity-40 transition-colors whitespace-nowrap"
                              >
                                {isAddingThis ? (
                                  <FiRefreshCw className="w-3 h-3 animate-spin" />
                                ) : (
                                  <FiShoppingCart className="w-3 h-3" />
                                )}
                                <span>+ Keranjang</span>
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </Layout>
  );
}