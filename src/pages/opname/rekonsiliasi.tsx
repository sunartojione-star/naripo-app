// src/pages/opname/rekonsiliasi.tsx
"use client";

import { useState, useEffect, useRef, useMemo } from "react";
import { useRouter } from "next/router";
import Head from "next/head";
import Link from "next/link";
import Layout from "@/components/Layout";
import { detectBranchBrand } from "@/components/Layout/Header";

interface OpnameHeader {
  no_buku: string;
  tgl_opname: string;
  penulis: string;
  penghitung: string;
  pengawas: string;
  status: string;
  ket?: string;
}

interface OpnameDetailRow {
  kd_br: string;
  nama_br: string;
  satuan: string;
  hpp: number;
  qty: number;
}

type RowStatus = "SESUAI" | "SELISIH" | "HANYA_P1" | "HANYA_P2";

interface ComparisonRow {
  kd_br: string;
  nama_br: string;
  satuan: string;
  hpp: number;
  qtyP1: number;
  qtyP2: number;
  selisih: number;
  selisihRp: number;
  status: RowStatus;
}

interface BookOption {
  no_buku: string;
  tglP1: string;
  tglP2: string;
  hasP1: boolean;
  hasP2: boolean;
  statusP1: string;
  statusP2: string;
}

type FilterTab = "SEMUA" | "SELISIH" | "SESUAI" | "SATU_PROSES";

// Mapping endpoint sesuai alur terbaru:
// Proses 1 -> master-opname-2, Proses 2 -> master-opname
const P1_ENDPOINT = "master-opname-2";
const P2_ENDPOINT = "master-opname";

const PENDING_ACC_STORAGE_KEY = "rekonsiliasi_pending_acc_p2";

const getAccStorageKey = (noBuku: string) =>
  `rekonsiliasi_acc_${noBuku.trim().toUpperCase()}`;

function normalizeRole(u: any): string {
  if (
    Number(u?.level_user) === 1 ||
    u?.is_admin === true ||
    u?.is_admin === 1
  ) {
    return "admin";
  }
  const raw = String(
    u?.role || u?.Hak || u?.hak || u?.level_user || u?.level || ""
  )
    .trim()
    .toLowerCase();
  if (raw === "karyawan") return "karyawan";
  if (raw === "pengurus") return "pengurus";
  if (raw === "admin" || raw.includes("admin")) return "admin";
  return raw || "karyawan";
}

function formatDateDDMMYYYY(raw?: string | null): string {
  const s = String(raw || "").trim();
  if (!s) return "-";
  const datePart = s.split("T")[0].split(" ")[0];
  const parts = datePart.split("-");
  if (parts.length === 3) {
    return `${parts[2]}/${parts[1]}/${parts[0]}`;
  }
  return datePart;
}

function getTodayDDMMYYYY(): string {
  const now = new Date();
  const d = String(now.getDate()).padStart(2, "0");
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const y = now.getFullYear();
  return `${d}/${m}/${y}`;
}

function toNumber(val: any): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const cleaned = val.replace(/[^0-9.-]+/g, "");
    const n = parseFloat(cleaned);
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function normalizeHeader(raw: any): OpnameHeader | null {
  if (!raw || typeof raw !== "object") return null;
  const noBuku = String(raw.no_buku || raw.NO_BUKU || "").trim();
  if (!noBuku) return null;
  return {
    no_buku: noBuku,
    tgl_opname: String(
      raw.tgl_opname || raw.TGL_OPNAME || raw.tanggal || raw.tgl || ""
    ).trim(),
    penulis: String(raw.penulis || raw.PENULIS || "-").trim(),
    penghitung: String(raw.penghitung || raw.PENGHITUNG || "-").trim(),
    pengawas: String(raw.pengawas || raw.PENGAWAS || "-").trim(),
    status: String(raw.status || raw.STATUS || "BELUM GABUNG")
      .trim()
      .toUpperCase(),
    ket: String(raw.ket || raw.Ket || raw.KET || "").trim(),
  };
}

function normalizeDetails(list: any[]): OpnameDetailRow[] {
  if (!Array.isArray(list)) return [];
  const map = new Map<string, OpnameDetailRow>();

  for (const d of list) {
    const kdBr = String(
      d?.kd_br || d?.KD_BR || d?.barang?.kd_br || ""
    ).trim();
    if (!kdBr) continue;

    const namaBr = String(
      d?.nama_br || d?.NAMA_BR || d?.nama || d?.barang?.nama || "-"
    ).trim();
    const satuan = String(
      d?.satuan || d?.SATUAN || d?.sat || d?.barang?.satuan || "-"
    ).trim();
    const hpp = toNumber(
      d?.hpp ??
        d?.HPP ??
        d?.nilai ??
        d?.NILAI ??
        d?.barang?.hpp_terakhir ??
        d?.barang?.hpp_akhir ??
        d?.barang?.h_beli ??
        d?.barang?.hpp ??
        0
    );
    const qty = toNumber(d?.qty ?? d?.QTY ?? 0);

    const existing = map.get(kdBr);
    if (existing) {
      existing.qty += qty;
      if (existing.nama_br === "-" && namaBr !== "-") {
        existing.nama_br = namaBr;
      }
      if (existing.satuan === "-" && satuan !== "-") {
        existing.satuan = satuan;
      }
      if (existing.hpp === 0 && hpp > 0) {
        existing.hpp = hpp;
      }
    } else {
      map.set(kdBr, {
        kd_br: kdBr,
        nama_br: namaBr || "-",
        satuan: satuan || "-",
        hpp,
        qty,
      });
    }
  }

  return Array.from(map.values());
}

export default function RekonsiliasiOpnamePage() {
  const router = useRouter();

  const [authChecked, setAuthChecked] = useState(false);
  const [loadingBooks, setLoadingBooks] = useState(false);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [branchSubtitle, setBranchSubtitle] = useState("NIAGA PD AREN");
  const [noticeModal, setNoticeModal] = useState<{
    title: string;
    message: string;
  } | null>(null);

  const [bookOptions, setBookOptions] = useState<BookOption[]>([]);
  const [selectedNoBuku, setSelectedNoBuku] = useState("");
  const [noBukuInput, setNoBukuInput] = useState("");

  // Floating Popup Daftar Buku
  const [showBookPopup, setShowBookPopup] = useState(false);
  const [bookSearchQuery, setBookSearchQuery] = useState("");
  const bookPopupRef = useRef<HTMLDivElement>(null);
  const noBukuInputRef = useRef<HTMLInputElement>(null);
  const bookSearchInputRef = useRef<HTMLInputElement>(null);
  const itemSearchInputRef = useRef<HTMLInputElement>(null);

  // Data Proses 1 & Proses 2
  const [headerP1, setHeaderP1] = useState<OpnameHeader | null>(null);
  const [headerP2, setHeaderP2] = useState<OpnameHeader | null>(null);
  const [detailsP1, setDetailsP1] = useState<OpnameDetailRow[]>([]);
  const [detailsP2, setDetailsP2] = useState<OpnameDetailRow[]>([]);

  // Input ACC per kode barang (tersimpan di localStorage per No. Buku)
  const [accValues, setAccValues] = useState<Record<string, string>>({});

  // Filter Tabel
  const [activeTab, setActiveTab] = useState<FilterTab>("SEMUA");
  const [itemSearch, setItemSearch] = useState("");

  const rawApiUrl =
    process.env.NEXT_PUBLIC_API_URL || "http://103.125.42.217:8081/api";
  const apiUrl = rawApiUrl.replace(/\/$/, "");

  const getAuthHeaders = (): Record<string, string> => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    return {
      Accept: "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    };
  };

  useEffect(() => {
    const brand = detectBranchBrand(window.location.hostname);
    if (brand.subtitle) {
      setBranchSubtitle(brand.subtitle);
    }
  }, []);

  // Tutup popup Daftar Buku saat klik di luar
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (
        bookPopupRef.current &&
        !bookPopupRef.current.contains(e.target as Node)
      ) {
        setShowBookPopup(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Fokus otomatis ke input filter popup daftar buku saat dibuka
  useEffect(() => {
    if (showBookPopup) {
      const timer = setTimeout(() => {
        bookSearchInputRef.current?.focus();
      }, 40);
      return () => clearTimeout(timer);
    }
  }, [showBookPopup]);

  // Cek Auth & Role (Hanya admin dan pengurus)
  useEffect(() => {
    const token =
      localStorage.getItem("token") || localStorage.getItem("auth_token");
    if (!token) {
      router.replace("/login");
      return;
    }

    try {
      const savedUser = localStorage.getItem("user");
      if (savedUser) {
        const u = JSON.parse(savedUser);
        const role = normalizeRole(u);
        if (role !== "admin" && role !== "pengurus") {
          router.replace("/opname");
          return;
        }
      }
    } catch {}

    setAuthChecked(true);

    fetch(`${apiUrl}/me`, { headers: getAuthHeaders() })
      .then(async (res) => {
        if (res.status === 401) {
          router.replace("/login");
          return;
        }
        if (!res.ok) return;
        const json = await res.json();
        const me = json?.user || json?.data || json;
        if (me && typeof me === "object") {
          const serverRole = normalizeRole(me);
          if (serverRole !== "admin" && serverRole !== "pengurus") {
            router.replace("/opname");
          }
        }
      })
      .catch(() => {});
  }, [apiUrl, router]);

  const handleAccChange = (kdBr: string, value: string) => {
    setAccValues((prev) => {
      const next = { ...prev, [kdBr]: value };
      if (selectedNoBuku) {
        try {
          localStorage.setItem(
            getAccStorageKey(selectedNoBuku),
            JSON.stringify(next)
          );
        } catch {}
      }
      return next;
    });
  };

  // Muat daftar No Buku BELUM GABUNG dari Proses 1 & Proses 2
  const fetchBookOptions = async (autoSelectFirst = false) => {
    setLoadingBooks(true);
    setErrorMsg(null);
    try {
      const headers = getAuthHeaders();
      const [resP1, resP2] = await Promise.all([
        fetch(
          `${apiUrl}/${P1_ENDPOINT}?status=BELUM%20GABUNG&sort=no_buku_asc&limit=100`,
          { headers }
        ),
        fetch(
          `${apiUrl}/${P2_ENDPOINT}?status=BELUM%20GABUNG&sort=no_buku_asc&limit=100`,
          { headers }
        ),
      ]);

      if (resP1.status === 401 || resP2.status === 401) {
        router.replace("/login");
        return;
      }

      const serverErrors: string[] = [];
      if (!resP1.ok) {
        serverErrors.push(`Proses 1 (/${P1_ENDPOINT}: HTTP ${resP1.status})`);
      }
      if (!resP2.ok) {
        serverErrors.push(`Proses 2 (/${P2_ENDPOINT}: HTTP ${resP2.status})`);
      }

      const jsonP1 = resP1.ok ? await resP1.json() : { data: [] };
      const jsonP2 = resP2.ok ? await resP2.json() : { data: [] };

      const listP1: any[] = Array.isArray(jsonP1?.data)
        ? jsonP1.data
        : Array.isArray(jsonP1)
        ? jsonP1
        : [];
      const listP2: any[] = Array.isArray(jsonP2?.data)
        ? jsonP2.data
        : Array.isArray(jsonP2)
        ? jsonP2
        : [];

      const bookMap = new Map<string, BookOption>();

      for (const item of listP1) {
        const h = normalizeHeader(item);
        if (!h || h.status !== "BELUM GABUNG") continue;
        bookMap.set(h.no_buku, {
          no_buku: h.no_buku,
          tglP1: h.tgl_opname,
          tglP2: "",
          hasP1: true,
          hasP2: false,
          statusP1: h.status,
          statusP2: "",
        });
      }

      for (const item of listP2) {
        const h = normalizeHeader(item);
        if (!h || h.status !== "BELUM GABUNG") continue;
        const existing = bookMap.get(h.no_buku);
        if (existing) {
          existing.hasP2 = true;
          existing.tglP2 = h.tgl_opname;
          existing.statusP2 = h.status;
        } else {
          bookMap.set(h.no_buku, {
            no_buku: h.no_buku,
            tglP1: "",
            tglP2: h.tgl_opname,
            hasP1: false,
            hasP2: true,
            statusP1: "",
            statusP2: h.status,
          });
        }
      }

      const sorted = Array.from(bookMap.values()).sort((a, b) =>
        a.no_buku.localeCompare(b.no_buku, "id", { numeric: true })
      );

      setBookOptions(sorted);

      if (serverErrors.length > 0) {
        setErrorMsg(
          `Sebagian endpoint gagal dimuat: ${serverErrors.join(", ")}.`
        );
      }

      const queryBuku =
        typeof router.query.no_buku === "string"
          ? router.query.no_buku.trim()
          : "";

      if (queryBuku) {
        setNoBukuInput(queryBuku);
        await compareBook(queryBuku);
      } else if (autoSelectFirst && sorted.length > 0 && !selectedNoBuku) {
        const first = sorted[0].no_buku;
        setNoBukuInput(first);
        await compareBook(first);
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal memuat daftar No Buku.");
    } finally {
      setLoadingBooks(false);
    }
  };

  useEffect(() => {
    if (authChecked && router.isReady) {
      void fetchBookOptions(true);
    }
  }, [authChecked, router.isReady]);

  const fetchStageData = async (
    endpoint: string,
    noBuku: string
  ): Promise<{ header: OpnameHeader | null; details: OpnameDetailRow[] }> => {
    const headers = getAuthHeaders();
    const checkRes = await fetch(
      `${apiUrl}/${endpoint}?no_buku=${encodeURIComponent(noBuku)}&limit=1`,
      { headers }
    );

    if (checkRes.status === 401) {
      router.replace("/login");
      throw new Error("Sesi berakhir, silakan login ulang.");
    }
    if (!checkRes.ok) {
      throw new Error(`/${endpoint} gagal (HTTP ${checkRes.status})`);
    }

    const checkJson = await checkRes.json();
    const rows: any[] = Array.isArray(checkJson?.data)
      ? checkJson.data
      : Array.isArray(checkJson)
      ? checkJson
      : [];

    const matched = rows.find(
      (r) =>
        String(r?.no_buku || r?.NO_BUKU || "")
          .trim()
          .toUpperCase() === noBuku.trim().toUpperCase()
    );

    if (!matched) {
      return { header: null, details: [] };
    }

    // Jika no_buku mengandung '/', utamakan query param agar tidak kena 404 di Nginx/Laravel
    const hasSlash = noBuku.includes("/");
    const primaryUrl = hasSlash
      ? `${apiUrl}/${endpoint}/details?no_buku=${encodeURIComponent(noBuku)}`
      : `${apiUrl}/${endpoint}/${encodeURIComponent(noBuku)}/details`;
    const fallbackUrl = hasSlash
      ? `${apiUrl}/${endpoint}/${encodeURIComponent(noBuku)}/details`
      : `${apiUrl}/${endpoint}/details?no_buku=${encodeURIComponent(noBuku)}`;

    let detailRes = await fetch(primaryUrl, { headers });
    if (!detailRes.ok && detailRes.status === 404) {
      detailRes = await fetch(fallbackUrl, { headers });
    }

    if (!detailRes.ok) {
      const embeddedDetails = Array.isArray(matched?.details)
        ? matched.details
        : Array.isArray(matched?.detail)
        ? matched.detail
        : [];
      return {
        header: normalizeHeader(matched),
        details: normalizeDetails(embeddedDetails),
      };
    }

    const detailJson = await detailRes.json();
    const header = normalizeHeader(detailJson?.header || matched);
    const rawDetails = Array.isArray(detailJson?.data)
      ? detailJson.data
      : Array.isArray(detailJson?.details)
      ? detailJson.details
      : [];

    return {
      header,
      details: normalizeDetails(rawDetails),
    };
  };

  const compareBook = async (targetNoBuku?: string) => {
    const noBuku = String(targetNoBuku ?? noBukuInput).trim();
    if (!noBuku) {
      setErrorMsg("Masukkan atau pilih No Buku terlebih dahulu.");
      return;
    }

    setLoadingDetail(true);
    setErrorMsg(null);
    setSelectedNoBuku(noBuku);
    setNoBukuInput(noBuku);
    setItemSearch("");
    setShowBookPopup(false);

    // Muat data input ACC tersimpan untuk No. Buku ini
    try {
      const savedAcc = localStorage.getItem(getAccStorageKey(noBuku));
      if (savedAcc) {
        const parsed = JSON.parse(savedAcc);
        setAccValues(parsed && typeof parsed === "object" ? parsed : {});
      } else {
        setAccValues({});
      }
    } catch {
      setAccValues({});
    }

    try {
      const [resP1, resP2] = await Promise.allSettled([
        fetchStageData(P1_ENDPOINT, noBuku),
        fetchStageData(P2_ENDPOINT, noBuku),
      ]);

      const p1 =
        resP1.status === "fulfilled"
          ? resP1.value
          : { header: null, details: [] };
      const p2 =
        resP2.status === "fulfilled"
          ? resP2.value
          : { header: null, details: [] };

      setHeaderP1(p1.header);
      setDetailsP1(p1.details);
      setHeaderP2(p2.header);
      setDetailsP2(p2.details);

      const stageErrors: string[] = [];
      if (resP1.status === "rejected") {
        stageErrors.push(
          `Proses 1: ${resP1.reason?.message || "Gagal mengambil data"}`
        );
      }
      if (resP2.status === "rejected") {
        stageErrors.push(
          `Proses 2: ${resP2.reason?.message || "Gagal mengambil data"}`
        );
      }

      if (stageErrors.length > 0) {
        setErrorMsg(stageErrors.join(" | "));
      } else if (!p1.header && !p2.header) {
        setErrorMsg(
          `Data No. Buku "${noBuku}" tidak ditemukan di Proses 1 maupun Proses 2.`
        );
      }
    } catch (err: any) {
      setErrorMsg(err?.message || "Gagal mengambil detail analisa opname.");
    } finally {
      setLoadingDetail(false);
    }
  };

  const comparisonRows: ComparisonRow[] = useMemo(() => {
    const map = new Map<
      string,
      {
        kd_br: string;
        nama_br: string;
        satuan: string;
        hpp: number;
        qtyP1: number;
        qtyP2: number;
        inP1: boolean;
        inP2: boolean;
      }
    >();

    for (const item of detailsP1) {
      map.set(item.kd_br, {
        kd_br: item.kd_br,
        nama_br: item.nama_br,
        satuan: item.satuan,
        hpp: item.hpp,
        qtyP1: item.qty,
        qtyP2: 0,
        inP1: true,
        inP2: false,
      });
    }

    for (const item of detailsP2) {
      const existing = map.get(item.kd_br);
      if (existing) {
        existing.qtyP2 = item.qty;
        existing.inP2 = true;
        if (existing.nama_br === "-" && item.nama_br !== "-") {
          existing.nama_br = item.nama_br;
        }
        if (existing.satuan === "-" && item.satuan !== "-") {
          existing.satuan = item.satuan;
        }
        if (existing.hpp === 0 && item.hpp > 0) {
          existing.hpp = item.hpp;
        }
      } else {
        map.set(item.kd_br, {
          kd_br: item.kd_br,
          nama_br: item.nama_br,
          satuan: item.satuan,
          hpp: item.hpp,
          qtyP1: 0,
          qtyP2: item.qty,
          inP1: false,
          inP2: true,
        });
      }
    }

    return Array.from(map.values()).map((r) => {
      const selisih = r.qtyP2 - r.qtyP1;
      const selisihRp = selisih * r.hpp;
      let status: RowStatus = "SESUAI";
      if (!r.inP2) {
        status = "HANYA_P1";
      } else if (!r.inP1) {
        status = "HANYA_P2";
      } else if (selisih !== 0) {
        status = "SELISIH";
      }

      return {
        kd_br: r.kd_br,
        nama_br: r.nama_br,
        satuan: r.satuan,
        hpp: r.hpp,
        qtyP1: r.qtyP1,
        qtyP2: r.qtyP2,
        selisih,
        selisihRp,
        status,
      };
    });
  }, [detailsP1, detailsP2]);

  const counts = useMemo(() => {
    const total = comparisonRows.length;
    const sesuai = comparisonRows.filter((r) => r.status === "SESUAI").length;
    const selisih = comparisonRows.filter((r) => r.status !== "SESUAI").length;
    const satuProses = comparisonRows.filter(
      (r) => r.status === "HANYA_P1" || r.status === "HANYA_P2"
    ).length;
    const totalQtyP1 = comparisonRows.reduce((acc, r) => acc + r.qtyP1, 0);
    const totalQtyP2 = comparisonRows.reduce((acc, r) => acc + r.qtyP2, 0);
    const totalSelisihRp = comparisonRows.reduce(
      (acc, r) => acc + r.selisihRp,
      0
    );
    return {
      total,
      sesuai,
      selisih,
      satuProses,
      totalQtyP1,
      totalQtyP2,
      totalSelisihRp,
    };
  }, [comparisonRows]);

  const numericAccItems = useMemo(() => {
    return comparisonRows
      .map((row) => {
        if (row.status === "SESUAI") return null;
        const raw = String(accValues[row.kd_br] ?? "").trim();
        if (!/^\d+$/.test(raw)) return null;
        const qty = Math.min(9999, parseInt(raw, 10));
        return {
          kd_br: row.kd_br,
          nama_br: row.nama_br,
          satuan: row.satuan,
          hpp: row.hpp,
          qty,
        };
      })
      .filter(
        (
          x
        ): x is {
          kd_br: string;
          nama_br: string;
          satuan: string;
          hpp: number;
          qty: number;
        } => x !== null
      );
  }, [comparisonRows, accValues]);

  const handleSendAccToEditP2 = () => {
    if (!selectedNoBuku) return;
    if (!headerP2) {
      setNoticeModal({
        title: "Proses 2 Belum Ada",
        message: `No. Buku "${selectedNoBuku}" belum memiliki data di Proses 2 untuk diedit.`,
      });
      return;
    }
    if (numericAccItems.length === 0) {
      setNoticeModal({
        title: "Belum Ada Angka ACC",
        message:
          "Isi angka Qty pada kolom ACC di baris barang yang selisih/belum sesuai terlebih dahulu.",
      });
      return;
    }

    try {
      localStorage.setItem(
        PENDING_ACC_STORAGE_KEY,
        JSON.stringify({
          no_buku: selectedNoBuku.trim().toUpperCase(),
          items: numericAccItems,
        })
      );
    } catch {}

    void router.push(
      `/opname/halamanopname?edit_no_buku=${encodeURIComponent(
        selectedNoBuku
      )}&apply_acc=1`
    );
  };

  const filteredRows = useMemo(() => {
    const q = itemSearch.trim().toLowerCase();
    return comparisonRows.filter((r) => {
      if (activeTab === "SELISIH" && r.status === "SESUAI") return false;
      if (activeTab === "SESUAI" && r.status !== "SESUAI") return false;
      if (
        activeTab === "SATU_PROSES" &&
        r.status !== "HANYA_P1" &&
        r.status !== "HANYA_P2"
      ) {
        return false;
      }
      if (q) {
        return (
          r.nama_br.toLowerCase().includes(q) ||
          r.kd_br.toLowerCase().includes(q) ||
          r.satuan.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [comparisonRows, activeTab, itemSearch]);

  const filteredBookOptions = useMemo(() => {
    const q = bookSearchQuery.trim().toLowerCase();
    if (!q) return bookOptions;
    return bookOptions.filter(
      (b) =>
        b.no_buku.toLowerCase().includes(q) ||
        formatDateDDMMYYYY(b.tglP1).toLowerCase().includes(q) ||
        formatDateDDMMYYYY(b.tglP2).toLowerCase().includes(q)
    );
  }, [bookOptions, bookSearchQuery]);

  const handleExportCSV = () => {
    if (filteredRows.length === 0) return;

    const headers = [
      "NO",
      "KODE",
      "NAMA BARANG",
      "SAT",
      "HPP (RP)",
      "QTY P1",
      "QTY P2",
      "SELISIH",
      "SELISIH (RP)",
      "STATUS",
      "ACC",
    ];

    const escapeCsv = (val: string | number) => {
      const s = String(val ?? "");
      if (s.includes(",") || s.includes('"') || s.includes("\n")) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const lines = [
      headers.join(","),
      ...filteredRows.map((r, idx) =>
        [
          idx + 1,
          escapeCsv(r.kd_br),
          escapeCsv(r.nama_br),
          escapeCsv(r.satuan),
          r.hpp,
          r.qtyP1,
          r.qtyP2,
          r.selisih,
          r.selisihRp,
          escapeCsv(r.status),
          escapeCsv(r.status === "SESUAI" ? "" : accValues[r.kd_br] || ""),
        ].join(",")
      ),
    ];

    const csvContent = "\uFEFF" + lines.join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `CEK_ANALISA_${selectedNoBuku || "OPNAME"}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // Cetak PDF Bersih seperti Faktur Penjualan (tanpa navbar & bottom bar)
  const handlePrintPDF = () => {
    if (filteredRows.length === 0) return;
    const printWin = window.open("", "_blank", "width=950,height=950");
    if (!printWin) {
      setNoticeModal({
        title: "Pop-up Diblokir",
        message:
          "Izinkan pop-up pada browser Anda untuk mencetak atau menyimpan laporan sebagai PDF.",
      });
      return;
    }

    const escapeHtml = (val: string | number) =>
      String(val ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");

    const rowsHtml = filteredRows
      .map((row, idx) => {
        const isSelisih = row.status !== "SESUAI" || row.selisih !== 0;
        const rowStyle = isSelisih
          ? "background:#fef2f2;color:#b91c1c;font-weight:700;"
          : "background:#ffffff;color:#0f172a;";
        const selisihStr =
          row.selisih > 0 ? `+${row.selisih}` : String(row.selisih);
        const selisihRpStr =
          row.selisihRp > 0
            ? `+${row.selisihRp.toLocaleString("id-ID")}`
            : row.selisihRp.toLocaleString("id-ID");

        return `
<tr style="${rowStyle}">
  <td style="text-align:center;">${idx + 1}</td>
  <td>${escapeHtml(row.nama_br)}</td>
  <td style="text-align:center;">${escapeHtml(row.satuan)}</td>
  <td style="text-align:right;">${row.hpp.toLocaleString("id-ID")}</td>
  <td style="text-align:right;">${row.qtyP1}</td>
  <td style="text-align:right;">${row.qtyP2}</td>
  <td style="text-align:right;">${selisihStr}</td>
  <td style="text-align:right;">${selisihRpStr}</td>
  <td style="text-align:center;">${escapeHtml(row.status)}</td>
  <td style="text-align:center;border-left:1px solid #cbd5e1;font-weight:700;">${escapeHtml(
    row.status === "SESUAI" ? "" : accValues[row.kd_br] || ""
  )}</td>
</tr>
`;
      })
      .join("");

    printWin.document.write(`
<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>Cek Analisa Opname - ${escapeHtml(selectedNoBuku || "OPNAME")}</title>
<style>
  * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
  body { font-family: Arial, Helvetica, sans-serif; color: #111827; padding: 20px; font-size: 11px; margin: 0; }
  .bismillah { text-align: center; font-size: 13px; font-weight: 700; font-style: italic; letter-spacing: 0.3px; margin-bottom: 4px; color: #0f172a; }
  .brand { text-align: center; font-size: 11px; font-weight: 700; color: #475569; margin-bottom: 3px; }
  .title { text-align: center; font-size: 15px; font-weight: 700; letter-spacing: 0.4px; margin-bottom: 10px; }
  .meta-top { display: flex; justify-content: space-between; border-top: 2px solid #0f172a; border-bottom: 1px solid #cbd5e1; padding: 6px 0; margin-bottom: 10px; font-size: 11px; }
  .p-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 12px; }
  .p-box { border: 1px solid #cbd5e1; border-radius: 6px; padding: 8px 10px; background: #f8fafc; }
  .p-title { font-weight: 700; font-size: 11px; margin-bottom: 4px; color: #0f172a; text-transform: uppercase; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 12px; font-size: 10.5px; }
  th { border-top: 2px solid #0f172a; border-bottom: 2px solid #0f172a; padding: 6px 5px; background: #f1f5f9; text-align: left; font-size: 10px; }
  td { border-bottom: 1px solid #e2e8f0; padding: 5px 5px; vertical-align: top; }
  .summary-bar { display: flex; justify-content: space-between; border-top: 2px solid #0f172a; border-bottom: 1px solid #cbd5e1; padding: 6px 4px; font-weight: 700; font-size: 11px; margin-bottom: 18px; }
  .sign-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 16px; margin-top: 24px; text-align: center; font-size: 11px; }
  .sign-space { height: 50px; border-bottom: 1px dotted #64748b; }
  @media print { body { padding: 8px; } }
</style>
</head>
<body>
  <div class="bismillah">Bismillahirrahmanirrahim</div>
  <div class="brand">KOPERASI NIAGA ABADI • ${escapeHtml(branchSubtitle)}</div>
  <div class="title">LAPORAN CEK ANALISA STOK OPNAME (PROSES 1 VS 2)</div>

  <div class="meta-top">
    <div>
      <strong>No. Buku:</strong> ${escapeHtml(selectedNoBuku || "-")} &nbsp;|&nbsp;
      <strong>Filter:</strong> ${escapeHtml(activeTab)}
    </div>
    <div>
      <strong>Dicetak:</strong> ${getTodayDDMMYYYY()} &nbsp;|&nbsp;
      <strong>Total Item:</strong> ${counts.total} (Sesuai: ${counts.sesuai}, <span style="color:#b91c1c;">Selisih: ${counts.selisih}</span>)
    </div>
  </div>

  <div class="p-grid">
    <div class="p-box">
      <div class="p-title">Proses 1 (${escapeHtml(headerP1 ? headerP1.status : "Belum Ada")})</div>
      ${
        headerP1
          ? `<div>Tanggal: <strong>${formatDateDDMMYYYY(headerP1.tgl_opname)}</strong></div>
             <div>Penulis: <strong>${escapeHtml(headerP1.penulis)}</strong> | Penghitung: <strong>${escapeHtml(headerP1.penghitung)}</strong> | Pengawas: <strong>${escapeHtml(headerP1.pengawas)}</strong></div>`
          : `<div style="color:#64748b;font-style:italic;">Belum ada data Proses 1</div>`
      }
    </div>
    <div class="p-box">
      <div class="p-title">Proses 2 (${escapeHtml(headerP2 ? headerP2.status : "Belum Ada")})</div>
      ${
        headerP2
          ? `<div>Tanggal: <strong>${formatDateDDMMYYYY(headerP2.tgl_opname)}</strong></div>
             <div>Penulis: <strong>${escapeHtml(headerP2.penulis)}</strong> | Penghitung: <strong>${escapeHtml(headerP2.penghitung)}</strong> | Pengawas: <strong>${escapeHtml(headerP2.pengawas)}</strong></div>`
          : `<div style="color:#64748b;font-style:italic;">Belum ada data Proses 2</div>`
      }
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th style="width:28px;text-align:center;">NO</th>
        <th>NAMA BARANG</th>
        <th style="width:42px;text-align:center;">SAT</th>
        <th style="width:66px;text-align:right;">HPP</th>
        <th style="width:48px;text-align:right;">QTY P1</th>
        <th style="width:48px;text-align:right;">QTY P2</th>
        <th style="width:52px;text-align:right;">SELISIH</th>
        <th style="width:76px;text-align:right;">SELISIH (RP)</th>
        <th style="width:66px;text-align:center;">STATUS</th>
        <th style="width:60px;text-align:center;border-left:1px solid #cbd5e1;">ACC</th>
      </tr>
    </thead>
    <tbody>
      ${rowsHtml}
    </tbody>
  </table>

  <div class="summary-bar">
    <span>Total Qty P1: ${counts.totalQtyP1} &nbsp;|&nbsp; Total Qty P2: ${counts.totalQtyP2}</span>
    <span style="color:${counts.totalSelisihRp !== 0 ? "#b91c1c" : "#0f172a"};">
      Total Selisih (Rp): ${
        counts.totalSelisihRp > 0
          ? `+Rp ${counts.totalSelisihRp.toLocaleString("id-ID")}`
          : `Rp ${counts.totalSelisihRp.toLocaleString("id-ID")}`
      }
    </span>
  </div>

  <div class="sign-grid">
    <div><div>Penulis Proses 1</div><div class="sign-space"></div></div>
    <div><div>Penulis Proses 2</div><div class="sign-space"></div></div>
    <div><div>Pengawas</div><div class="sign-space"></div></div>
    <div><div>Mengetahui / Admin</div><div class="sign-space"></div></div>
  </div>

  <script>window.onload = function() { window.print(); };</script>
</body>
</html>
`);
    printWin.document.close();
  };

  const renderStatusBadge = (status: RowStatus) => {
    if (status === "SESUAI") {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
          <svg
            className="w-3 h-3"
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth={2.5}
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M5 13l4 4L19 7"
            />
          </svg>
          SESUAI
        </span>
      );
    }
    if (status === "HANYA_P1") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
          Hanya P1
        </span>
      );
    }
    if (status === "HANYA_P2") {
      return (
        <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold bg-indigo-50 text-indigo-700 border border-indigo-200">
          Hanya P2
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-red-50 text-red-700 border border-red-200">
        <svg
          className="w-3 h-3"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={2.2}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 9v2m0 4h.01M10.29 3.86l-7.5 13A1 1 0 003.65 18.5h16.7a1 1 0 00.86-1.64l-7.5-13a1 1 0 00-1.72 0z"
          />
        </svg>
        SELISIH
      </span>
    );
  };

  if (!authChecked) {
    return (
      <Layout>
        <Head>
          <title>CEK ANALISA Stok Opname - Naripo</title>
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
        <title>
          CEK ANALISA Stok Opname (Proses 1 vs 2) | Koperasi Niaga Abadi
        </title>
      </Head>

      <div className="w-full max-w-none px-3 sm:px-5 py-4 space-y-4 text-xs pb-24">
        {/* Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-xs">
              <svg
                className="w-5 h-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"
                />
              </svg>
            </div>
            <div>
              <h1 className="text-base sm:text-lg font-extrabold text-slate-900 leading-tight">
                CEK ANALISA Stok Opname (Proses 1 vs 2)
              </h1>
              <p className="text-[11px] text-slate-500">
                Bandingkan hasil hitung Proses 1 dan Proses 2 per No Buku (khusus
                status BELUM GABUNG)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/opname/halamanopname"
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-xs transition"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 19l-7-7 7-7"
                />
              </svg>
              Input Opname
            </Link>

            {selectedNoBuku && headerP2 && (
              <button
                type="button"
                onClick={handleSendAccToEditP2}
                disabled={numericAccItems.length === 0}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:bg-slate-300 text-white font-bold text-xs transition shadow-xs"
                title="Terapkan nilai angka ACC ke Edit Proses 2"
              >
                <svg
                  className="w-3.5 h-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2.2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z"
                  />
                </svg>
                Kirim ACC ke Edit P2 ({numericAccItems.length})
              </button>
            )}

            <button
              type="button"
              onClick={handleExportCSV}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-300 text-white font-bold text-xs transition shadow-xs"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M7 10l5 5m0 0l5-5m-5 5V3"
                />
              </svg>
              Excel / CSV
            </button>

            <button
              type="button"
              onClick={handlePrintPDF}
              disabled={filteredRows.length === 0}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-bold text-xs transition shadow-xs"
            >
              <svg
                className="w-3.5 h-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 9V2h12v7M6 18H4a2 2 0 01-2-2v-5a2 2 0 012-2h16a2 2 0 012 2v5a2 2 0 01-2 2h-2m-12 0h12v4H6v-4z"
                />
              </svg>
              PDF
            </button>
          </div>
        </div>

        {/* Bar Pencarian + Floating Popup Daftar Buku */}
        <div className="bg-white rounded-2xl border border-slate-200 p-3 shadow-xs">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              noBukuInputRef.current?.blur();
              void compareBook();
            }}
            className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <div ref={bookPopupRef} className="relative flex-1">
              <div className="flex items-center bg-slate-50 border border-slate-200 rounded-xl focus-within:bg-white focus-within:border-teal-500 transition">
                <svg
                  className="w-4 h-4 text-slate-400 ml-3 shrink-0"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                  />
                </svg>
                <input
                  ref={noBukuInputRef}
                  type="text"
                  enterKeyHint="search"
                  value={noBukuInput}
                  onChange={(e) => setNoBukuInput(e.target.value)}
                  placeholder="Ketik atau pilih No Buku (BELUM GABUNG)..."
                  className="w-full px-2.5 py-2.5 bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none"
                />
                {noBukuInput && (
                  <button
                    type="button"
                    onClick={() => setNoBukuInput("")}
                    title="Hapus teks No Buku"
                    className="p-1 mr-1 text-slate-400 hover:text-slate-600 shrink-0"
                  >
                    <svg
                      className="w-4 h-4"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                      strokeWidth={2}
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        d="M6 18L18 6M6 6l12 12"
                      />
                    </svg>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowBookPopup((prev) => !prev)}
                  className="mr-1.5 px-2.5 py-1.5 rounded-lg bg-slate-200/80 hover:bg-slate-300/80 text-slate-700 font-bold text-[11px] inline-flex items-center gap-1.5 shrink-0 transition"
                >
                  <svg
                    className="w-3.5 h-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M4 6h16M4 12h16M4 18h10"
                    />
                  </svg>
                  <span>Daftar Buku ({bookOptions.length})</span>
                  <svg
                    className={`w-3.5 h-3.5 transition-transform ${
                      showBookPopup ? "rotate-180" : ""
                    }`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2.2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M19 9l-7 7-7-7"
                    />
                  </svg>
                </button>
              </div>

              {showBookPopup && (
                <div className="absolute right-0 mt-2 w-full sm:w-96 bg-white rounded-2xl border border-slate-200 shadow-xl z-40 overflow-hidden">
                  <div className="p-2.5 border-b border-slate-100 bg-slate-50 flex items-center gap-2">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        bookSearchInputRef.current?.blur();
                      }}
                      className="relative flex-1"
                    >
                      <input
                        ref={bookSearchInputRef}
                        type="text"
                        enterKeyHint="search"
                        value={bookSearchQuery}
                        onChange={(e) => setBookSearchQuery(e.target.value)}
                        placeholder="Cari no buku / tanggal..."
                        className="w-full px-2.5 pr-7 py-1.5 bg-white border border-slate-200 rounded-lg text-xs focus:outline-none focus:border-teal-500"
                      />
                      {bookSearchQuery && (
                        <button
                          type="button"
                          onClick={() => setBookSearchQuery("")}
                          title="Reset pencarian buku"
                          className="absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-0.5"
                        >
                          <svg
                            className="w-3.5 h-3.5"
                            fill="none"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            strokeWidth={2}
                          >
                            <path
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              d="M6 18L18 6M6 6l12 12"
                            />
                          </svg>
                        </button>
                      )}
                    </form>
                    <button
                      type="button"
                      onClick={() => setShowBookPopup(false)}
                      className="p-1 text-slate-400 hover:text-slate-600 shrink-0"
                    >
                      <svg
                        className="w-4 h-4"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                    {loadingBooks ? (
                      <div className="p-4 text-center text-slate-400">
                        Memuat daftar buku...
                      </div>
                    ) : filteredBookOptions.length === 0 ? (
                      <div className="p-4 text-center text-slate-400">
                        Tidak ada buku BELUM GABUNG yang sesuai.
                      </div>
                    ) : (
                      filteredBookOptions.map((b) => {
                        const isSelected = selectedNoBuku === b.no_buku;
                        return (
                          <button
                            key={b.no_buku}
                            type="button"
                            onClick={() => void compareBook(b.no_buku)}
                            className={`w-full text-left px-3 py-2.5 flex items-center justify-between gap-2 transition ${
                              isSelected
                                ? "bg-teal-50 text-teal-900"
                                : "hover:bg-slate-50"
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-xs truncate">
                                {b.no_buku}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Tgl: {formatDateDDMMYYYY(b.tglP1 || b.tglP2)}
                              </p>
                            </div>
                            {b.hasP1 && b.hasP2 ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-700 shrink-0">
                                P1 &amp; P2
                              </span>
                            ) : b.hasP1 ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-700 shrink-0">
                                Hanya P1
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 text-indigo-700 shrink-0">
                                Hanya P2
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="submit"
                disabled={loadingDetail}
                className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:bg-slate-300 text-white font-bold text-xs transition shadow-xs"
              >
                {loadingDetail ? "Memuat..." : "Bandingkan"}
              </button>
              <button
                type="button"
                onClick={() => {
                  void fetchBookOptions(false);
                  if (selectedNoBuku) void compareBook(selectedNoBuku);
                }}
                title="Muat ulang"
                className="p-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-600 transition"
              >
                <svg
                  className={`w-4 h-4 ${
                    loadingBooks || loadingDetail ? "animate-spin" : ""
                  }`}
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
                  />
                </svg>
              </button>
            </div>
          </form>
        </div>

        {/* Pesan Error */}
        {errorMsg && (
          <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-700 font-semibold flex items-center gap-2">
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Peringatan jika hanya 1 proses */}
        {selectedNoBuku && !loadingDetail && headerP1 && !headerP2 && (
          <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-semibold">
            No. Buku &quot;{selectedNoBuku}&quot; belum memiliki data Proses 2.
          </div>
        )}
        {selectedNoBuku && !loadingDetail && !headerP1 && headerP2 && (
          <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-indigo-800 font-semibold">
            No. Buku &quot;{selectedNoBuku}&quot; belum memiliki data Proses 1.
          </div>
        )}

        {/* Info Header Proses 1 vs Proses 2 */}
        {selectedNoBuku && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-emerald-700 text-xs uppercase">
                  PROSES 1 ({selectedNoBuku})
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    headerP1
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-100 text-slate-500 border-slate-200"
                  }`}
                >
                  {headerP1 ? headerP1.status : "Belum Ada"}
                </span>
              </div>
              {headerP1 ? (
                <div className="grid grid-cols-2 gap-y-1 text-[11px] text-slate-600">
                  <p>
                    Tanggal:{" "}
                    <span className="font-bold text-slate-900">
                      {formatDateDDMMYYYY(headerP1.tgl_opname)}
                    </span>
                  </p>
                  <p>
                    Penulis:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP1.penulis}
                    </span>
                  </p>
                  <p>
                    Penghitung:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP1.penghitung}
                    </span>
                  </p>
                  <p>
                    Pengawas:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP1.pengawas}
                    </span>
                  </p>
                </div>
              ) : (
                <p className="text-[11px] italic text-slate-400">
                  Belum ada data Proses 1.
                </p>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-indigo-200 p-3.5 shadow-xs space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-extrabold text-indigo-700 text-xs uppercase">
                  PROSES 2 ({selectedNoBuku})
                </h2>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold border ${
                    headerP2
                      ? "bg-indigo-50 text-indigo-700 border-indigo-200"
                      : "bg-slate-100 text-slate-500 border-slate-200"
                  }`}
                >
                  {headerP2 ? headerP2.status : "Belum Ada"}
                </span>
              </div>
              {headerP2 ? (
                <div className="grid grid-cols-2 gap-y-1 text-[11px] text-slate-600">
                  <p>
                    Tanggal:{" "}
                    <span className="font-bold text-slate-900">
                      {formatDateDDMMYYYY(headerP2.tgl_opname)}
                    </span>
                  </p>
                  <p>
                    Penulis:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP2.penulis}
                    </span>
                  </p>
                  <p>
                    Penghitung:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP2.penghitung}
                    </span>
                  </p>
                  <p>
                    Pengawas:{" "}
                    <span className="font-bold text-slate-900">
                      {headerP2.pengawas}
                    </span>
                  </p>
                </div>
              ) : (
                <p className="text-[11px] italic text-slate-400">
                  Belum ada data Proses 2.
                </p>
              )}
            </div>
          </div>
        )}

        {/* KPI Cards */}
        {selectedNoBuku && (
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-slate-500 font-semibold">
                Total Item Unik
              </p>
              <p className="text-xl font-extrabold text-slate-900 mt-1">
                {counts.total}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-emerald-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-emerald-700 font-semibold">
                Sesuai (P1 = P2)
              </p>
              <p className="text-xl font-extrabold text-emerald-700 mt-1">
                {counts.sesuai}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-red-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-red-700 font-semibold">
                Selisih / Beda
              </p>
              <p className="text-xl font-extrabold text-red-600 mt-1">
                {counts.selisih}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <p className="text-[11px] text-slate-500 font-semibold">
                Total Qty (P1 vs P2)
              </p>
              <p className="text-lg sm:text-xl font-extrabold text-slate-900 mt-1 font-mono">
                {counts.totalQtyP1} vs {counts.totalQtyP2}
              </p>
            </div>
          </div>
        )}

        {/* Filter Tabs + Menu Pencarian Barang + Tabel Desktop + Card Mobile */}
        {selectedNoBuku && (
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
            <div className="p-3 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setActiveTab("SEMUA")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    activeTab === "SEMUA"
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Semua ({counts.total})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("SELISIH")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    activeTab === "SELISIH"
                      ? "bg-red-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Selisih ({counts.selisih})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("SESUAI")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    activeTab === "SESUAI"
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Sesuai ({counts.sesuai})
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab("SATU_PROSES")}
                  className={`px-3 py-1.5 rounded-full text-xs font-bold transition ${
                    activeTab === "SATU_PROSES"
                      ? "bg-amber-600 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  Hanya 1 Proses ({counts.satuProses})
                </button>
              </div>

              <div className="flex items-center gap-2 w-full lg:w-auto">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    itemSearchInputRef.current?.blur();
                  }}
                  className="relative flex-1 lg:w-72"
                >
                  <svg
                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      d="M21 21l-4.35-4.35M17 11a6 6 0 11-12 0 6 6 0 0112 0z"
                    />
                  </svg>
                  <input
                    ref={itemSearchInputRef}
                    type="text"
                    enterKeyHint="search"
                    value={itemSearch}
                    onChange={(e) => setItemSearch(e.target.value)}
                    placeholder="Cari nama, kode barang, satuan..."
                    className="w-full pl-8 pr-8 py-1.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-900 focus:bg-white focus:outline-none focus:border-teal-500"
                  />
                  {itemSearch && (
                    <button
                      type="button"
                      onClick={() => setItemSearch("")}
                      title="Hapus pencarian barang"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                    >
                      <svg
                        className="w-3.5 h-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          d="M6 18L18 6M6 6l12 12"
                        />
                      </svg>
                    </button>
                  )}
                </form>

                {itemSearch.trim() !== "" && (
                  <span className="text-[11px] font-bold text-teal-700 shrink-0">
                    {filteredRows.length}/{comparisonRows.length}
                  </span>
                )}
              </div>
            </div>

            {filteredRows.length === 0 ? (
              <div className="p-8 text-center text-slate-400 space-y-2">
                <p>Tidak ada data barang yang sesuai filter.</p>
                {itemSearch.trim() !== "" && (
                  <button
                    type="button"
                    onClick={() => setItemSearch("")}
                    className="inline-flex items-center px-3 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-xs transition"
                  >
                    Reset Pencarian
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="hidden md:block overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 text-[11px] uppercase">
                        <th className="py-2.5 px-3 w-10 text-center">NO</th>
                        <th className="py-2.5 px-3">NAMA BARANG</th>
                        <th className="py-2.5 px-3 text-center">SAT</th>
                        <th className="py-2.5 px-3 text-right">HPP (RP)</th>
                        <th className="py-2.5 px-3 text-right bg-emerald-50/60 text-emerald-800">
                          QTY P1
                        </th>
                        <th className="py-2.5 px-3 text-right bg-indigo-50/60 text-indigo-800">
                          QTY P2
                        </th>
                        <th className="py-2.5 px-3 text-right">SELISIH</th>
                        <th className="py-2.5 px-3 text-right">
                          SELISIH (RP)
                        </th>
                        <th className="py-2.5 px-3 text-center">STATUS</th>
                        <th className="py-2.5 px-3 text-center w-28 border-l border-slate-200">
                          ACC
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {filteredRows.map((row, idx) => {
                        const isDiff = row.status !== "SESUAI";
                        return (
                          <tr
                            key={row.kd_br}
                            className={
                              isDiff
                                ? "bg-red-50/40 hover:bg-red-50/70"
                                : "hover:bg-slate-50"
                            }
                          >
                            <td className="py-2.5 px-3 text-center text-slate-400 font-mono">
                              {idx + 1}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="font-semibold text-slate-800">
                                {row.nama_br}
                              </div>
                              <div className="text-[10px] font-mono text-blue-700">
                                {row.kd_br}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-center text-slate-600">
                              {row.satuan}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono text-slate-700">
                              {row.hpp.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-emerald-700 bg-emerald-50/30">
                              {row.qtyP1}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono font-bold text-indigo-700 bg-indigo-50/30">
                              {row.qtyP2}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono font-extrabold ${
                                isDiff ? "text-red-600" : "text-emerald-700"
                              }`}
                            >
                              {row.selisih > 0
                                ? `+${row.selisih}`
                                : row.selisih}
                            </td>
                            <td
                              className={`py-2.5 px-3 text-right font-mono font-bold ${
                                isDiff ? "text-red-600" : "text-slate-600"
                              }`}
                            >
                              {row.selisihRp > 0
                                ? `+${row.selisihRp.toLocaleString("id-ID")}`
                                : row.selisihRp.toLocaleString("id-ID")}
                            </td>
                            <td className="py-2.5 px-3 text-center">
                              {renderStatusBadge(row.status)}
                            </td>
                            <td className="py-1.5 px-2 text-center border-l border-slate-100">
                              {isDiff ? (
                                <input
                                  type="text"
                                  value={accValues[row.kd_br] ?? ""}
                                  onChange={(e) =>
                                    handleAccChange(row.kd_br, e.target.value)
                                  }
                                  placeholder="ACC..."
                                  className="w-full px-2 py-1 text-center font-mono font-bold text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/30"
                                />
                              ) : (
                                <span className="text-slate-300">-</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden divide-y divide-slate-100">
                  {filteredRows.map((row, idx) => {
                    const isDiff = row.status !== "SESUAI";
                    return (
                      <div
                        key={row.kd_br}
                        className={`p-3 space-y-2 ${
                          isDiff ? "bg-red-50/35" : "bg-white"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[10px] font-mono text-slate-500">
                              #{idx + 1} •{" "}
                              <span className="text-blue-700 font-semibold">
                                {row.kd_br}
                              </span>{" "}
                              • HPP: Rp {row.hpp.toLocaleString("id-ID")}
                            </p>
                            <p className="font-extrabold text-slate-900 text-xs leading-snug">
                              {row.nama_br}
                            </p>
                          </div>
                          <div className="shrink-0">
                            {renderStatusBadge(row.status)}
                          </div>
                        </div>

                        <div className="grid grid-cols-3 gap-2 bg-slate-50 rounded-xl p-2 border border-slate-100">
                          <div>
                            <p className="text-[10px] text-slate-500">Qty P1</p>
                            <p className="font-mono font-extrabold text-emerald-700">
                              {row.qtyP1} {row.satuan}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">Qty P2</p>
                            <p className="font-mono font-extrabold text-indigo-700">
                              {row.qtyP2} {row.satuan}
                            </p>
                          </div>
                          <div>
                            <p className="text-[10px] text-slate-500">
                              Selisih
                            </p>
                            <p
                              className={`font-mono font-extrabold ${
                                isDiff ? "text-red-600" : "text-emerald-700"
                              }`}
                            >
                              {row.selisih > 0
                                ? `+${row.selisih}`
                                : row.selisih}
                            </p>
                          </div>
                        </div>

                        {isDiff && (
                          <div className="flex items-center gap-2 pt-0.5">
                            <label className="text-[11px] font-bold text-slate-600 shrink-0">
                              ACC :
                            </label>
                            <input
                              type="text"
                              value={accValues[row.kd_br] ?? ""}
                              onChange={(e) =>
                                handleAccChange(row.kd_br, e.target.value)
                              }
                              placeholder="Input ACC..."
                              className="flex-1 px-2.5 py-1.5 font-mono font-bold text-xs text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-teal-500"
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* Modal Notice Pengganti alert() */}
      {noticeModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-sm w-full p-5 shadow-xl space-y-3 text-center">
            <h3 className="text-base font-bold text-slate-800">
              {noticeModal.title}
            </h3>
            <p className="text-xs sm:text-sm text-slate-600">
              {noticeModal.message}
            </p>
            <button
              type="button"
              onClick={() => setNoticeModal(null)}
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-sm font-semibold hover:bg-emerald-700"
            >
              OK
            </button>
          </div>
        </div>
      )}
    </Layout>
  );
}